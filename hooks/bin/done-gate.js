#!/usr/bin/env node
'use strict';
// Stop: while a /sir:do run is mid-flight (implementing/verifying/repairing), block the first stop
// attempt so the agent either finishes verification or records why it is pausing. Bounded:
// never blocks when stop_hook_active is set, for another session's task, for stale runs, or while a
// sir agent this session started for the task is still running (lib/agent-runs.js: the session is
// waiting on its background verifiers, and the agent's own return will wake it).
const { run } = require('./_io');
const work = require('../../lib/work');
const agentRuns = require('../../lib/agent-runs');

const IN_FLIGHT = new Set(['surveying', 'implementing', 'verifying', 'repairing']);
const STALE_MS = 12 * 60 * 60 * 1000;

function decide(input, now = Date.now()) {
  if (input.stop_hook_active) return null;
  let ctx;
  try { ctx = work.context(input.cwd || process.cwd()); } catch { return null; }
  if (ctx.config.hooks && ctx.config.hooks.done_gate === false) return null;
  const active = work.getActive(ctx);
  if (!active || !active.task_id) return null;
  if (active.session_id && input.session_id && active.session_id !== input.session_id) return null;
  const state = work.getRunState(ctx, active.task_id);
  if (!state || !IN_FLIGHT.has(state.step)) return null;
  if (state.updated && now - Date.parse(state.updated) > STALE_MS) return null;
  if (agentRuns.running(ctx.runs, input.session_id, { task: active.task_id, now }).length) return null;
  const v = state.last_verification;
  const progress = v ? ` (last verification: ${v.pass}/${v.total} PASS)` : ' (not yet verified)';
  return {
    decision: 'block',
    reason: `[sir] ${active.task_id} is mid-run at step "${state.step}"${progress}. Either continue to independent verification (/sir:do Step 6), or, if you must stop (waiting on the user, blocked, or out of budget), record it first: sir task state ${active.task_id} --json '{"step": "awaiting-user", "note": "<why>"}' (or "blocked"/"paused"), then stop.`,
  };
}

if (require.main === module) run(decide);
module.exports = { decide, IN_FLIGHT };
