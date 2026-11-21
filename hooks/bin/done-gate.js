#!/usr/bin/env node
'use strict';
// Stop: while a /sir:do run is mid-flight (implementing/verifying/repairing), block the first stop
// attempt so the agent either finishes verification or records why it is pausing. Bounded:
// covers every task this session holds a lease on (a parallel batch), not only the active one. Never
// blocks when stop_hook_active is set, for another session's task, for stale runs, or while a
// sir agent this session started for the task is still running (lib/agent-runs.js: the session is
// waiting on its background verifiers, and the agent's own return will wake it).
const fs = require('fs');
const path = require('path');
const { run } = require('./_io');
const work = require('../../lib/work');
const agentRuns = require('../../lib/agent-runs');

const IN_FLIGHT = new Set(['surveying', 'implementing', 'verifying', 'repairing']);
const STALE_MS = 12 * 60 * 60 * 1000;

// The tasks this session is working: the active one (if it is this session's), plus every task it holds an
// unexpired lease on. A /sir:build batch keeps `sir task active` on its first task, so the leases are what
// name the rest (GAPS.md G19).
function sessionTasks(ctx, input, now) {
  const ids = [];
  const active = work.getActive(ctx);
  if (active && active.task_id && !(active.session_id && input.session_id && active.session_id !== input.session_id)) ids.push(active.task_id);
  if (input.session_id) {
    const dir = path.join(ctx.runs, 'leases');
    let files = [];
    try { files = fs.readdirSync(dir).filter((f) => f.endsWith('.json')); } catch { /* no leases */ }
    for (const f of files) {
      let l;
      try { l = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch { continue; }
      if (l && l.session === input.session_id && Date.parse(l.expires) > now && l.task_id && !ids.includes(l.task_id)) ids.push(l.task_id);
    }
  }
  return ids;
}

function decide(input, now = Date.now()) {
  if (input.stop_hook_active) return null;
  let ctx;
  try { ctx = work.context(input.cwd || process.cwd()); } catch { return null; }
  if (ctx.config.hooks && ctx.config.hooks.done_gate === false) return null;
  const ids = sessionTasks(ctx, input, now);
  const mid = ids.map((id) => ({ id, state: work.getRunState(ctx, id) }))
    .filter(({ state }) => state && IN_FLIGHT.has(state.step) && !(state.updated && now - Date.parse(state.updated) > STALE_MS));
  if (!mid.length) return yoloGate(ctx, input, now);
  // Waiting on a sir agent this session started for any of these tasks: its return will wake the session.
  if (agentRuns.running(ctx.runs, input.session_id, { now }).some((s) => ids.includes(s.task))) return null;
  const { id, state } = mid[0];
  const v = state.last_verification;
  const progress = v ? ` (last verification: ${v.pass}/${v.total} PASS)` : ' (not yet verified)';
  const others = mid.length > 1 ? ` (also mid-run: ${mid.slice(1).map((m) => `${m.id} at "${m.state.step}"`).join(', ')})` : '';
  return {
    decision: 'block',
    reason: `[sir] ${id} is mid-run at step "${state.step}"${progress}${others}. Either continue to independent verification (/sir:do Step 6), or, if you must stop (waiting on the user, blocked, or out of budget), record it first: sir task state ${id} --json '{"step": "awaiting-user", "note": "<why>"}' (or "blocked"/"paused"), then stop.`,
  };
}

// A /sir:yolo run this session owns is not stopped and not done: nobody is watching, so a turn that ends here
// ends the run. Block it once, unless the session is waiting on a sir agent it started (its return wakes it).
// A stage session (sir yolo stage) ends after its one stage by design: the conductor starts the next.
function yoloGate(ctx, input, now) {
  const run = require('../../lib/yolo').activeFor(input.cwd || process.cwd(), input.session_id);
  if (!run || run.stage_active) return null;
  if (agentRuns.running(ctx.runs, input.session_id, { now }).length) return null;
  return {
    decision: 'block',
    reason: `[sir] /sir:yolo ${run.initiative} is mid-run (${run.merged}/${run.total} merged${run.slug ? `; building ${run.slug}` : ''}) and nobody is watching. Run sir yolo status ${run.initiative} and act on its next. The run goes to the end of the initiative: never stop it or hand the person commands. A feature that cannot go on is parked and the rest go on: sir yolo park ${run.initiative} <slug> --session ${input.session_id} --reason "<what blocks it and what would let it finish>".`,
  };
}

if (require.main === module) run(decide);
module.exports = { decide, IN_FLIGHT };
