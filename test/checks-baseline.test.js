'use strict';
// Pre-existing failures: a check that fails during a task is re-run at the task's base commit.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { ROOT, initRepo, cli, git, tmpdir } = require('./helpers');

// check.sh exits with the code in ./status; prints a marker when setup ran; sleeps when ./slow exists;
// prints ./failures and, when ./print-path exists, a failure line that holds its own directory;
// leaves an untracked file behind so worktree removal has to force.
const CHECK = [
  'if [ -f .setup-ran ]; then echo setup-seen; fi',
  'if [ -f slow ]; then sleep 5; fi',
  'if [ -f failures ]; then cat failures; fi',
  'if [ -f print-path ]; then echo "FAIL $(pwd)/x.test.js"; fi',
  'touch leftover.tmp',
  'if [ -n "$COUNTER" ]; then echo run >> "$COUNTER"; fi',
  'exit "$(cat status)"',
  '',
].join('\n');

// A repo whose base commit has the given files, a task state with that base_commit, and HEAD on top.
function repo({ base = {}, head = {}, checks = {} } = {}) {
  const dir = initRepo({ 'check.sh': CHECK, status: '1\n', ...base });
  const counter = path.join(tmpdir('sir-counter-'), 'runs');
  const cfg = path.join(dir, '.sir/config.yaml');
  let yaml = fs.readFileSync(cfg, 'utf8').replace(/test: .*/, `test: "COUNTER=${counter} sh check.sh"`);
  for (const [k, v] of Object.entries(checks)) {
    const line = new RegExp(`^  ${k}: .*$`, 'm');
    yaml = line.test(yaml) ? yaml.replace(line, `  ${k}: "${v}"`) : yaml.replace(/^checks:\n/m, `checks:\n  ${k}: "${v}"\n`);
  }
  fs.writeFileSync(cfg, yaml);
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'base');
  const baseSha = git(dir, 'rev-parse', 'HEAD');
  for (const [rel, content] of Object.entries(head)) {
    if (content === null) fs.rmSync(path.join(dir, rel));
    else {
      fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
      fs.writeFileSync(path.join(dir, rel), content);
    }
  }
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '--allow-empty', '-m', 'task work');
  assert.equal(cli(dir, ['task', 'state', 'DEMO-001', '--json', JSON.stringify({ step: 'implementing', base_commit: baseSha })]).code, 0);
  return { dir, base: baseSha, counter };
}

const runs = (counter) => (fs.existsSync(counter) ? fs.readFileSync(counter, 'utf8').trim().split('\n').length : 0);

function assertNoBaseWorktree(dir) {
  const list = git(dir, 'worktree', 'list', '--porcelain');
  assert.ok(!list.includes('.sir/runs/'), `no worktree under .sir/runs/:\n${list}`);
  const wt = path.join(dir, '.sir/runs/baseline-wt');
  assert.ok(!fs.existsSync(wt) || fs.readdirSync(wt).length === 0, 'base worktree directory removed');
}

test('baseline: with checks.setup, pre_existing true when the check also fails at base_commit, false when it passes there', () => {
  const failing = repo({ checks: { setup: 'true' } });
  let r = cli(failing.dir, ['checks', 'run', 'test', '--task', 'DEMO-001']);
  assert.equal(r.code, 1, r.stdout);
  let [t] = r.json.results;
  assert.equal(t.result, 'fail');
  assert.equal(t.pre_existing, true);
  assert.equal(t.base.result, 'fail');
  assert.equal(t.base.cached, false);
  assert.ok(fs.existsSync(t.base.log), 'base log kept after the worktree is gone');
  assert.match(fs.readFileSync(t.base.log, 'utf8'), /baseline-wt/);
  assertNoBaseWorktree(failing.dir);

  const passing = repo({ base: { status: '0\n' }, head: { status: '1\n' }, checks: { setup: 'true' } });
  r = cli(passing.dir, ['checks', 'run', 'test', '--task', 'DEMO-001']);
  [t] = r.json.results;
  assert.equal(t.result, 'fail');
  assert.equal(t.pre_existing, false);
  assert.equal(t.base.result, 'pass');
  assertNoBaseWorktree(passing.dir);
});

test('baseline: with no checks.setup, a failure at base_commit gives pre_existing null and a note to set checks.setup, never true', () => {
  const failing = repo();
  let [t] = cli(failing.dir, ['checks', 'run', 'test', '--task', 'DEMO-001']).json.results;
  assert.equal(t.result, 'fail');
  assert.equal(t.base.result, 'fail', 'the base was still run');
  assert.equal(t.pre_existing, null, 'a bare base checkout may only lack dependencies');
  assert.match(t.note, /checks\.setup/);
  assertNoBaseWorktree(failing.dir);

  const passing = repo({ base: { status: '0\n' }, head: { status: '1\n' } });
  [t] = cli(passing.dir, ['checks', 'run', 'test', '--task', 'DEMO-001']).json.results;
  assert.equal(t.result, 'fail');
  assert.equal(t.pre_existing, false, 'a pass at the base is still a regression');
  assert.equal(t.base.result, 'pass');
  assert.ok(!('note' in t), 'no setup note when the base passed');
});

test('baseline: the base worktree is removed when the check errors, times out or cannot be created', () => {
  const slow = repo({ base: { slow: 'x\n' }, head: { slow: null } });
  let r = cli(slow.dir, ['checks', 'run', 'test', '--task', 'DEMO-001', '--timeout', '1']);
  let [t] = r.json.results;
  assert.equal(t.result, 'fail', 'the task-side run is fast and fails');
  assert.equal(t.base.result, 'error');
  assert.match(t.base.error, /timed out/);
  assert.equal(t.pre_existing, null);
  assertNoBaseWorktree(slow.dir);

  const bad = repo();
  assert.equal(cli(bad.dir, ['task', 'state', 'DEMO-001', '--json', JSON.stringify({ base_commit: 'f'.repeat(40) })]).code, 0);
  r = cli(bad.dir, ['checks', 'run', 'test', '--task', 'DEMO-001']);
  [t] = r.json.results;
  assert.equal(t.pre_existing, null, 'an unknown base commit cannot be checked');
  assert.equal(t.base.result, 'error');
  assertNoBaseWorktree(bad.dir);
});

test('baseline: a second failing run reuses the cached base result and creates no worktree', () => {
  const { dir, counter } = repo();
  const first = cli(dir, ['checks', 'run', 'test', '--task', 'DEMO-001']).json.results[0];
  assert.equal(first.base.cached, false);
  assert.equal(runs(counter), 2, 'task run + base run');
  const cacheDir = path.join(dir, '.sir/runs/baseline');
  const files = fs.readdirSync(cacheDir);
  assert.equal(files.length, 1);
  assert.match(files[0], /^[0-9a-f]{12}-test-[0-9a-f]{8}\.json$/);
  const entry = JSON.parse(fs.readFileSync(path.join(cacheDir, files[0]), 'utf8'));
  assert.equal(entry.name, 'test');
  assert.equal(entry.result, 'fail');
  for (const k of ['base_commit', 'command', 'setup', 'log', 'ts']) assert.ok(k in entry, `cache has ${k}`);

  fs.rmSync(path.join(dir, '.sir/runs/baseline-wt'), { recursive: true, force: true });
  const second = cli(dir, ['checks', 'run', 'test', '--task', 'DEMO-001']).json.results[0];
  assert.equal(second.pre_existing, null, 'a cached base failure with no checks.setup is still not pre-existing');
  assert.match(second.note, /checks\.setup/);
  assert.equal(second.base.cached, true);
  assert.equal(runs(counter), 3, 'only the task-side run ran');
  assert.ok(!fs.existsSync(path.join(dir, '.sir/runs/baseline-wt')), 'no worktree directory was created');
  assertNoBaseWorktree(dir);
});

test('baseline: checks.setup runs in the base worktree first; a failing setup gives pre_existing null', () => {
  const withSetup = repo({ checks: { setup: 'touch .setup-ran' } });
  let [t] = cli(withSetup.dir, ['checks', 'run', 'test', '--task', 'DEMO-001']).json.results;
  assert.equal(t.pre_existing, true);
  assert.equal(t.base.setup.result, 'pass');
  assert.match(fs.readFileSync(t.base.setup.log, 'utf8'), /baseline-wt/, 'setup ran in the base worktree');
  assert.match(fs.readFileSync(t.base.log, 'utf8'), /setup-seen/, 'setup ran before the check');
  assertNoBaseWorktree(withSetup.dir);

  const badSetup = repo({ checks: { setup: 'echo broken; exit 3' } });
  [t] = cli(badSetup.dir, ['checks', 'run', 'test', '--task', 'DEMO-001']).json.results;
  assert.equal(t.pre_existing, null);
  assert.equal(t.base.setup.result, 'fail');
  assert.ok(fs.existsSync(t.base.setup.log), 'setup log path recorded');
  assert.match(fs.readFileSync(t.base.setup.log, 'utf8'), /broken/);
  assertNoBaseWorktree(badSetup.dir);

  const noSetup = repo();
  [t] = cli(noSetup.dir, ['checks', 'run', 'test', '--task', 'DEMO-001']).json.results;
  assert.equal(t.pre_existing, null);
  assert.match(t.note, /checks\.setup/);
  assert.ok(!('setup' in t.base));
  assert.doesNotMatch(fs.readFileSync(t.base.log, 'utf8'), /setup-seen/);
});

test('checks run all: checks.setup is never run as a check', () => {
  const { dir } = repo({ base: { status: '0\n' }, head: { status: '0\n' }, checks: { setup: 'touch setup-was-run' } });
  const r = cli(dir, ['checks', 'run', 'all', '--task', 'DEMO-001']);
  assert.ok(!r.json.results.some((x) => x.name === 'setup'), JSON.stringify(r.json.results.map((x) => x.name)));
  assert.ok(!fs.existsSync(path.join(dir, 'setup-was-run')));
});

test('baseline: skipped for a passing check, a run without --task, and a task with no base_commit', () => {
  const pass = repo({ base: { status: '0\n' }, head: { status: '0\n' } });
  let [t] = cli(pass.dir, ['checks', 'run', 'test', '--task', 'DEMO-001']).json.results;
  assert.equal(t.result, 'pass');
  assert.ok(!('pre_existing' in t) && !('base' in t));
  assert.equal(runs(pass.counter), 1);

  const fail = repo();
  [t] = cli(fail.dir, ['checks', 'run', 'test']).json.results;
  assert.equal(t.result, 'fail');
  assert.ok(!('pre_existing' in t) && !('base' in t), 'no --task');
  assert.equal(cli(fail.dir, ['task', 'state', 'DEMO-002', '--json', JSON.stringify({ step: 'implementing' })]).code, 0);
  [t] = cli(fail.dir, ['checks', 'run', 'test', '--task', 'DEMO-002']).json.results;
  assert.equal(t.result, 'fail');
  assert.ok(!('pre_existing' in t) && !('base' in t), 'no base_commit');
  assert.equal(runs(fail.counter), 2, 'no base run happened');
  assert.ok(!fs.existsSync(path.join(fail.dir, '.sir/runs/baseline')));
});

test('task state: keeps the pre_existing flag for each check that has one', () => {
  const { dir } = repo({ checks: { lint: 'echo lint-ok', setup: 'true' } });
  cli(dir, ['checks', 'run', 'test', 'lint', '--task', 'DEMO-001']);
  const state = cli(dir, ['task', 'state', 'DEMO-001']).json;
  const byName = Object.fromEntries(state.checks.map((c) => [c.name, c]));
  assert.equal(byName.test.pre_existing, true);
  assert.ok(!('pre_existing' in byName.lint), 'a passing check has no flag');
  assert.equal(byName.test.base.result, 'fail', 'run state keeps the base record');
  assert.ok(path.isAbsolute(byName.test.log) && path.isAbsolute(byName.test.base.log), 'run state keeps absolute log paths');
});

test('receipt: keeps pre_existing, note and base on check entries, with repo-relative log paths', () => {
  const { dir } = repo({ checks: { lint: 'echo lint-ok', setup: 'true' } });
  cli(dir, ['checks', 'run', 'test', 'lint', '--task', 'DEMO-001']);
  const w = cli(dir, ['receipt', 'write', 'DEMO-001', '--json', '{}']);
  assert.equal(w.code, 0, w.stdout);
  const receipt = JSON.parse(fs.readFileSync(path.join(dir, '.sir/runs/receipts/DEMO-001.json'), 'utf8'));
  const byName = Object.fromEntries(receipt.checks.map((c) => [c.name, c]));
  assert.equal(byName.test.pre_existing, true);
  assert.equal(byName.test.base.result, 'fail');
  assert.equal(typeof byName.test.base.cached, 'boolean');
  assert.equal(byName.test.base.setup.result, 'pass');
  for (const p of [byName.test.log, byName.test.base.log, byName.test.base.setup.log]) {
    assert.ok(!path.isAbsolute(p) && p.startsWith('.sir/runs/'), `repo-relative log path: ${p}`);
  }
  assert.ok(!('pre_existing' in byName.lint) && !('base' in byName.lint), 'a passing check has neither field');

  const noSetup = repo();
  cli(noSetup.dir, ['checks', 'run', 'test', '--task', 'DEMO-001']);
  assert.equal(cli(noSetup.dir, ['receipt', 'write', 'DEMO-001', '--json', '{}']).code, 0);
  const [t] = JSON.parse(fs.readFileSync(path.join(noSetup.dir, '.sir/runs/receipts/DEMO-001.json'), 'utf8')).checks;
  assert.equal(t.pre_existing, null);
  assert.match(t.note, /checks\.setup/);
});

test('checks.record: one exported builder for the persisted check record, used by run state and the receipt', () => {
  const checks = require('../lib/checks');
  assert.equal(typeof checks.record, 'function');
  const r = { name: 'test', command: 'x', result: 'fail', exit_code: 1, duration_ms: 3, summary: ['s'], total_lines: 1, log: '/r/.sir/runs/logs/t.log',
    pre_existing: false, base: { result: 'pass', cached: false, log: '/r/.sir/runs/logs/b.log', setup: { result: 'pass', log: '/r/.sir/runs/logs/s.log' } } };
  assert.deepEqual(checks.record(r), { name: 'test', command: 'x', result: 'fail', log: r.log, pre_existing: false, base: r.base });
  assert.deepEqual(checks.record(r, { root: '/r' }).base, { result: 'pass', cached: false, log: '.sir/runs/logs/b.log', setup: { result: 'pass', log: '.sir/runs/logs/s.log' } });
  assert.deepEqual(checks.record({ name: 'lint', result: 'pass' }), { name: 'lint', result: 'pass' });
  const receiptSrc = fs.readFileSync(path.join(ROOT, 'lib/receipt.js'), 'utf8');
  const cmdSrc = fs.readFileSync(path.join(ROOT, 'bin/commands/checks.js'), 'utf8');
  assert.match(receiptSrc, /checks\.record\(/);
  assert.match(cmdSrc, /checks\.record\(/);
  assert.doesNotMatch(receiptSrc, /c\.result|c\.command|c\.log/, 'lib/receipt.js does not list check fields');
});

test('/sir:do: a pre_existing failure is recorded and asked about once, never repaired', () => {
  const skill = fs.readFileSync(path.join(ROOT, 'skills/do/SKILL.md'), 'utf8');
  const step = (n) => skill.split(`## Step ${n} `)[1].split('\n## ')[0];
  assert.match(step(5), /`pre_existing: true`[^\n]*record it[^\n]*ask the user once[^\n]*never start a repair attempt/);
  assert.match(step(7), /`pre_existing: true`[^\n]*never (counts as|starts) a repair attempt/);
});

// A `git` on PATH that logs each call, then runs the real git.
function gitShim() {
  const dir = tmpdir('sir-git-shim-');
  const log = path.join(dir, 'calls.log');
  const real = execFileSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).trim();
  fs.writeFileSync(path.join(dir, 'git'), `#!/bin/sh\necho "$*" >> '${log}'\nexec '${real}' "$@"\n`, { mode: 0o755 });
  const calls = () => (fs.existsSync(log) ? fs.readFileSync(log, 'utf8').trim().split('\n').filter(Boolean) : []);
  return { env: { PATH: `${dir}${path.delimiter}${process.env.PATH}` }, calls };
}

const cwdLine = (log) => /^# cwd: (.*)$/m.exec(fs.readFileSync(log, 'utf8'))[1];

test('baseline [F-correctness-3]: pre_existing is true only when every failure line of this run also fails at the base', () => {
  const added = repo({ base: { failures: 'not ok 1 - A\n' }, head: { failures: 'not ok 1 - A\nnot ok 2 - B\n' }, checks: { setup: 'true' } });
  let [t] = cli(added.dir, ['checks', 'run', 'test', '--task', 'DEMO-001']).json.results;
  assert.equal(t.base.result, 'fail');
  assert.equal(t.pre_existing, false, 'the task added failure B');
  assert.match(t.note, /not ok - B/, 'the note names the new failure line');

  const renumbered = repo({ base: { failures: 'not ok 7 - A\nnot ok 8 - B\n# fail 2\n' }, head: { failures: 'not ok 1 - A\n# fail 1\nok 2 - C\n' }, checks: { setup: 'true' } });
  [t] = cli(renumbered.dir, ['checks', 'run', 'test', '--task', 'DEMO-001']).json.results;
  assert.equal(t.pre_existing, true, 'digits are ignored, and fewer failures than the base is still pre-existing');
  assert.ok(!('note' in t));

  const paths = repo({ base: { 'print-path': 'x\n' }, checks: { setup: 'true' } });
  [t] = cli(paths.dir, ['checks', 'run', 'test', '--task', 'DEMO-001']).json.results;
  assert.equal(t.pre_existing, true, 'a failure line naming its own checkout matches the same line in the base worktree');

  const skill = fs.readFileSync(path.join(ROOT, 'skills/do/SKILL.md'), 'utf8');
  const step5 = skill.split('## Step 5 ')[1].split('\n## ')[0];
  assert.doesNotMatch(step5, /did not cause|not caused by/, 'Step 5 does not claim the task left a pre-existing failure alone');
});

test('baseline [F-correctness-4, F-testing-3]: a check run from a subdirectory re-runs there, and the cache key includes the subdirectory', () => {
  const pkg = { 'pkgA/check.sh': CHECK, 'pkgA/status': '1\n', 'pkgB/check.sh': CHECK, 'pkgB/status': '0\n' };
  const { dir, counter } = repo({ base: pkg, head: { 'pkgB/status': '1\n' }, checks: { setup: 'true' } });
  let [t] = cli(dir, ['checks', 'run', 'test', '--task', 'DEMO-001', '--cwd', path.join(dir, 'pkgA')]).json.results;
  assert.equal(t.pre_existing, true);
  assert.equal(t.base.cached, false);
  assert.match(cwdLine(t.base.log), /baseline-wt\/[^/]+\/pkgA$/, 'the base run is in the same subdirectory');

  [t] = cli(dir, ['checks', 'run', 'test', '--task', 'DEMO-001', '--cwd', path.join(dir, 'pkgB')]).json.results;
  assert.equal(t.base.cached, false, 'the cached pkgA result is not reused for pkgB');
  assert.equal(t.base.result, 'pass');
  assert.equal(t.pre_existing, false);
  assert.match(cwdLine(t.base.log), /\/pkgB$/);
  assert.equal(runs(counter), 4);
  assertNoBaseWorktree(dir);
});

test('baseline [F-correctness-10]: a subdirectory missing at the base commit gives pre_existing null, never a root-level run', () => {
  const { dir, counter } = repo({ head: { 'pkg/new/check.sh': CHECK, 'pkg/new/status': '1\n' }, checks: { setup: 'touch setup-was-run' } });
  const [t] = cli(dir, ['checks', 'run', 'test', '--task', 'DEMO-001', '--cwd', path.join(dir, 'pkg/new')]).json.results;
  assert.equal(t.result, 'fail');
  assert.equal(t.pre_existing, null);
  assert.equal(t.base.result, 'error');
  assert.match(t.base.error, /pkg\/new.*did not exist at the base commit/);
  assert.equal(runs(counter), 1, 'only the task-side run ran; the root check.sh (which fails) did not');
  assert.ok(!('setup' in t.base), 'no setup ran either');
  assertNoBaseWorktree(dir);
});

test('baseline [F-correctness-7]: an exception in the baseline gives pre_existing null with the error; later checks run and run state is saved', () => {
  const { dir } = repo({ checks: { setup: 'true', lint: 'echo lint-ok' } });
  fs.mkdirSync(path.join(dir, '.sir/runs'), { recursive: true });
  fs.writeFileSync(path.join(dir, '.sir/runs/baseline-wt'), 'not a directory\n');
  const r = cli(dir, ['checks', 'run', 'test', 'lint', '--task', 'DEMO-001']);
  assert.equal(r.code, 1);
  assert.ok(r.json && r.json.results, `JSON results, not a crash: ${r.stdout}${r.stderr}`);
  const byName = Object.fromEntries(r.json.results.map((c) => [c.name, c]));
  assert.equal(byName.test.result, 'fail');
  assert.equal(byName.test.pre_existing, null);
  assert.equal(byName.test.base.result, 'error');
  assert.match(byName.test.base.error, /baseline-wt|ENOTDIR|EEXIST/);
  assert.equal(byName.lint.result, 'pass');
  const state = cli(dir, ['task', 'state', 'DEMO-001']).json;
  assert.deepEqual(state.checks.map((c) => c.name).sort(), ['lint', 'test']);
  assert.equal(state.checks.find((c) => c.name === 'test').pre_existing, null);
});

test('baseline [F-performance-1]: one checks run makes at most one base worktree and runs checks.setup once for every failing check', () => {
  const setupRuns = path.join(tmpdir('sir-setup-'), 'runs');
  const { dir } = repo({ checks: { setup: `echo s >> ${setupRuns}`, lint: 'sh check.sh', typecheck: 'sh check.sh' } });
  const shim = gitShim();
  const failing = cli(dir, ['checks', 'run', 'test', 'lint', 'typecheck', '--task', 'DEMO-001'], undefined, shim.env).json.results;
  assert.equal(failing.length, 3);
  for (const t of failing) assert.equal(t.pre_existing, true, t.name);
  assert.equal(shim.calls().filter((c) => c.startsWith('worktree add')).length, 1, shim.calls().join('\n'));
  assert.equal(runs(setupRuns), 1, 'setup ran once');
  assert.equal(new Set(failing.map((t) => cwdLine(t.base.log))).size, 1, 'every base check ran in the same worktree');
  assert.ok(failing.every((t) => t.base.setup && t.base.setup.result === 'pass'), 'each base record names the shared setup');
  assert.ok(!shim.calls().some((c) => c.includes('show-prefix')), 'the subdirectory is found without git');
  assertNoBaseWorktree(dir);
});

test('baseline [F-performance-2]: a setup failure or a timeout at the base is cached like pass and fail', () => {
  const setupRuns = path.join(tmpdir('sir-setup-'), 'runs');
  const badSetup = repo({ checks: { setup: `echo s >> ${setupRuns}; exit 3` } });
  let [t] = cli(badSetup.dir, ['checks', 'run', 'test', '--task', 'DEMO-001']).json.results;
  assert.equal(t.pre_existing, null);
  assert.equal(t.base.setup.result, 'fail');
  assert.equal(t.base.cached, false);
  assert.equal(fs.readdirSync(path.join(badSetup.dir, '.sir/runs/baseline')).length, 1, 'the setup failure is cached');
  [t] = cli(badSetup.dir, ['checks', 'run', 'test', '--task', 'DEMO-001']).json.results;
  assert.equal(t.pre_existing, null);
  assert.equal(t.base.cached, true);
  assert.equal(t.base.result, 'error');
  assert.match(t.base.error, /checks\.setup failed/);
  assert.equal(t.base.setup.result, 'fail');
  assert.equal(runs(setupRuns), 1, 'setup did not run again');
  assert.equal(runs(badSetup.counter), 2, 'task run twice, base never');

  const slow = repo({ base: { slow: 'x\n' }, head: { slow: null } });
  [t] = cli(slow.dir, ['checks', 'run', 'test', '--task', 'DEMO-001', '--timeout', '1']).json.results;
  assert.match(t.base.error, /timed out/);
  assert.equal(t.base.cached, false);
  [t] = cli(slow.dir, ['checks', 'run', 'test', '--task', 'DEMO-001', '--timeout', '1']).json.results;
  assert.equal(t.base.cached, true);
  assert.equal(t.base.result, 'error');
  assert.match(t.base.error, /timed out/);
  assert.equal(t.pre_existing, null);
  assertNoBaseWorktree(slow.dir);
});

test('baseline [F-performance-6]: a cache hit starts no git process', () => {
  const { dir } = repo({ checks: { setup: 'true', lint: 'sh check.sh' } });
  assert.equal(cli(dir, ['checks', 'run', 'test', 'lint', '--task', 'DEMO-001']).json.results[0].base.cached, false);
  const shim = gitShim();
  const r = cli(dir, ['checks', 'run', 'test', 'lint', '--task', 'DEMO-001'], undefined, shim.env);
  assert.ok(r.json.results.every((t) => t.base.cached === true && t.pre_existing === true), JSON.stringify(r.json.results));
  assert.deepEqual(shim.calls(), [], 'no git process on a cache hit');
});

test('baseline [F-testing-3]: a changed command or setup misses the cache', () => {
  const { dir } = repo({ checks: { setup: 'true' } });
  const cfg = path.join(dir, '.sir/config.yaml');
  assert.equal(cli(dir, ['checks', 'run', 'test', '--task', 'DEMO-001']).json.results[0].base.cached, false);
  assert.equal(cli(dir, ['checks', 'run', 'test', '--task', 'DEMO-001']).json.results[0].base.cached, true);
  fs.writeFileSync(cfg, fs.readFileSync(cfg, 'utf8').replace(/sh check\.sh"/, 'sh ./check.sh"'));
  assert.equal(cli(dir, ['checks', 'run', 'test', '--task', 'DEMO-001']).json.results[0].base.cached, false, 'changed command');
  fs.writeFileSync(cfg, fs.readFileSync(cfg, 'utf8').replace(/setup: "true"/, 'setup: "true; true"'));
  assert.equal(cli(dir, ['checks', 'run', 'test', '--task', 'DEMO-001']).json.results[0].base.cached, false, 'changed setup');
});

test('baseline [F-testing-3]: a {task} setup with no valid task id is not run, and the verdict says why', () => {
  const { dir, base } = repo({ checks: { setup: 'touch .setup-ran-{task}' } });
  assert.equal(cli(dir, ['task', 'state', 'bad-id', '--json', JSON.stringify({ base_commit: base })]).code, 0);
  const [t] = cli(dir, ['checks', 'run', 'test', '--task', 'bad-id']).json.results;
  assert.equal(t.result, 'fail');
  assert.equal(t.base.result, 'fail');
  assert.equal(t.pre_existing, null);
  assert.ok(!('setup' in t.base), 'setup did not run');
  assert.match(t.note, /\{task\}/, 'the note says checks.setup needs a task id');
});

test('checks.runWithBaseline [F-design-3]: lib/checks owns when to baseline, setup {task}, the subdirectory and the setup exclusion', () => {
  const checks = require('../lib/checks');
  assert.equal(typeof checks.runWithBaseline, 'function');
  const sub = { 'sub/check.sh': CHECK, 'sub/status': '1\n' };
  const { dir, base } = repo({ base: sub, checks: { setup: 'true' } });
  const runsDir = path.join(dir, '.sir/runs');
  const results = checks.runWithBaseline({ root: dir, cwd: path.join(dir, 'sub'), runsDir, task: 'DEMO-001', baseCommit: base, timeoutSec: 60,
    configured: { test: 'sh check.sh', setup: 'touch .setup-{task}', lint: null }, names: ['all'] });
  assert.deepEqual(results.map((r) => r.name), ['test', 'lint'], '`all` leaves setup out');
  const [t, lint] = results;
  assert.equal(t.pre_existing, true);
  assert.match(cwdLine(t.base.log), /\/sub$/);
  assert.match(fs.readFileSync(t.base.setup.log, 'utf8'), /touch \.setup-DEMO-001/, '{task} substituted in setup');
  assert.equal(lint.result, 'skipped');
  const asCheck = checks.runWithBaseline({ root: dir, cwd: dir, runsDir, task: 'DEMO-001', baseCommit: base, configured: { setup: 'false' }, names: ['setup'] });
  assert.equal(asCheck[0].result, 'fail');
  assert.ok(!('base' in asCheck[0]), 'setup run by name is never re-run at the base');
  assertNoBaseWorktree(dir);

  const cmdSrc = fs.readFileSync(path.join(ROOT, 'bin/commands/checks.js'), 'utf8');
  assert.match(cmdSrc, /checks\.runWithBaseline\(/);
  assert.doesNotMatch(cmdSrc, /checks\.baseline\(|show-prefix|'setup'|\{task\}'|withTask/, 'the CLI handler holds no baseline policy');
});

test('checks.setup [F-maintainability-4, F-api-contract-7]: documented as reserved in the config schema, /sir:do Step 5 and the changelog', () => {
  const schema = JSON.parse(fs.readFileSync(path.join(ROOT, 'schemas/config.schema.json'), 'utf8'));
  const desc = schema.properties.checks.description;
  assert.match(desc, /`setup` is reserved/);
  assert.match(desc, /left out of `all`/);
  assert.match(desc, /base worktree/);
  const skill = fs.readFileSync(path.join(ROOT, 'skills/do/SKILL.md'), 'utf8');
  const step5 = skill.split('## Step 5 ')[1].split('\n## ')[0];
  assert.match(step5, /`checks\.setup`[^\n]*reserved[^\n]*`all`[^\n]*base worktree/);
  const unreleased = fs.readFileSync(path.join(ROOT, 'CHANGELOG.md'), 'utf8').split('## [Unreleased]')[1].split('\n## [')[0];
  assert.match(unreleased, /`checks\.setup`[^\n]*reserved/);
});
