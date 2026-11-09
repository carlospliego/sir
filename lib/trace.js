'use strict';
// Tracing: one span per tool call / subagent / stop, appended to .sir/runs/traces.jsonl.
// Token totals come from the session transcript at Stop, and from the subagent's own transcript at SubagentStop
// (each deduplicated by message id).
const fs = require('fs');
const path = require('path');
const schema = require('./schema');
const work = require('./work');
const pricing = require('./pricing');

// Token totals and USD cost of a transcript, each message priced by its own model (lib/pricing.js), deduplicated
// by message id. With `from`/`to` (ms), only messages timestamped in that window count. `total` is the raw sum,
// cache reads at full weight, kept for comparison; `usd` is the cost; `unpriced_tokens` are tokens of models
// with no known tier.
function sessionTokens(transcriptPath, { from = null, to = null } = {}) {
  if (!transcriptPath || !fs.existsSync(transcriptPath)) return null;
  const seen = new Map();
  for (const line of fs.readFileSync(transcriptPath, 'utf8').split('\n')) {
    if (!line.includes('"usage"')) continue;
    let r;
    try { r = JSON.parse(line); } catch { continue; }
    const m = r.message;
    if (!m || !m.usage) continue;
    if (from !== null || to !== null) {
      const at = Date.parse(r.timestamp);
      if (!Number.isFinite(at) || (from !== null && at < from) || (to !== null && at > to)) continue;
    }
    seen.set(m.id || `${seen.size}`, { usage: m.usage, model: m.model });
  }
  const t = { input: 0, output: 0, cache_read: 0, cache_creation: 0, usd: 0, unpriced_tokens: 0 };
  for (const { usage: u, model } of seen.values()) {
    const all = (u.input_tokens || 0) + (u.output_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0);
    t.input += u.input_tokens || 0;
    t.output += u.output_tokens || 0;
    t.cache_read += u.cache_read_input_tokens || 0;
    t.cache_creation += u.cache_creation_input_tokens || 0;
    const d = pricing.usd(u, model);
    if (d === null) t.unpriced_tokens += all;
    else t.usd += d;
  }
  t.total = t.input + t.output + t.cache_read + t.cache_creation;
  t.usd = Math.round(t.usd * 1e6) / 1e6;
  return t;
}

// What one task cost: each session that worked on it, priced over the task's window (`from`–`to`, ms) from the
// transcript its trace rows recorded, plus the last total of every subagent that ran for the task. Overlapping
// windows (a parallel batch) charge the shared session time to each task in the batch. { tokens, usd,
// unpriced_tokens } or null when nothing was priced.
function taskCost(ctx, taskId, { from, to = Date.now() } = {}) {
  if (!Number.isFinite(from)) return null;
  const rows = read(ctx);
  const sessions = new Set(rows.filter((r) => r.task_id === taskId).map((r) => r.session));
  const transcriptOf = new Map();
  for (const r of rows) if (sessions.has(r.session) && r.transcript && r.event !== 'subagent_stop') transcriptOf.set(r.session, r.transcript);
  const agents = new Map();
  for (const r of rows) if (r.event === 'subagent_stop' && r.task_id === taskId && r.tokens) agents.set(r.agent_id || `${r.session}:${agents.size}`, r.tokens);
  const parts = [...transcriptOf.values()].map((f) => sessionTokens(f, { from, to })).filter(Boolean).concat([...agents.values()]);
  if (!parts.length) return null;
  const sum = (k) => parts.reduce((a, p) => a + (Number.isFinite(p[k]) ? p[k] : 0), 0);
  return { tokens: sum('total'), usd: Math.round(sum('usd') * 1e6) / 1e6, unpriced_tokens: sum('unpriced_tokens') };
}

function span(input) {
  let ctx;
  try { ctx = work.context(input.cwd || process.cwd()); } catch { return null; }
  if (ctx.config.hooks && ctx.config.hooks.trace === false) return null;
  const active = work.getActive(ctx);
  const state = active ? work.getRunState(ctx, active.task_id) : null;
  const ev = input.hook_event_name;
  const event = { PostToolUse: 'tool', PostToolUseFailure: 'tool_failure', SubagentStop: 'subagent_stop', Stop: 'stop', SessionStart: 'session_start' }[ev];
  if (!event) return null;
  const rec = {
    ts: new Date().toISOString(),
    session: input.session_id || 'unknown',
    event,
    tool: input.tool_name || null,
    agent_type: input.agent_type || null,
    agent_id: input.agent_id || null,
    task_id: active ? active.task_id : null,
    stage: state ? state.step || null : null,
    duration_ms: Number.isInteger(input.duration_ms) ? input.duration_ms : null,
    ok: event === 'tool_failure' ? false : event === 'tool' ? true : null,
    source: input.source || null,
    tokens: event === 'stop' ? sessionTokens(input.transcript_path) : event === 'subagent_stop' ? sessionTokens(input.agent_transcript_path) : null,
    transcript: (event === 'subagent_stop' ? input.agent_transcript_path : ['stop', 'session_start'].includes(event) ? input.transcript_path : null) || null,
    subagent_type: null,
    model: null,
  };
  if ((input.tool_name === 'Agent' || input.tool_name === 'Task') && input.tool_input) {
    rec.subagent_type = input.tool_input.subagent_type || null;
    rec.model = input.tool_input.model || null;
  }
  if (schema.check('trace', rec).length) return null;
  fs.mkdirSync(ctx.runs, { recursive: true });
  fs.appendFileSync(path.join(ctx.runs, 'traces.jsonl'), JSON.stringify(rec) + '\n');
  return rec;
}

function read(ctx) {
  const f = path.join(ctx.runs, 'traces.jsonl');
  if (!fs.existsSync(f)) return [];
  return fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
}

function summary(ctx, { taskId = null, session = null } = {}) {
  let rows = read(ctx);
  if (session) rows = rows.filter((r) => r.session === session);
  const sessions = new Set((taskId ? rows.filter((r) => r.task_id === taskId) : rows).map((r) => r.session));
  if (taskId) rows = rows.filter((r) => r.task_id === taskId || (r.event === 'stop' && sessions.has(r.session)));
  const tools = rows.filter((r) => r.event === 'tool' || r.event === 'tool_failure');
  const byTool = {};
  const byStage = {};
  for (const r of tools) {
    byTool[r.tool] = (byTool[r.tool] || 0) + 1;
    const s = r.stage || 'none';
    byStage[s] = (byStage[s] || 0) + 1;
  }
  // Latest token total per session (Stop fires repeatedly; totals are cumulative).
  const lastStop = new Map();
  for (const r of rows.filter((x) => x.event === 'stop' && x.tokens)) lastStop.set(r.session, r.tokens.total);
  return {
    task_id: taskId, sessions: sessions.size, spans: rows.length, tool_calls: tools.length,
    failures: tools.filter((r) => r.ok === false).length,
    subagents: rows.filter((r) => r.event === 'subagent_stop').length,
    by_tool: byTool, by_stage: byStage,
    tokens_total: [...lastStop.values()].reduce((a, b) => a + b, 0) || null,
    tool_ms: tools.reduce((a, r) => a + (r.duration_ms || 0), 0),
  };
}

// The context a session holds now: its last main-session turn (input, cache and output tokens), from the
// transcript its session_start or stop trace row names. Null when the session has no recorded transcript.
function contextTokens(ctx, session) {
  let file = null;
  for (const r of read(ctx)) if (r.session === session && r.transcript && r.event !== 'subagent_stop') file = r.transcript;
  const t = file ? require('./context').lastTurn(file) : null;
  return t ? t.used : null;
}

module.exports = { span, read, summary, sessionTokens, taskCost, contextTokens };
