'use strict';
// Tracing: one span per tool call / subagent / stop, appended to .sir/runs/traces.jsonl.
// Token totals come from the session transcript at Stop, and from the subagent's own transcript at SubagentStop
// (each deduplicated by message id).
const fs = require('fs');
const path = require('path');
const schema = require('./schema');
const work = require('./work');

function sessionTokens(transcriptPath) {
  if (!transcriptPath || !fs.existsSync(transcriptPath)) return null;
  const seen = new Map();
  for (const line of fs.readFileSync(transcriptPath, 'utf8').split('\n')) {
    if (!line.includes('"usage"')) continue;
    let r;
    try { r = JSON.parse(line); } catch { continue; }
    const m = r.message;
    if (!m || !m.usage) continue;
    seen.set(m.id || `${seen.size}`, m.usage);
  }
  const t = { input: 0, output: 0, cache_read: 0, cache_creation: 0 };
  for (const u of seen.values()) {
    t.input += u.input_tokens || 0;
    t.output += u.output_tokens || 0;
    t.cache_read += u.cache_read_input_tokens || 0;
    t.cache_creation += u.cache_creation_input_tokens || 0;
  }
  t.total = t.input + t.output + t.cache_read + t.cache_creation;
  return t;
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

module.exports = { span, read, summary, sessionTokens };
