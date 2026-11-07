'use strict';
// Run configured checks; persist full output, return only what an agent needs (Observe & Trim).
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');

const SIGNAL = /(fail|error|✖|✗|×|assert|exception|panic|traceback|not ok|denied|cannot|undefined|expected|warning:)/i;

function trim(output, { maxLines = 40, tail = 15 } = {}) {
  const lines = output.split(/\r?\n/);
  const picked = [];
  const seen = new Set();
  const add = (l) => { const k = l.trim(); if (k && !seen.has(k)) { seen.add(k); picked.push(l.length > 300 ? l.slice(0, 297) + '...' : l); } };
  lines.forEach((l) => { if (SIGNAL.test(l)) add(l); });
  const signal = picked.slice(0, maxLines - tail);
  picked.length = 0; seen.clear();
  signal.forEach(add);
  lines.slice(-tail).forEach(add);
  return { lines: picked.slice(0, maxLines), total_lines: lines.length };
}

// Child commands get the user's env minus test-runner context (so `node --test` inside sir's own
// test run, or a nested runner, behaves like a fresh invocation).
function cleanEnv(extra) {
  const env = { ...process.env, ...extra };
  delete env.NODE_TEST_CONTEXT;
  return env;
}

function stamp() { return new Date().toISOString().replace(/[:.]/g, '-'); }

function run({ name, command, cwd, logsDir, timeoutSec = 900 }) {
  if (!command) return { name, command: null, result: 'skipped', reason: `checks.${name} is not configured in .sir/config.yaml` };
  fs.mkdirSync(logsDir, { recursive: true });
  const log = path.join(logsDir, `${stamp()}-${name}.log`);
  const start = Date.now();
  const r = spawnSync('sh', ['-c', command], { cwd, encoding: 'utf8', timeout: timeoutSec * 1000, maxBuffer: 256 * 1024 * 1024, env: cleanEnv({ CI: process.env.CI || '1', FORCE_COLOR: '0', NO_COLOR: '1' }) });
  const output = `$ ${command}\n# cwd: ${cwd}\n${r.stdout || ''}${r.stderr ? `\n--- stderr ---\n${r.stderr}` : ''}`;
  fs.writeFileSync(log, output);
  const duration_ms = Date.now() - start;
  let result;
  if (r.error && r.error.code === 'ETIMEDOUT') result = 'error';
  else if (r.error) result = 'error';
  else result = r.status === 0 ? 'pass' : 'fail';
  const t = trim(output);
  return {
    name, command, result, exit_code: r.status, duration_ms, log,
    ...(r.error ? { error: r.error.code === 'ETIMEDOUT' ? `timed out after ${timeoutSec}s` : r.error.message } : {}),
    summary: result === 'pass' ? t.lines.slice(-3) : t.lines,
    total_lines: t.total_lines,
  };
}

// Run an AC's enumerate command: exit 0 = PASS, 1 = FAIL, anything else = UNCLEAR.
function enumerate({ command, cwd, logsDir, label, timeoutSec = 300 }) {
  fs.mkdirSync(logsDir, { recursive: true });
  const script = path.join(logsDir, `${stamp()}-${label}.sh`);
  fs.writeFileSync(script, `set -o pipefail 2>/dev/null || true\n${command}\n`);
  const r = spawnSync('bash', [script], { cwd, encoding: 'utf8', timeout: timeoutSec * 1000, maxBuffer: 64 * 1024 * 1024, env: cleanEnv({}) });
  const log = script.replace(/\.sh$/, '.log');
  fs.writeFileSync(log, `$ ${command}\n${r.stdout || ''}${r.stderr ? `\n--- stderr ---\n${r.stderr}` : ''}`);
  const verdict = r.error ? 'UNCLEAR' : r.status === 0 ? 'PASS' : r.status === 1 ? 'FAIL' : 'UNCLEAR';
  return { verdict, exit_code: r.status, log, summary: trim(`${r.stdout || ''}\n${r.stderr || ''}`, { maxLines: 20, tail: 10 }).lines };
}

function gitIn(root, args, timeoutSec = 120) {
  const r = spawnSync('git', args, { cwd: root, encoding: 'utf8', timeout: timeoutSec * 1000, env: cleanEnv({}) });
  return { ok: !r.error && r.status === 0, error: r.error ? r.error.message : (r.stderr || '').trim() };
}

// Re-run a failing check at the task's base commit in a throwaway worktree under runsDir.
// Returns {pre_existing: true|false|null, note?, base: {result, cached, log, error?, setup?: {result, log}}}.
// null = the base could not be checked (worktree, setup or the check itself errored), or it failed
// with no checks.setup: a bare checkout has no installed dependencies, so that failure proves nothing.
// Only pass/fail base results are cached, keyed by base commit, check name and command + setup.
const NO_SETUP_NOTE = 'the check also fails at the base commit, but checks.setup is not configured, so the base checkout had no dependencies installed and the failure may only be that; set checks.setup in .sir/config.yaml to tell a pre-existing failure from a new one';

function baseline({ root, base, name, command, setup = null, runsDir, timeoutSec = 900, subdir = '' }) {
  const logsDir = path.join(runsDir, 'logs');
  const hash = crypto.createHash('sha256').update(`${command}\0${setup || ''}`).digest('hex').slice(0, 8);
  const cacheFile = path.join(runsDir, 'baseline', `${String(base).slice(0, 12)}-${name}-${hash}.json`);
  const verdict = (b) => {
    if (b.result === 'fail' && !setup) return { pre_existing: null, note: NO_SETUP_NOTE, base: b };
    return { pre_existing: b.result === 'fail' ? true : b.result === 'pass' ? false : null, base: b };
  };
  gitIn(root, ['worktree', 'prune']);
  try {
    const c = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
    if (c.base_commit === base && c.command === command && c.setup === setup && (c.result === 'pass' || c.result === 'fail')) {
      return verdict({ result: c.result, cached: true, log: c.log });
    }
  } catch { /* cache miss */ }
  const wt = path.join(runsDir, 'baseline-wt', `${String(base).slice(0, 12)}-${name}-${process.pid}-${Date.now()}`);
  try {
    fs.mkdirSync(path.dirname(wt), { recursive: true });
    const add = gitIn(root, ['worktree', 'add', '--detach', wt, base]);
    if (!add.ok) return verdict({ result: 'error', cached: false, log: null, error: `could not create a worktree at ${base}: ${add.error}` });
    const cwd = subdir && fs.existsSync(path.join(wt, subdir)) ? path.join(wt, subdir) : wt;
    let setupInfo;
    if (setup) {
      const s = run({ name: `base-setup-${name}`, command: setup, cwd, logsDir, timeoutSec });
      setupInfo = { result: s.result, log: s.log };
      if (s.result !== 'pass') return verdict({ result: 'error', cached: false, log: null, error: 'checks.setup failed at the base commit', setup: setupInfo });
    }
    const r = run({ name: `base-${name}`, command, cwd, logsDir, timeoutSec });
    const b = { result: r.result, cached: false, log: r.log, ...(r.error ? { error: r.error } : {}), ...(setupInfo ? { setup: setupInfo } : {}) };
    if (r.result === 'pass' || r.result === 'fail') {
      fs.mkdirSync(path.dirname(cacheFile), { recursive: true });
      fs.writeFileSync(cacheFile, JSON.stringify({ base_commit: base, name, command, setup, result: r.result, log: r.log, ts: new Date().toISOString() }, null, 2) + '\n');
    }
    return verdict(b);
  } finally {
    gitIn(root, ['worktree', 'remove', '--force', wt]);
    fs.rmSync(wt, { recursive: true, force: true });
    gitIn(root, ['worktree', 'prune']);
  }
}

// The persisted shape of one check result: run state stores it as is; the receipt passes `root`
// so every log path (log, base.log, base.setup.log) is repo-relative. Absent fields stay absent;
// pre_existing: null is kept.
function record(r, { root = null } = {}) {
  const rel = (p) => (p && root ? path.relative(root, p) : p);
  const base = r.base && {
    ...r.base,
    ...(r.base.log ? { log: rel(r.base.log) } : {}),
    ...(r.base.setup ? { setup: { ...r.base.setup, ...(r.base.setup.log ? { log: rel(r.base.setup.log) } : {}) } } : {}),
  };
  return {
    name: r.name,
    ...(r.command ? { command: r.command } : {}),
    result: r.result,
    ...(r.log ? { log: rel(r.log) } : {}),
    ...('pre_existing' in r ? { pre_existing: r.pre_existing } : {}),
    ...(r.note ? { note: r.note } : {}),
    ...(base ? { base } : {}),
  };
}

module.exports = { run, enumerate, trim, cleanEnv, baseline, record };
