'use strict';
// Sir agents a session has started and not yet seen end, so the Stop gate (done-gate.js) can let a
// session end its turn while it waits on the background verifiers and refuters it started.
// One append-only JSONL file per session in .sir/runs/agents/ (an append is atomic, so agents
// started in parallel do not race). Starts come from PreToolUse on the Agent tool, ends from
// SubagentStop (or PostToolUseFailure when the launch itself failed). The hook payloads share no
// id, so an end closes the newest open start of the same agent type in the same session. A start
// older than STALE_MS counts as ended, so a crashed agent cannot disable the gate.
const fs = require('fs');
const path = require('path');

const STALE_MS = 30 * 60 * 1000;
const PRUNE_MS = 24 * 60 * 60 * 1000;
const AGENT_TOOLS = new Set(['Agent', 'Task']);

const isSirAgent = (type) => typeof type === 'string' && /^sir:[a-z][a-z-]*$/.test(type);
const dirOf = (runs) => path.join(runs, 'agents');
const fileOf = (runs, session) => path.join(dirOf(runs), `${String(session).replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 120)}.jsonl`);

function append(runs, session, rec) {
  fs.mkdirSync(dirOf(runs), { recursive: true });
  fs.appendFileSync(fileOf(runs, session), JSON.stringify({ session, ...rec }) + '\n');
}

// Old session files are dropped when a new agent starts; nothing reads them past STALE_MS anyway.
function prune(runs, now) {
  let names;
  try { names = fs.readdirSync(dirOf(runs)); } catch { return; }
  for (const n of names) {
    const f = path.join(dirOf(runs), n);
    try { if (now - fs.statSync(f).mtimeMs > PRUNE_MS) fs.unlinkSync(f); } catch { /* gone */ }
  }
}

// start: {session, type, tool_use_id, task}. Only sir agents with a session are recorded.
function recordStart(runs, { session, type, tool_use_id = null, task = null }, now = Date.now()) {
  if (!session || !isSirAgent(type)) return false;
  prune(runs, now);
  append(runs, session, { ev: 'start', ts: new Date(now).toISOString(), type, tool_use_id, task });
  return true;
}

// end: {session, type, agent_id} from SubagentStop, or {session, tool_use_id} from a failed launch.
function recordEnd(runs, { session, type = null, agent_id = null, tool_use_id = null, via = null }, now = Date.now()) {
  if (!session || !(isSirAgent(type) || tool_use_id)) return false;
  append(runs, session, { ev: 'end', ts: new Date(now).toISOString(), type, agent_id, tool_use_id, ...(via ? { via } : {}) });
  return true;
}

function read(runs, session) {
  let text;
  try { text = fs.readFileSync(fileOf(runs, session), 'utf8'); } catch { return []; }
  const out = [];
  for (const line of text.split('\n')) {
    if (!line) continue;
    try { const r = JSON.parse(line); if (r && r.session === session) out.push(r); } catch { /* torn line */ }
  }
  return out;
}

// The starts in this session that have no end and are not stale (optionally for one task only).
function running(runs, session, { task, now = Date.now() } = {}) {
  if (!session) return [];
  const open = [];
  const ended = new Set();
  for (const r of read(runs, session)) {
    if (r.ev === 'start') { open.push(r); continue; }
    if (r.ev !== 'end') continue;
    let i = -1;
    if (r.tool_use_id) i = open.findIndex((s) => s.tool_use_id === r.tool_use_id);
    else if (r.agent_id && ended.has(r.agent_id)) continue; // the same agent stopping again
    else {
      if (r.agent_id) ended.add(r.agent_id);
      for (let k = open.length - 1; k >= 0; k--) if (open[k].type === r.type) { i = k; break; }
    }
    if (i >= 0) open.splice(i, 1);
  }
  return open.filter((s) => now - Date.parse(s.ts) <= STALE_MS && (task === undefined || s.task === task));
}

// This agent's valid return was recorded when it handed it back (hooks/bin/handback-done.js).
function handedBack(runs, session, agentId) {
  return !!agentId && read(runs, session).some((r) => r.ev === 'end' && r.via === 'handback' && r.agent_id === agentId);
}

module.exports = { handedBack, recordStart, recordEnd, running, isSirAgent, fileOf, STALE_MS, AGENT_TOOLS };
