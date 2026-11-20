'use strict';
// `sir diagnose` (GAPS.md G14): where a task's money, time and friction went, from `.sir/runs` alone: its receipt,
// its trace rows, the gate's decisions in its window and its verdicts. It reports numbers and plain notes; it never
// reads source code or transcripts beyond the token totals the traces already hold.
const fs = require('fs');
const path = require('path');
const trace = require('./trace');
const receipt = require('./receipt');

const round = (x) => Math.round(x * 100) / 100;

function jsonl(file) {
  if (!fs.existsSync(file)) return [];
  return fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
}

// The gate's decisions, the rotated log first.
function decisions(ctx) {
  const f = path.join(ctx.runs, 'policy-decisions.jsonl');
  return [...jsonl(`${f}.1`), ...jsonl(f)];
}

// One task: { task_id, status, usd, tool_calls, retries, window, stages, agents, main_usd, main_share, denials,
// failures, verdicts, stopped_at, notes } or null when the task left no trace and no receipt.
function task(ctx, id, { rows = trace.read(ctx), gate = decisions(ctx), verdictRows = jsonl(path.join(ctx.runs, 'verdicts.jsonl')) } = {}) {
  const mine = rows.filter((r) => r.task_id === id);
  const rec = receipt.read(ctx, id);
  if (!mine.length && !rec) return null;
  const ts = mine.map((r) => Date.parse(r.ts)).filter(Number.isFinite);
  const from = ts.length ? Math.min(...ts) : null;
  const to = rec && Date.parse(rec.created) > (from || 0) ? Math.max(Date.parse(rec.created), ...ts) : ts.length ? Math.max(...ts) : null;
  const sessions = new Set(mine.map((r) => r.session));

  const stages = [];
  for (const r of mine) if (r.stage && stages[stages.length - 1] !== r.stage) stages.push(r.stage);

  // Each subagent's last total (a SubagentStop can repeat).
  const last = new Map();
  for (const r of mine) if (r.event === 'subagent_stop' && r.tokens) last.set(r.agent_id || `${r.session}:${last.size}`, r);
  const agents = {};
  for (const r of last.values()) {
    const k = r.agent_type || 'unknown';
    const a = (agents[k] = agents[k] || { runs: 0, usd: 0, tokens: 0 });
    a.runs++;
    a.usd += r.tokens.usd || 0;
    a.tokens += r.tokens.total || 0;
  }
  for (const a of Object.values(agents)) a.usd = round(a.usd);
  const agentUsd = Object.values(agents).reduce((s, a) => s + a.usd, 0);
  const usd = rec && rec.cost && Number.isFinite(rec.cost.usd) ? round(rec.cost.usd) : null;
  const mainUsd = usd != null ? round(Math.max(0, usd - agentUsd)) : null;

  const inWindow = (r) => from != null && sessions.has(r.session) && Date.parse(r.ts) >= from && Date.parse(r.ts) <= to;
  const denials = {};
  for (const r of gate) if (r.decision === 'deny' && inWindow(r)) { const k = r.rule || 'agent-limit'; denials[k] = (denials[k] || 0) + 1; }

  const verdicts = {};
  for (const v of verdictRows) if (v.task_id === id) { const k = `${(v.agent || '').replace(/^sir:/, '')}:${v.outcome}`; verdicts[k] = (verdicts[k] || 0) + 1; }

  const tools = mine.filter((r) => r.event === 'tool' || r.event === 'tool_failure');
  const failures = tools.filter((r) => r.ok === false).length;
  const retries = rec ? rec.retries || 0 : null;
  const status = rec ? rec.status : 'no receipt';
  // What the task's first session had already spent when the task began, and on which tasks: every call of this
  // task re-read that context. Its stop rows carry the session's running total.
  const first = mine.slice().sort((a, b) => (a.ts < b.ts ? -1 : 1))[0];
  const before = first && from != null ? rows.filter((r) => r.session === first.session && Date.parse(r.ts) < from) : [];
  const priorStops = before.filter((r) => r.event === 'stop' && r.tokens && Number.isFinite(r.tokens.usd)).sort((a, b) => (a.ts < b.ts ? -1 : 1));
  const carried = { usd: priorStops.length ? round(priorStops[priorStops.length - 1].tokens.usd) : 0, tasks: [...new Set(before.map((r) => r.task_id).filter((x) => x && x !== id))] };
  // Single-task /sir:do does the work itself (skills/do Step 5); only a batch of two or more tasks fans
  // implementation out to sir:implementer agents, so an implementer is the session's own choice unless an
  // implementer for another task ran in the same session during this task's window. (build.parallel defaults to
  // 3 since 5.24.0, so the setting alone no longer says whether a task ran in a batch.)
  const batchMate = rows.some((r) => r.agent_type === 'sir:implementer' && r.task_id && r.task_id !== id && inWindow(r));
  const delegated = !!agents['sir:implementer'] && !batchMate;
  const out = {
    task_id: id, status, usd, tool_calls: tools.length, failures, retries,
    window: from != null ? { from: new Date(from).toISOString(), to: new Date(to).toISOString(), minutes: Math.round((to - from) / 60000) } : null,
    stages, agents, main_usd: mainUsd, main_share: usd ? round(mainUsd / usd) : null, denials, verdicts,
    stopped_at: rec ? null : stages[stages.length - 1] || null, delegated, carried_in: carried,
  };
  out.notes = notes(out);
  return out;
}

function notes(d) {
  const n = [];
  if (d.delegated) n.push(`Implementation was delegated to sir:implementer (${d.agents['sir:implementer'].runs} run(s), $${d.agents['sir:implementer'].usd}); single-task /sir:do implements in the main session, so this task's cost is not comparable with one that did.`);
  if (d.stopped_at) n.push(`No receipt: the task stopped at "${d.stopped_at}".`);
  // A high main-session share alone is normal (the main session implements); context carried in is not.
  if (d.carried_in && (d.carried_in.tasks.length || d.carried_in.usd >= 0.5)) n.push(`This session carried in $${d.carried_in.usd}${d.carried_in.tasks.length ? ` from ${d.carried_in.tasks.join(', ')}` : ''} before the task began, and every call re-read that context: run /clear before each task.`);
  const top = Object.entries(d.agents).sort((a, b) => b[1].usd - a[1].usd)[0];
  if (top && d.usd && top[1].usd / d.usd >= 0.3) n.push(`${top[0]} was ${Math.round((top[1].usd / d.usd) * 100)}% of the cost over ${top[1].runs} run(s).`);
  const denied = Object.values(d.denials).reduce((a, b) => a + b, 0);
  if (denied) n.push(`${denied} gate denial(s): ${Object.entries(d.denials).map(([k, v]) => `${k} ${v}`).join(', ')}.`);
  if (d.retries) n.push(`${d.retries} repair round(s).`);
  const bad = Object.entries(d.verdicts).filter(([k]) => !/:(PASS|CONFIRMED)$/.test(k));
  if (bad.length) n.push(`Non-PASS verdicts: ${bad.map(([k, v]) => `${k} ${v}`).join(', ')}.`);
  if (d.tool_calls && d.failures / d.tool_calls >= 0.1) n.push(`${d.failures} of ${d.tool_calls} tool calls failed.`);
  return n;
}

// The last `n` tasks with a trace or a receipt, newest first, one row each.
function recent(ctx, n = 10) {
  const rows = trace.read(ctx);
  const gate = decisions(ctx);
  const verdictRows = jsonl(path.join(ctx.runs, 'verdicts.jsonl'));
  const lastSeen = new Map();
  for (const r of rows) if (r.task_id) lastSeen.set(r.task_id, r.ts);
  const dir = path.join(ctx.runs, 'receipts');
  if (fs.existsSync(dir)) {
    for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json'))) {
      const id = f.slice(0, -5);
      const rec = receipt.read(ctx, id);
      if (rec && rec.created && !(lastSeen.get(id) > rec.created)) lastSeen.set(id, rec.created);
    }
  }
  return [...lastSeen.entries()].sort((a, b) => (a[1] < b[1] ? 1 : -1)).slice(0, n)
    .map(([id]) => task(ctx, id, { rows, gate, verdictRows })).filter(Boolean)
    .map((d) => ({ task_id: d.task_id, status: d.status, usd: d.usd, main_share: d.main_share, agents: Object.fromEntries(Object.entries(d.agents).map(([k, a]) => [k, a.usd])), denials: Object.values(d.denials).reduce((a, b) => a + b, 0), retries: d.retries, delegated: d.delegated, carried_usd: d.carried_in ? d.carried_in.usd : 0, non_pass: Object.entries(d.verdicts).filter(([k]) => !/:(PASS|CONFIRMED)$/.test(k)).reduce((a, [, v]) => a + v, 0) }));
}

module.exports = { task, recent, notes };
