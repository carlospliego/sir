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

// The commands and the declared resources of checks.* in .sir/config.yaml. A check is a command string (or
// null), or { run, resources: [name, ...] }: resources are machine-wide things only one run may use at a time
// (a simulator, a daemon port); every run of that check holds an exclusive lock on each (lib/resource-lock.js).
function normalize(checks) {
  const commands = {};
  const resources = {};
  for (const [k, v] of Object.entries(checks || {})) {
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      commands[k] = v.run == null || v.run === '' ? null : String(v.run);
      const r = Array.isArray(v.resources) ? [...new Set(v.resources.map(String))].sort() : [];
      if (r.length) resources[k] = r;
    } else commands[k] = v;
  }
  return { commands, resources };
}

// Where the resource locks live: <runs>/locks of the main checkout, shared by every worktree.
// What every checkout of the repository shares lives in the main checkout's runs dir: resource locks, and the
// checks-active registry and parallel-unsafe mark, so a feature checkout's runs see the others' (5.26.0).
function sharedRuns(runsDir) {
  try {
    const repo = require('./repo');
    const abs = path.resolve(runsDir);
    if (path.basename(abs) !== 'runs' || path.basename(path.dirname(abs)) !== '.sir') return runsDir;
    const root = path.dirname(path.dirname(abs));
    const f = repo.featureCheckoutOf(root);
    if (f && f === fs.realpathSync(root)) return path.join(repo.repoMain(root), '.sir', 'runs');
  } catch { /* not a repository */ }
  return runsDir;
}
function locksDirOf(runsDir) { return path.join(sharedRuns(runsDir), 'locks'); }

// Run one command; `res` is the result an agent sees, `body` the output without the log header
// and `timedOut` whether it hit timeoutSec. With `resources`, the run first takes their locks in `locksDir`,
// waiting up to timeoutSec; a run that never gets them is an error (not a failure) naming the holder.
function execute({ name, command, cwd, logsDir, timeoutSec = 900, resources = [], locksDir = null }) {
  if (!command) return { res: { name, command: null, result: 'skipped', reason: `checks.${name} is not configured in .sir/config.yaml` }, body: '', timedOut: false };
  if (!resources || !resources.length) return executeNow({ name, command, cwd, logsDir, timeoutSec });
  if (!locksDir) throw new Error(`checks.${name} declares resources but no lock directory was given`);
  const held = require('./resource-lock').acquire(locksDir, resources, { waitSec: timeoutSec, holdSec: timeoutSec, check: name, cwd: realOr(cwd) });
  const extra = { resources: held.resources, waited_sec: held.waited_sec };
  if (!held.ok) {
    return { res: { name, command, result: 'error', exit_code: null, duration_ms: 0, error: held.reason, ...extra, summary: [held.reason], total_lines: 0 }, body: '', timedOut: false, lockTimeout: true };
  }
  try {
    const x = executeNow({ name, command, cwd, logsDir, timeoutSec });
    x.res = { ...x.res, ...extra };
    x.held = held.resources;
    return x;
  } finally {
    held.release();
  }
}

function executeNow({ name, command, cwd, logsDir, timeoutSec }) {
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
function baseSession({ root, base, runsDir, subdir, setup, logsDir, timeoutSec, setupResources = [], locksDir = null }) {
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
      if (!add.ok) {
        // The OS sandbox never lets a session write .git/worktrees: check the base commit in a plain copy of its files.
        const tar = `${wt}.tar`;
        fs.mkdirSync(wt, { recursive: true });
        const arc = gitIn(root, ['archive', '--format=tar', '-o', tar, base, '--', '.', ':(exclude).claude']);
        const un = arc.ok ? spawnSync('tar', ['-xf', tar, '-C', wt], { encoding: 'utf8' }) : null;
        try { fs.rmSync(tar, { force: true }); } catch { /* best effort */ }
        if (!un || un.status !== 0) { s.error = `could not create a worktree at ${base}: ${add.error}`; return s; }
      }
      s.roots = rootsOf(wt);
      s.cwd = subdir ? path.join(wt, subdir) : wt;
      if (subdir && !fs.existsSync(s.cwd)) {
        Object.assign(s, { error: `the directory ${subdir} did not exist at the base commit, so the check cannot run there`, cache: true });
        return s;
      }
      if (setup) {
        const { res, timedOut } = execute({ name: 'base-setup', command: setup, cwd: s.cwd, logsDir, timeoutSec, resources: setupResources, locksDir });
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
function runWithBaseline(opts) {
  const reg = register(opts.runsDir, opts.cwd);
  let results;
  try { results = runChecks(opts); } finally { reg.close(); }
  try { return noteAlongside(opts.runsDir, opts.cwd, results, reg.alongside()); } catch { return results; }
}

// ---- checks that fail only when another checkout's checks run at the same time (shared ports, databases,
// temp paths). Each run registers itself in <runs>/checks-active while it runs. A failure while another
// checkout's run was registered is noted and remembered with a fingerprint of the tree; a later pass of the
// same check in the same checkout, alone, on the same tree marks the project's checks parallel-unsafe
// (<runs>/parallel/unsafe.json), and /sir:build then runs one task at a time. Nothing here changes a result.
const activeDir = (runsDir) => path.join(sharedRuns(runsDir), 'checks-active');
const parallelDir = (runsDir) => path.join(sharedRuns(runsDir), 'parallel');
const realOr = (p) => { try { return fs.realpathSync(p); } catch { return path.resolve(p); } };
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };

function register(runsDir, cwd) {
  const dir = activeDir(runsDir);
  const me = realOr(cwd);
  const name = `${process.pid}-${crypto.randomBytes(4).toString('hex')}.json`;
  const seen = new Set();
  const look = () => {
    let names = [];
    try { names = fs.readdirSync(dir); } catch { return; }
    for (const n of names) {
      if (n === name) continue;
      try {
        const e = JSON.parse(fs.readFileSync(path.join(dir, n), 'utf8'));
        if (e && Number.isInteger(e.pid) && e.pid !== process.pid && alive(e.pid) && e.cwd && realOr(e.cwd) !== me) seen.add(realOr(e.cwd));
      } catch { /* torn or gone */ }
    }
  };
  try { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, name), JSON.stringify({ pid: process.pid, cwd: me })); } catch { /* best effort */ }
  look();
  return {
    close() { look(); try { fs.rmSync(path.join(dir, name), { force: true }); } catch { /* gone */ } },
    alongside: () => [...seen].sort(),
  };
}

// A fingerprint of the checkout's tree: HEAD, the diff against it and the untracked files (sir state left out).
function treePrint(cwd) {
  const top = repo.worktreeRoot(cwd) || cwd;
  const g = (args) => spawnSync('git', args, { cwd: top, maxBuffer: 1 << 28 });
  const head = g(['rev-parse', 'HEAD']);
  if (head.status !== 0) return null;
  const h = crypto.createHash('sha1');
  h.update(head.stdout);
  h.update(g(['diff', 'HEAD', '--binary', '--', '.', ':(exclude).sir', ':(exclude).claude']).stdout || '');
  const untracked = String(g(['ls-files', '-o', '--exclude-standard', '-z']).stdout || '').split('\0')
    .filter((p) => p && !p.startsWith('.sir/') && !p.startsWith('.claude/')).sort();
  for (const p of untracked) { h.update(p); try { h.update(fs.readFileSync(path.join(top, p))); } catch { /* gone */ } }
  return h.digest('hex');
}

function noteAlongside(runsDir, cwd, results, alongside) {
  const dir = parallelDir(runsDir);
  const suspects = path.join(dir, 'suspects.jsonl');
  const me = realOr(cwd);
  let print;
  const fp = () => (print === undefined ? (print = treePrint(cwd)) : print);
  for (const r of results) {
    if (r.result === 'fail' && alongside.length && r.resources && r.resources.length) {
      // It held its declared resources exclusively while it ran: the shared thing they name was not shared, so this
      // failure is no evidence the checks are parallel-unsafe, and must not cap every build at one task.
      r.note = `${r.note ? `${r.note}; ` : ''}failed while another checkout's checks ran (${alongside.join(', ')}), but it held ${r.resources.join(', ')} exclusively, so it is not counted toward parallel-unsafe`;
    } else if (r.result === 'fail' && alongside.length) {
      r.note = `${r.note ? `${r.note}; ` : ''}failed while another checkout's checks ran (${alongside.join(', ')})`;
      const at = fp();
      if (at) { fs.mkdirSync(dir, { recursive: true }); fs.appendFileSync(suspects, JSON.stringify({ check: r.name, cwd: me, tree: at, at: new Date().toISOString(), alongside }) + '\n'); }
    }
  }
  if (alongside.length) return results;
  const passed = results.filter((r) => r.result === 'pass').map((r) => r.name);
  if (!passed.length) return results;
  let rows = [];
  try { rows = fs.readFileSync(suspects, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean); } catch { return results; }
  const hit = rows.find((x) => x.cwd === me && passed.includes(x.check) && x.tree && x.tree === fp());
  if (hit) {
    fs.writeFileSync(path.join(dir, 'unsafe.json'), JSON.stringify({ check: hit.check, cwd: hit.cwd, failed_at: hit.at, at: new Date().toISOString(), alongside: hit.alongside }, null, 2) + '\n');
    fs.writeFileSync(suspects, rows.filter((x) => x !== hit).map((x) => JSON.stringify(x) + '\n').join(''));
  }
  return results;
}

// The parallel-unsafe mark, or null.
function parallelUnsafe(runsDir) {
  try { return JSON.parse(fs.readFileSync(path.join(parallelDir(runsDir), 'unsafe.json'), 'utf8')); } catch { return null; }
}

function resetParallel(runsDir) {
  for (const n of ['unsafe.json', 'suspects.jsonl']) fs.rmSync(path.join(parallelDir(runsDir), n), { force: true });
}

function runChecks({ root, cwd, runsDir, configured = {}, resources = {}, locksDir = locksDirOf(runsDir), names = [], task = null, baseCommit = null, timeoutSec = 900 }) {
  const logsDir = path.join(runsDir, 'logs');
  const needs = (name) => resources[name] || [];
  const validTask = !!task && TASK_ID.test(task);
  const list = !names.length || names[0] === 'all' ? Object.keys(configured).filter((n) => n !== RESERVED) : names;
  const runs = list.map((name) => {
    if (!NAME.test(name) || !(name in configured)) return { res: { name, result: 'error', error: `unknown check "${name}" (configured: ${Object.keys(configured).join(', ') || 'none'})` } };
    const command = configured[name];
    if (command && command.includes('{task}') && !validTask) return { res: { name, command, result: 'error', error: `checks.${name} needs a task id (--task <ID>)` } };
    return execute({ name, command: withTask(command, task), cwd, logsDir, timeoutSec, resources: needs(name), locksDir });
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
  const session = baseSession({ root, base: baseCommit, runsDir, subdir, setup, logsDir, timeoutSec, setupResources: needs(RESERVED), locksDir });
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
    const { res, body: baseBody, timedOut } = execute({ name: `base-${name}`, command, cwd: s.cwd, logsDir, timeoutSec, resources: needs(name), locksDir });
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

module.exports = { sharedRuns, run, enumerate, trim, cleanEnv, runWithBaseline, failureLines, record, parallelUnsafe, resetParallel, normalize, locksDirOf, RESERVED };
