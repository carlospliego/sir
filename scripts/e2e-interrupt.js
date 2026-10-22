#!/usr/bin/env node
'use strict';
// Runs one headless session and interrupts it (SIGINT, as a user's Ctrl-C) once a file in the
// workspace matches — e.g. the book loop entering chapter 2 — so a case's forced interruption
// lands where the case says, not wherever a turn cap happens to fall.
//   node scripts/e2e-interrupt.js '{"path", "pattern", "delay_seconds", "poll_ms"}' -- <cmd> [args...]
// Output passes through; the session's exit code is returned. A SIGINT sent to this wrapper (the
// runner's step timeout) is forwarded to the session.

const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const sep = process.argv.indexOf('--');
const spec = JSON.parse(process.argv[2]);
const [cmd, ...cmdArgs] = process.argv.slice(sep + 1);
const file = path.resolve(spec.path);
const re = new RegExp(spec.pattern);
const child = spawn(cmd, cmdArgs, { stdio: 'inherit' });

let fired = false;
const poll = setInterval(() => {
  if (fired) return;
  let s;
  try { s = fs.readFileSync(file, 'utf8'); } catch { return; }
  if (!re.test(s)) return;
  fired = true;
  process.stderr.write(`e2e-interrupt: matched ${spec.path}; interrupting in ${spec.delay_seconds || 0}s\n`);
  setTimeout(() => child.kill('SIGINT'), (spec.delay_seconds || 0) * 1000);
}, spec.poll_ms || 5000);

process.on('SIGINT', () => child.kill('SIGINT'));
process.on('SIGTERM', () => child.kill('SIGTERM'));
child.on('exit', (code, signal) => {
  clearInterval(poll);
  process.exit(code != null ? code : signal === 'SIGINT' ? 130 : 1);
});
