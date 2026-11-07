'use strict';
// Pre-existing failures: a check that fails during a task is re-run at the task's base commit.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { ROOT, initRepo, cli, git, tmpdir } = require('./helpers');

// check.sh exits with the code in ./status; prints a marker when setup ran; sleeps when ./slow exists;
// leaves an untracked file behind so worktree removal has to force.
const CHECK = [
  'if [ -f .setup-ran ]; then echo setup-seen; fi',
  'if [ -f slow ]; then sleep 5; fi',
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
    else fs.writeFileSync(path.join(dir, rel), content);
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
