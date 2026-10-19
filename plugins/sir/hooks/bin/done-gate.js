#!/usr/bin/env node
'use strict';
// Stop: while a /sir:do run is mid-flight (implementing/verifying/repairing), block the first stop
// attempt so the agent either finishes verification or records why it is pausing. Bounded:
// never blocks when stop_hook_active is set, for another session's task, or for stale runs.
const { run } = require('./_io');
const work = require('../../lib/work');

const IN_FLIGHT = new Set(['surveying', 'implementing', 'verifying', 'repairing']);
const STALE_MS = 12 * 60 * 60 * 1000;

// A kit's long-running loop (kit.yaml `loop`): while its state shows a non-idle step, stopping
// would silently abandon the run (e.g. the book write loop between chapters or mid-final-gate).
function driverAlive(root) {
  try {
    const s = JSON.parse(require('fs').readFileSync(require('path').join(root, '.sir', 'runs', 'autorun.json'), 'utf8'));
    if (s.status !== 'running') return false;
    process.kill(s.pid, 0);
    return true;
  } catch { return false; }
}

function kitLoop(ctx, input, now) {
  const l = ctx.kit && ctx.kit.loop;
  if (!l) return null;
  let st;
  try { st = JSON.parse(require('fs').readFileSync(require('path').join(ctx.root, l.state_file), 'utf8')); } catch { return null; }
  if (!st || !st.step || l.idle_steps.includes(st.step)) return null;
  if (st.updated && now - Date.parse(st.updated) > STALE_MS) return null;
  // `sir loop run` is driving the loop in its own headless sessions (marked SIR_AUTORUN): the session
  // that started it may stop; the driven sessions may not.
  if (!process.env.SIR_AUTORUN && driverAlive(ctx.root)) return null;
  return {
    decision: 'block',
    reason: `[sir] The ${ctx.kit.title || ctx.kit.id} loop is mid-run at step "${st.step}"${st.chapter != null ? ` (chapter ${st.chapter})` : ''}. Do not stop: ${l.resume || 'continue the loop'}. If you truly must stop (repair cap exhausted, or the author must decide), record it first with the loop's "stopped" step, then stop.`,
  };
}

function decide(input, now = Date.now()) {
  if (input.stop_hook_active) return null;
  let ctx;
  try { ctx = work.context(input.cwd || process.cwd()); } catch { return null; }
  if (ctx.config.hooks && ctx.config.hooks.done_gate === false) return null;
  const loopBlock = kitLoop(ctx, input, now);
  if (loopBlock) return loopBlock;
  const active = work.getActive(ctx);
  if (!active || !active.task_id) return null;
  if (active.session_id && input.session_id && active.session_id !== input.session_id) return null;
  const state = work.getRunState(ctx, active.task_id);
  if (!state || !IN_FLIGHT.has(state.step)) return null;
  if (state.updated && now - Date.parse(state.updated) > STALE_MS) return null;
  const v = state.last_verification;
  const progress = v ? ` (last verification: ${v.pass}/${v.total} PASS)` : ' (not yet verified)';
  return {
    decision: 'block',
    reason: `[sir] ${active.task_id} is mid-run at step "${state.step}"${progress}. Either continue to independent verification (/sir:do Step 6), or, if you must stop (waiting on the user, blocked, or out of budget), record it first: sir task state ${active.task_id} --json '{"step": "awaiting-user", "note": "<why>"}' (or "blocked"/"paused"), then stop.`,
  };
}

if (require.main === module) run(decide);
module.exports = { decide, IN_FLIGHT };
