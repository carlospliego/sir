'use strict';
// The project's dependencies in the main checkout, installed by sir itself: no prompt, no question.
// Stages, fix apply and integration checks run project tools in the main checkout. With no dependencies there,
// a package runner fetched an unrelated registry package and fix apply could not prove a fix, so a /sir:yolo
// run stopped. The command is checks.setup (unless it uses {task}, which is for task worktrees), else the
// lockfile's own install (lib/stack.js). It runs when the checkout has no installed dependencies, or when sir
// installed them before and the lockfile changed since; dependencies sir did not install are left alone unless
// an agent asks (`sir checks install`). A failure is reported, never thrown, and retried next time.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const checks = require('./checks');
const stack = require('./stack');

function plan(ctx) {
  const root = ctx.root;
  const setup = (ctx.config.checks || {})[checks.RESERVED];
  const lock = stack.lockInstall(root);
  let command = null;
  let source = null;
  if (setup && !setup.includes('{task}')) { command = setup; source = 'checks.setup'; }
  else if (lock) { command = lock.command; source = lock.lock; }
  const h = crypto.createHash('sha256').update(`${command}\0`);
  for (const f of stack.INSTALL_LOCKS) { try { h.update(`${f}\0${fs.readFileSync(path.join(root, f))}\0`); } catch { /* absent */ } }
  return { command, source, hash: h.digest('hex').slice(0, 16) };
}

const stampFile = (ctx) => path.join(ctx.runs, 'deps.json');
function readStamp(ctx) { try { return JSON.parse(fs.readFileSync(stampFile(ctx), 'utf8')); } catch { return null; } }

// force (sir checks install): an agent asked for it, so dependencies sir did not install are no reason to skip.
function ensure(ctx, { timeoutSec = 900, force = false } = {}) {
  const p = plan(ctx);
  if (!p.command) return { ran: false, reason: 'no checks.setup and no lockfile' };
  const stamp = readStamp(ctx);
  if (stamp && stamp.hash === p.hash && stack.depsPresent(ctx.root)) return { ran: false, command: p.command, reason: 'installed for this lockfile' };
  if (!force && !stamp && stack.depsPresent(ctx.root)) return { ran: false, command: p.command, reason: 'dependencies are installed and sir did not install them' };
  const r = checks.run({ name: 'deps-install', command: p.command, cwd: ctx.root, logsDir: path.join(ctx.runs, 'logs'), timeoutSec, resources: p.source === 'checks.setup' ? (ctx.config.check_resources || {})[checks.RESERVED] : [], locksDir: checks.locksDirOf(ctx.runs) });
  if (r.result === 'pass') {
    fs.mkdirSync(ctx.runs, { recursive: true });
    fs.writeFileSync(stampFile(ctx), JSON.stringify({ hash: p.hash, command: p.command, source: p.source, ts: new Date().toISOString() }, null, 2) + '\n');
  }
  return { ran: true, command: p.command, source: p.source, result: r.result, log: r.log || null };
}

module.exports = { plan, ensure };
