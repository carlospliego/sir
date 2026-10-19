#!/usr/bin/env node
'use strict';
// StopFailure: a session that hits the account's usage limit while a kit loop is mid-run (e.g. the
// book write loop) hands the loop to `sir loop run`, which waits for the reset and continues it in
// fresh headless sessions from the loop's state. So a loop never sits stopped until someone types
// "continue". It steps aside if the loop moves on elsewhere first (--guard-since): the author resuming,
// or Claude Code's own auto-continue in the open session.
const fs = require('fs');
const path = require('path');
const work = require('../../lib/work');
const { LIMIT } = require('../../lib/limits');

const STALE_MS = 12 * 60 * 60 * 1000;
const CLI = path.join(__dirname, '..', '..', 'bin', 'sir.js');

function driverAlive(root) {
  try {
    const s = JSON.parse(fs.readFileSync(path.join(root, '.sir', 'runs', 'autorun.json'), 'utf8'));
    if (s.status !== 'running') return false;
    process.kill(s.pid, 0);
    return true;
  } catch { return false; }
}

function defaultLaunch(root, argv) {
  require('child_process').spawnSync(process.execPath, [CLI, ...argv], { cwd: root, stdio: 'ignore', timeout: 8000 });
}

function decide(input, { launch = defaultLaunch, now = Date.now() } = {}) {
  // Every API-error stop is recorded (the usage-limit shape is not documented; this shows the real one).
  try {
    const root = work.context(input.cwd || process.cwd()).root;
    fs.appendFileSync(path.join(root, '.sir', 'runs', 'stop-failures.jsonl'), JSON.stringify({ ts: new Date(now).toISOString(), session: input.session_id || null, error: input.error || null, details: String(input.error_details || '').slice(0, 300), message: String(input.last_assistant_message || '').slice(0, 300), driven: !!process.env.SIR_AUTORUN }) + '\n');
  } catch { /* not a sir repo */ }
  if (process.env.SIR_AUTORUN) return null; // a driven session: its driver waits for the reset itself
  const text = `${input.last_assistant_message || ''} ${input.error_details || ''}`;
  if (input.error !== 'rate_limit' && !LIMIT.test(text)) return null;
  let ctx;
  try { ctx = work.context(input.cwd || process.cwd()); } catch { return null; }
  const l = ctx.kit && ctx.kit.loop;
  if (!l || !l.command) return null;
  let st;
  try { st = JSON.parse(fs.readFileSync(path.join(ctx.root, l.state_file), 'utf8')); } catch { return null; }
  if (!st || !st.step || (l.idle_steps || []).includes(st.step)) return null;
  if (st.updated && now - Date.parse(st.updated) > STALE_MS) return null;
  if (driverAlive(ctx.root)) return null;
  launch(ctx.root, ['loop', 'run', '--detach', '--guard-since', new Date(now).toISOString()]);
  return null; // StopFailure has no decision; the driver logs to .sir/runs/autorun.log
}

module.exports = { decide };
