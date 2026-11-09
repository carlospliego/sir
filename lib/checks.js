'use strict';
// Run configured checks; persist full output, return only what an agent needs (Observe & Trim).
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');
const repo = require('./repo');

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

// The project's own tool directories (lib/stack.js), in `cwd` or else in its main checkout.
function localTools(cwd) {
  let main = null;
  try { main = require('./repo').mainRoot(cwd); } catch { /* not a repository */ }
  return require('./stack').localToolEnv([cwd, main].filter(Boolean));
}

function stamp() { return new Date().toISOString().replace(/[:.]/g, '-'); }

// Run one command; `res` is the result an agent sees, `body` the output without the log header
// and `timedOut` whether it hit timeoutSec.
function execute({ name, command, cwd, logsDir, timeoutSec = 900 }) {
  if (!command) return { res: { name, command: null, result: 'skipped', reason: `checks.${name} is not configured in .sir/config.yaml` }, body: '', timedOut: false };
  fs.mkdirSync(logsDir, { recursive: true });
  const log = path.join(logsDir, `${stamp()}-${name}.log`);
  const start = Date.now();
  const r = spawnSync('sh', ['-c', command], { cwd, encoding: 'utf8', timeout: timeoutSec * 1000, maxBuffer: 256 * 1024 * 1024, env: cleanEnv({ CI: process.env.CI || '1', FORCE_COLOR: '0', NO_COLOR: '1', ...localTools(cwd) }) });
  const body = `${r.stdout || ''}${r.stderr ? `\n--- stderr ---\n${r.stderr}` : ''}`;
  const output = `$ ${command}\n# cwd: ${cwd}\n${body}`;
  fs.writeFileSync(log, output);
  const duration_ms = Date.now() - start;
  const timedOut = !!(r.error && r.error.code === 'ETIMEDOUT');
  const result = r.error ? 'error' : r.status === 0 ? 'pass' : 'fail';
  const t = trim(output);
  const res = {
    name, command, result, exit_code: r.status, duration_ms, log,
    ...(r.error ? { error: timedOut ? `timed out after ${timeoutSec}s` : r.error.message } : {}),
    summary: result === 'pass' ? t.lines.slice(-3) : t.lines,
    total_lines: t.total_lines,
  };
  return { res, body, timedOut };
}

function run(opts) { return execute(opts).res; }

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

// Pre-existing failures. runWithBaseline runs checks and re-runs each failing one at the task's base
// commit, in one throwaway worktree per call (checks.setup runs there once, first). Verdicts:
//   pre_existing: true  - the base fails too, and every failure line of this run is a failure line
//                         of the base run, so this run fails no way the base did not;
//   pre_existing: false - the base passes, or this run has failure lines the base run lacks;
//   pre_existing: null  - the base could not be checked (worktree, missing subdirectory, setup,
//                         timeout, exception), or it failed with no usable checks.setup: a bare
//                         checkout has no installed dependencies, so that failure proves nothing.
// Base results are cached in <runs>/baseline, keyed by base commit, check name, command, setup and
// subdirectory: pass, fail, a setup failure, a missing subdirectory and a timeout (a timeout only
// for a run whose timeout is no longer). A cache hit starts no git process.
const RESERVED = 'setup'; // checks.setup: left out of `all`, never re-run at the base, prepares the base worktree
const TASK_ID = /^[A-Z][A-Z0-9]{1,9}-\d{2,6}$/;
const NAME = /^[a-z][a-z0-9_-]{0,30}$/;
const FAILURE = /fail|error|not ok|[✖✗×]/i;
const NO_SETUP_NOTE = 'the check also fails at the base commit, but checks.setup is not configured, so the base checkout had no dependencies installed and the failure may only be that; set checks.setup in .sir/config.yaml to tell a pre-existing failure from a new one';
const TASK_SETUP_NOTE = 'the check also fails at the base commit, but checks.setup uses {task} and the task id is not valid, so setup did not run, the base checkout had no dependencies installed and the failure may only be that';

function withTask(command, task) { return command && command.includes('{task}') ? command.split('{task}').join(task) : command; }

// A checkout's path as given and as resolved, longest first (so neither is left half-removed).
function rootsOf(dir) {
  let real = dir;
  try { real = fs.realpathSync(dir); } catch { /* keep as given */ }
  return [...new Set([dir, real])].sort((a, b) => b.length - a.length);
}

// The failure lines of a check's output, comparable across checkouts: lines that name a failure
// (fail, error, not ok or a cross mark), with the checkout's own path and every digit removed.
function failureLines(output, roots = []) {
  const found = new Set();
  for (const raw of String(output).split(/\r?\n/)) {
    if (!FAILURE.test(raw)) continue;
    let line = raw;
    for (const r of roots) if (r) line = line.split(r).join('');
    line = line.replace(/\d/g, '').replace(/\s+/g, ' ').trim();
    if (line) found.add(line);
  }
  return [...found];
}

function verdict(b, headLines, baseLines, { setup, setupNote }) {
  if (b.result === 'pass') return { pre_existing: false, base: b };
  if (b.result !== 'fail') return { pre_existing: null, base: b };
  if (!setup) return { pre_existing: null, note: setupNote || NO_SETUP_NOTE, base: b };
  const atBase = new Set(baseLines);
  const added = headLines.filter((l) => !atBase.has(l));
  if (!added.length) return { pre_existing: true, base: b };
  const shown = added.slice(0, 3).map((l) => JSON.stringify(l.length > 200 ? `${l.slice(0, 197)}...` : l)).join(', ');
  return { pre_existing: false, note: `the check also fails at the base commit, but ${added.length} failure line(s) of this run are not failures there, so the task added a failure: ${shown}${added.length > 3 ? ', ...' : ''}`, base: b };
}

function baseCache({ runsDir, base, setup, subdir }) {
  const dir = path.join(runsDir, 'baseline');
  const file = (name, command) => {
    const hash = crypto.createHash('sha256').update(`${command}\0${setup || ''}\0${subdir}`).digest('hex').slice(0, 8);
    return path.join(dir, `${String(base).slice(0, 12)}-${name}-${hash}.json`);
  };
  return {
    get(name, command, timeoutSec) {
      let c;
      try { c = JSON.parse(fs.readFileSync(file(name, command), 'utf8')); } catch { return null; }
      if (c.base_commit !== base || c.command !== command || c.setup !== setup || c.subdir !== subdir) return null;
      if (!['pass', 'fail', 'error'].includes(c.result)) return null;
      if (c.timed_out && !(timeoutSec <= c.timeout_sec)) return null; // a longer timeout may finish
      return { result: c.result, cached: true, log: c.log || null, ...(c.error ? { error: c.error } : {}), ...(c.setup_run ? { setup: c.setup_run } : {}), lines: c.failure_lines || [] };
    },
    put(entry) {
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(file(entry.name, entry.command), JSON.stringify({ base_commit: base, setup, subdir, ...entry, ts: new Date().toISOString() }, null, 2) + '\n');
    },
  };
}

// The base worktree for one runWithBaseline call: made on first use, setup run once, removed by close().
function baseSession({ root, base, runsDir, subdir, setup, logsDir, timeoutSec }) {
  let s = null;
  const open = () => {
    if (s) return s;
    s = { wt: null };
    try {
      gitIn(root, ['worktree', 'prune']);
      const wt = path.join(runsDir, 'baseline-wt', `${String(base).slice(0, 12)}-${process.pid}-${Date.now()}`);
      fs.mkdirSync(path.dirname(wt), { recursive: true });
      s.wt = wt;
      const add = gitIn(root, ['worktree', 'add', '--detach', wt, base]);
      if (!add.ok) { s.error = `could not create a worktree at ${base}: ${add.error}`; return s; }
      s.roots = rootsOf(wt);
      s.cwd = subdir ? path.join(wt, subdir) : wt;
      if (subdir && !fs.existsSync(s.cwd)) {
        Object.assign(s, { error: `the directory ${subdir} did not exist at the base commit, so the check cannot run there`, cache: true });
        return s;
      }
      if (setup) {
        const { res, timedOut } = execute({ name: 'base-setup', command: setup, cwd: s.cwd, logsDir, timeoutSec });
        s.setup = { result: res.result, log: res.log };
        if (res.result !== 'pass') {
          Object.assign(s, { error: `checks.setup failed at the base commit${res.error ? ` (${res.error})` : ''}`, cache: res.result === 'fail' || timedOut, timedOut });
        }
      }
    } catch (e) {
      Object.assign(s, { error: `the base commit could not be checked: ${e.message}`, cache: false });
    }
    return s;
  };
  const close = () => {
    if (!s || !s.wt) return;
    gitIn(root, ['worktree', 'remove', '--force', s.wt]);
    try { fs.rmSync(s.wt, { recursive: true, force: true }); } catch { /* best effort */ }
    gitIn(root, ['worktree', 'prune']);
  };
  return { open, close };
}

// Run checks (`all` or no names = every configured check but checks.setup; {task} in a command is
// the task id) and, when baseCommit is set, baseline each failing one (see above). Never throws for
// a base-side problem: that check gets pre_existing: null with the error.
function runWithBaseline({ root, cwd, runsDir, configured = {}, names = [], task = null, baseCommit = null, timeoutSec = 900 }) {
  const logsDir = path.join(runsDir, 'logs');
  const validTask = !!task && TASK_ID.test(task);
  const list = !names.length || names[0] === 'all' ? Object.keys(configured).filter((n) => n !== RESERVED) : names;
  const runs = list.map((name) => {
    if (!NAME.test(name) || !(name in configured)) return { res: { name, result: 'error', error: `unknown check "${name}" (configured: ${Object.keys(configured).join(', ') || 'none'})` } };
    const command = configured[name];
    if (command && command.includes('{task}') && !validTask) return { res: { name, command, result: 'error', error: `checks.${name} needs a task id (--task <ID>)` } };
    return execute({ name, command: withTask(command, task), cwd, logsDir, timeoutSec });
  });
  const failing = baseCommit ? runs.filter((x) => x.res.result === 'fail' && x.res.name !== RESERVED) : [];
  if (!failing.length) return runs.map((x) => x.res);

  let setup = configured[RESERVED] || null;
  let setupNote = null;
  if (setup && setup.includes('{task}')) {
    if (validTask) setup = withTask(setup, task);
    else { setup = null; setupNote = TASK_SETUP_NOTE; }
  }
  // The check's directory relative to its checkout root ('' at the root), found once and without git.
  let subdir = '';
  let headRoots = [];
  try {
    const top = repo.worktreeRoot(cwd) || cwd;
    headRoots = rootsOf(top);
    const rel = path.relative(fs.realpathSync(top), fs.realpathSync(cwd));
    if (rel && !rel.startsWith('..') && !path.isAbsolute(rel)) subdir = rel.split(path.sep).join('/');
  } catch { /* treat as the checkout root */ }
  const opts = { setup, setupNote };
  const cache = baseCache({ runsDir, base: baseCommit, setup, subdir });
  const session = baseSession({ root, base: baseCommit, runsDir, subdir, setup, logsDir, timeoutSec });
  const one = ({ res: { name, command }, body }) => {
    const headLines = failureLines(body, headRoots);
    const hit = cache.get(name, command, timeoutSec);
    if (hit) { const { lines, ...b } = hit; return verdict(b, headLines, lines, opts); }
    const s = session.open();
    const timeout = (t) => (t ? { timed_out: true, timeout_sec: timeoutSec } : {});
    if (s.error) {
      const b = { result: 'error', cached: false, log: null, error: s.error, ...(s.setup ? { setup: s.setup } : {}) };
      if (s.cache) cache.put({ name, command, result: 'error', log: null, error: s.error, setup_run: s.setup || null, failure_lines: [], ...timeout(s.timedOut) });
      return verdict(b, headLines, [], opts);
    }
    const { res, body: baseBody, timedOut } = execute({ name: `base-${name}`, command, cwd: s.cwd, logsDir, timeoutSec });
    const b = { result: res.result, cached: false, log: res.log, ...(res.error ? { error: res.error } : {}), ...(s.setup ? { setup: s.setup } : {}) };
    const baseLines = failureLines(baseBody, s.roots);
    if (res.result === 'pass' || res.result === 'fail' || timedOut) {
      cache.put({ name, command, result: res.result, log: res.log, ...(res.error ? { error: res.error } : {}), setup_run: s.setup || null, failure_lines: baseLines, ...timeout(timedOut) });
    }
    return verdict(b, headLines, baseLines, opts);
  };
  try {
    for (const x of failing) {
      let v;
      try { v = one(x); } catch (e) { v = { pre_existing: null, base: { result: 'error', cached: false, log: null, error: `the base commit could not be checked: ${e.message}` } }; }
      x.res = { ...x.res, ...v };
    }
  } finally {
    session.close();
  }
  return runs.map((x) => x.res);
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

module.exports = { run, enumerate, trim, cleanEnv, runWithBaseline, failureLines, record, RESERVED };
