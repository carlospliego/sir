'use strict';
// Checks that need a machine-wide resource (an iOS simulator, a Docker daemon port): `resources: [name]` on a
// check in .sir/config.yaml makes every run of it take an exclusive lock per resource, under the main checkout's
// .sir/runs/locks/, so parallel tasks in their own worktrees never use it at once (lib/resource-lock.js).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { ROOT, CLI, initRepo, cli, git, gitEnv, tmpdir } = require('./helpers');
const lock = require('../lib/resource-lock');

// The check: enter a shared room (mkdir fails if another run is inside, which it records), stay a while, leave.
// It exits with the code in ./status (0 when absent).
const CHECK = [
  'shared="$1"; stay="${2:-1}"',
  'if mkdir "$shared/inside" 2>/dev/null; then :; else echo OVERLAP >> "$shared/log"; fi',
  'echo ran >> "$shared/runs"',
  'sleep "$stay"',
  'rmdir "$shared/inside" 2>/dev/null',
  'if [ -f status ]; then exit "$(cat status)"; fi',
  'exit 0',
  '',
].join('\n');

// A repo with checks.e2e running check.sh; `resources` (array or null) is declared in the object form.
function repo({ resources = ['simulator'], stay = 1, extra = '' } = {}) {
  const dir = initRepo({ 'check.sh': CHECK });
  const shared = tmpdir('res-shared-');
  const cfg = path.join(dir, '.sir/config.yaml');
  const run = `sh check.sh ${shared} ${stay}`;
  const block = resources
    ? `  e2e:\n    run: ${JSON.stringify(run)}\n    resources: [${resources.join(', ')}]\n`
    : `  e2e: ${JSON.stringify(run)}\n`;
  fs.writeFileSync(cfg, fs.readFileSync(cfg, 'utf8').replace(/^checks:\n/m, `checks:\n${block}${extra}`));
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'checks');
  return { dir, shared };
}

function worktree(dir) {
  const wt = path.join(tmpdir('res-wt-'), 'wt');
  git(dir, 'worktree', 'add', '-q', '-b', 'side', wt);
  return wt;
}

// `sir checks run` as a concurrent child process; resolves with its exit code and JSON.
function runAsync(cwd, args) {
  return new Promise((resolve) => {
    const p = spawn(process.execPath, [CLI, 'checks', 'run', ...args], { cwd, env: gitEnv() });
    let out = '';
    p.stdout.on('data', (d) => { out += d; });
    p.on('close', (code) => { let json = null; try { json = JSON.parse(out); } catch { /* text */ } resolve({ code, json }); });
  });
}

const readOr = (f) => { try { return fs.readFileSync(f, 'utf8'); } catch { return ''; } };
const locksDir = (dir) => path.join(dir, '.sir/runs/locks');

test('config: a check may be an object {run, resources}; commands stay strings for every caller, resources sorted', () => {
  const { dir } = repo({ resources: ['simulator', 'docker'] });
  const c = require('../lib/config').load(dir).config;
  assert.equal(typeof c.checks.e2e, 'string', 'config.checks.<name> is the command');
  assert.match(c.checks.e2e, /^sh check\.sh /);
  assert.deepEqual(c.check_resources, { e2e: ['docker', 'simulator'] });
  assert.equal(c.checks.test, null, 'the string form is unchanged');
  assert.match(cli(dir, ['config', 'get', 'checks.e2e']).json.value, /^sh check\.sh /);
});

test('config: the schema rejects an unknown key, a bad resource name, or resources without a command', () => {
  const schema = require('../lib/schema');
  const errs = (checks) => schema.check('config', { version: 1, checks }).filter((e) => e.startsWith('$.checks'));
  assert.deepEqual(errs({ e2e: { run: 'x', resources: ['simulator', 'docker-5432'] } }), []);
  assert.deepEqual(errs({ e2e: 'x', lint: null }), []);
  assert.notDeepEqual(errs({ e2e: { run: 'x', resource: ['sim'] } }), [], 'unknown key');
  assert.notDeepEqual(errs({ e2e: { run: 'x', resources: ['../etc'] } }), [], 'a resource name is a file name');
  assert.notDeepEqual(errs({ e2e: { resources: ['sim'] } }), [], 'run is required');
});

test('resource-lock: acquire takes the locks in sorted order and release removes only its own', () => {
  const d = path.join(tmpdir('res-unit-'), 'locks');
  const a = lock.acquire(d, ['b', 'a', 'b'], { waitSec: 1, holdSec: 10, check: 'x', cwd: '/w' });
  assert.equal(a.ok, true);
  assert.deepEqual(a.resources, ['a', 'b']);
  assert.ok(fs.existsSync(path.join(d, 'resource-a.lock')) && fs.existsSync(path.join(d, 'resource-b.lock')));
  const rec = JSON.parse(fs.readFileSync(path.join(d, 'resource-a.lock'), 'utf8'));
  assert.equal(rec.pid, process.pid);
  assert.equal(rec.check, 'x');
  const t0 = Date.now();
  const b = lock.acquire(d, ['a'], { waitSec: 0.3, holdSec: 10, check: 'y', cwd: '/v' });
  assert.equal(b.ok, false);
  assert.equal(b.resource, 'a');
  assert.ok(Date.now() - t0 >= 250, 'it waited');
  assert.match(b.reason, /resource "a".*check x.*pid \d+/);
  a.release();
  assert.deepEqual(fs.readdirSync(d).filter((n) => n.endsWith('.lock')), []);
  // A release after another holder took over leaves the new lock alone.
  const c = lock.acquire(d, ['a'], { waitSec: 1, holdSec: 10 });
  fs.writeFileSync(path.join(d, 'resource-a.lock'), JSON.stringify({ pid: process.pid, token: 'other', expires: new Date(Date.now() + 60000).toISOString() }));
  c.release();
  assert.ok(fs.existsSync(path.join(d, 'resource-a.lock')));
});

test('resource-lock: a lock whose holder pid is dead, or past its expiry, is broken', () => {
  const d = path.join(tmpdir('res-stale-'), 'locks');
  fs.mkdirSync(d, { recursive: true });
  const dead = spawn(process.execPath, ['-e', '0']);
  return new Promise((resolve) => dead.on('close', resolve)).then(() => {
    fs.writeFileSync(path.join(d, 'resource-sim.lock'), JSON.stringify({ pid: dead.pid, token: 't', check: 'old', expires: new Date(Date.now() + 3600000).toISOString() }));
    const a = lock.acquire(d, ['sim'], { waitSec: 0.5, holdSec: 10 });
    assert.equal(a.ok, true, 'dead holder');
    a.release();
    fs.writeFileSync(path.join(d, 'resource-sim.lock'), JSON.stringify({ pid: process.pid, token: 't', check: 'old', expires: new Date(Date.now() - 1000).toISOString() }));
    const b = lock.acquire(d, ['sim'], { waitSec: 0.5, holdSec: 10 });
    assert.equal(b.ok, true, 'expired');
    b.release();
  });
});

test('checks run: two checkouts running a check that needs the same resource never overlap; the second one waits', async () => {
  const { dir, shared } = repo({ resources: ['simulator'], stay: 1 });
  const wt = worktree(dir);
  const [a, b] = await Promise.all([runAsync(dir, ['e2e']), runAsync(wt, ['e2e'])]);
  assert.equal(a.code, 0, JSON.stringify(a.json));
  assert.equal(b.code, 0, JSON.stringify(b.json));
  assert.equal(readOr(path.join(shared, 'log')), '', 'never two runs inside at once');
  assert.equal(readOr(path.join(shared, 'runs')).trim().split('\n').length, 2, 'both ran');
  const ra = a.json.results[0];
  const rb = b.json.results[0];
  assert.deepEqual(ra.resources, ['simulator']);
  assert.deepEqual(rb.resources, ['simulator']);
  assert.equal(typeof ra.waited_sec, 'number');
  assert.ok(Math.max(ra.waited_sec, rb.waited_sec) >= 0.5, `one waited for the other (${ra.waited_sec}, ${rb.waited_sec})`);
  assert.deepEqual(fs.readdirSync(locksDir(dir)).filter((n) => n.endsWith('.lock')), [], 'both released, in the main checkout');
  assert.ok(!fs.existsSync(path.join(wt, '.sir/runs/locks')), 'the worktree holds no locks of its own');
});

test('checks run: a check with no resources is unaffected and runs alongside (the control)', async () => {
  const { dir, shared } = repo({ resources: null, stay: 1 });
  const wt = worktree(dir);
  const [a, b] = await Promise.all([runAsync(dir, ['e2e']), runAsync(wt, ['e2e'])]);
  assert.equal(a.code, 0);
  assert.equal(b.code, 0);
  assert.match(readOr(path.join(shared, 'log')), /OVERLAP/, 'without a resource the runs overlap');
  assert.ok(!('waited_sec' in a.json.results[0]) && !('resources' in a.json.results[0]));
});

test('checks run: a check that never gets its resource is an error naming the resource and the holder, not a test failure', () => {
  const { dir, shared } = repo({ resources: ['simulator'] });
  fs.mkdirSync(locksDir(dir), { recursive: true });
  fs.writeFileSync(path.join(locksDir(dir), 'resource-simulator.lock'), JSON.stringify({ pid: process.pid, token: 'held', check: 'e2e', cwd: '/elsewhere', acquired_at: new Date().toISOString(), expires: new Date(Date.now() + 3600000).toISOString() }));
  const t0 = Date.now();
  const r = cli(dir, ['checks', 'run', 'e2e', '--timeout', '1']);
  assert.ok(Date.now() - t0 < 8000);
  assert.notEqual(r.code, 0);
  const res = r.json.results[0];
  assert.equal(res.result, 'error', 'not "fail"');
  assert.match(res.error, /resource "simulator"/);
  assert.match(res.error, new RegExp(`pid ${process.pid}`));
  assert.match(res.error, /\/elsewhere/);
  assert.ok(res.waited_sec >= 0.9);
  assert.deepEqual(res.resources, ['simulator']);
  assert.equal(readOr(path.join(shared, 'runs')), '', 'the check never ran');
  assert.ok(fs.existsSync(path.join(locksDir(dir), 'resource-simulator.lock')), 'the holder keeps its lock');
});

test('checks run: the locks are released after a failure and after a timeout', () => {
  const { dir } = repo({ resources: ['simulator'], stay: 0 });
  fs.writeFileSync(path.join(dir, 'status'), '1\n');
  assert.equal(cli(dir, ['checks', 'run', 'e2e']).json.results[0].result, 'fail');
  assert.ok(!fs.existsSync(path.join(locksDir(dir), 'resource-simulator.lock')), 'released after a failure');
  const slow = repo({ resources: ['simulator'], stay: 4 });
  const r = cli(slow.dir, ['checks', 'run', 'e2e', '--timeout', '1']).json.results[0];
  assert.equal(r.result, 'error');
  assert.match(r.error, /timed out/);
  assert.ok(!fs.existsSync(path.join(locksDir(slow.dir), 'resource-simulator.lock')), 'released after a timeout');
});

test('checks run: a failure while holding its resources beside another checkout\'s run is not a parallel-unsafe suspect', () => {
  const { dir } = repo({ resources: ['simulator'], stay: 0 });
  const active = path.join(dir, '.sir/runs/checks-active');
  fs.mkdirSync(active, { recursive: true });
  fs.writeFileSync(path.join(active, 'other.json'), JSON.stringify({ pid: process.pid, cwd: tmpdir('res-other-') }));
  fs.writeFileSync(path.join(dir, 'status'), '1\n');
  const failed = cli(dir, ['checks', 'run', 'e2e']).json.results[0];
  assert.equal(failed.result, 'fail');
  assert.match(failed.note, /held .*simulator.* exclusively/);
  assert.ok(!fs.existsSync(path.join(dir, '.sir/runs/parallel/suspects.jsonl')), 'no suspect recorded');
  fs.rmSync(path.join(active, 'other.json'));
  fs.rmSync(path.join(dir, 'status'));
  assert.equal(cli(dir, ['checks', 'run', 'e2e']).code, 0);
  assert.equal(require('../lib/checks').parallelUnsafe(path.join(dir, '.sir/runs')), null);
});

test('verify mutant: a check that declares resources takes them in the main checkout', () => {
  const { dir } = repo({ resources: ['simulator'], stay: 0 });
  fs.writeFileSync(path.join(dir, 'a.txt'), 'one\n');
  const r = cli(dir, ['verify', 'mutant', '--file', 'a.txt', '--find', 'one', '--replace', 'two', '--check', 'e2e']);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.deepEqual(r.json.check.resources, ['simulator']);
  assert.equal(typeof r.json.check.waited_sec, 'number');
});

test('init: the CLAUDE.md checks block shows an object-form check by its command', () => {
  const { checksBlock } = require('../lib/init');
  const block = checksBlock({ test: 'npm test', e2e: { run: 'npm run e2e:ios', resources: ['simulator'] }, lint: null });
  assert.match(block, /- e2e: `npm run e2e:ios` \(resources: simulator\)/);
  assert.doesNotMatch(block, /object Object/);
  const { dir } = repo({ resources: null });
  const r = cli(dir, ['init', 'apply', '--json', JSON.stringify({ prefix: 'DEMO', checks: { ios: { run: 'npm run e2e:ios', resources: ['simulator'] } } })]);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.deepEqual(require('../lib/config').load(dir).config.check_resources, { ios: ['simulator'] }, 'init writes an object-form answer as given');
});

test('docs: PDLC.md, architecture.md and the config schema document check resources', () => {
  const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
  assert.match(read('PDLC.md'), /resources: \[simulator\]/, 'the PDLC config example shows resources');
  const arch = read('docs/architecture.md').split('\n').find((l) => l.startsWith('**Parallel builds:**'));
  assert.match(arch, /resources/);
  assert.match(arch, /\.sir\/runs\/locks\/resource-/);
  assert.match(read('schemas/config.schema.json'), /resources/);
  assert.match(read('README.md'), /under `resources`/);
});

test('checks run --cwd: a copy in no repository (a mutant under $TMPDIR) locks in the main checkout it was run from', () => {
  const { dir, shared } = repo({ resources: ['simulator'], stay: 0 });
  const m = cli(dir, ['verify', 'mutant', '--file', 'check.sh', '--find', 'exit 0', '--replace', 'exit 0 ']);
  assert.equal(m.code, 0, m.stdout);
  fs.mkdirSync(locksDir(dir), { recursive: true });
  fs.writeFileSync(path.join(locksDir(dir), 'resource-simulator.lock'), JSON.stringify({ pid: process.pid, token: 'held', check: 'e2e', cwd: dir, expires: new Date(Date.now() + 3600000).toISOString() }));
  const r = cli(dir, ['checks', 'run', 'e2e', '--cwd', m.json.dir, '--timeout', '1']).json.results[0];
  assert.equal(r.result, 'error');
  assert.match(r.error, /resource "simulator"/);
  assert.equal(readOr(path.join(shared, 'runs')), '', 'the copy waited for the lock in the main checkout');
  fs.rmSync(m.json.dir, { recursive: true, force: true });
});
