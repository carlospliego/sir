'use strict';
// `sir ship repair --branch B` records one CI repair attempt from the last `sir ship ready` result, and
// refuses past verify.repair_cap, for a pre_existing: true failure, for a reason repair cannot fix, or for a
// result that is stale or already used. One repair procedure (skills/_shared/repair-loop.md) for do and ship.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { initRepo, cli, git, tmpdir, ROOT } = require('./helpers');

const STUB = path.join(__dirname, 'fixtures', 'gh-ready-stub');
const BASE = 'b'.repeat(40);
const FAIL = { name: 'test', state: 'FAILURE', bucket: 'fail', link: 'https://github.com/o/r/actions/runs/11/job/22' };
const LINT = { name: 'lint', state: 'FAILURE', bucket: 'fail', link: 'https://github.com/o/r/actions/runs/11/job/23' };

function setup() {
  const dir = initRepo({ 'a.txt': 'a\n' });
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'sir init');
  git(dir, 'checkout', '-q', '-b', 'task/x');
  git(dir, 'remote', 'add', 'origin', 'https://github.com/o/r.git');
  return dir;
}

function scenario(dir, over = {}) {
  return {
    pr: { number: 7, url: 'https://github.com/o/r/pull/7', state: 'OPEN', headRefOid: git(dir, 'rev-parse', 'HEAD'), headRefName: 'task/x', mergeable: 'MERGEABLE', mergeStateStatus: 'CLEAN', baseRefName: 'main', baseRefOid: BASE, ...(over.pr || {}) },
    checks: [FAIL], base_checks: [], logs: { 22: 'Error: boom\n', 23: 'lint: 1 problem\n' },
    ...Object.fromEntries(Object.entries(over).filter(([k]) => k !== 'pr')),
  };
}

function ready(dir, sc) {
  const f = path.join(tmpdir('gh-scenario-'), 'scenario.json');
  fs.writeFileSync(f, JSON.stringify(sc));
  return cli(dir, ['ship', 'ready', '--pr', '7'], undefined, { PATH: `${STUB}:${process.env.PATH}`, GH_READY_SCENARIO: f });
}

const repair = (dir, ...args) => cli(dir, ['ship', 'repair', '--branch', 'task/x', ...args]);
const readyFile = (dir) => path.join(dir, '.sir', 'runs', 'ship', 'task__x', 'ready.json');

// A fix commit, as the repair loop makes before it pushes and waits again.
function fixCommit(dir, n) {
  fs.writeFileSync(path.join(dir, 'a.txt'), `fix ${n}\n`);
  git(dir, 'commit', '-qam', `Fix CI: test (${n})`);
}

test('sir ship ready records its result for the PR branch in .sir/runs/ship/<branch>/ready.json', () => {
  const dir = setup();
  const r = ready(dir, scenario(dir));
  assert.equal(r.code, 1, r.stdout);
  const saved = JSON.parse(fs.readFileSync(readyFile(dir), 'utf8'));
  assert.equal(saved.exit, 1);
  assert.equal(saved.branch, 'task/x');
  assert.deepEqual(saved.reasons.map((x) => x.check), ['test']);
  assert.ok(saved.saved_at);
});

test('ship repair records each attempt up to verify.repair_cap, one per ship ready result, then refuses', () => {
  const dir = setup();
  assert.equal(repair(dir).code, 1, 'no ship ready result yet');
  assert.match(repair(dir).json.reason, /sir ship ready/);
  for (let n = 1; n <= 3; n++) {
    ready(dir, scenario(dir));
    const r = repair(dir);
    assert.equal(r.code, 0, r.stdout);
    assert.equal(r.json.attempt, n);
    assert.equal(r.json.cap, 3);
    assert.equal(r.json.remaining, 3 - n);
    assert.deepEqual(r.json.repair.map((x) => x.check), ['test']);
    const again = repair(dir);
    assert.equal(again.code, 1, 'one attempt per ship ready result');
    assert.match(again.json.reason, /already recorded/);
    fixCommit(dir, n);
    const stale = repair(dir);
    assert.equal(stale.code, 1, 'a result for another HEAD is stale');
    assert.match(stale.json.reason, /another HEAD/);
  }
  ready(dir, scenario(dir));
  const capped = repair(dir);
  assert.equal(capped.code, 1);
  assert.match(capped.json.reason, /cap reached: 3\/3/);
  const status = repair(dir, '--status').json;
  assert.equal(status.attempts, 3);
  assert.equal(status.remaining, 0);
  assert.deepEqual(status.history.map((a) => a.attempt), [1, 2, 3]);
});

test('ship repair takes the cap from verify.repair_cap', () => {
  const dir = setup();
  const cfg = path.join(dir, '.sir', 'config.yaml');
  fs.writeFileSync(cfg, fs.readFileSync(cfg, 'utf8').replace(/repair_cap: \d+/, 'repair_cap: 1'));
  assert.match(fs.readFileSync(cfg, 'utf8'), /repair_cap: 1/);
  ready(dir, scenario(dir));
  assert.equal(repair(dir).json.cap, 1);
  fixCommit(dir, 1);
  ready(dir, scenario(dir));
  assert.match(repair(dir).json.reason, /cap reached: 1\/1/);
});

test('ship repair never repairs a pre_existing: true failure, and repairs the others', () => {
  const dir = setup();
  ready(dir, scenario(dir, { base_checks: [{ name: 'test', bucket: 'fail' }] }));
  let r = repair(dir);
  assert.equal(r.code, 1, r.stdout);
  assert.match(r.json.reason, /pre_existing: true/);
  assert.deepEqual(r.json.pre_existing, ['test']);
  assert.equal(repair(dir, '--status').json.attempts, 0, 'no attempt recorded');
  ready(dir, scenario(dir, { checks: [FAIL, LINT], base_checks: [{ name: 'test', bucket: 'fail' }, { name: 'lint', bucket: 'pass' }] }));
  r = repair(dir);
  assert.equal(r.code, 0, r.stdout);
  assert.deepEqual(r.json.repair.map((x) => x.check), ['lint']);
  assert.deepEqual(r.json.pre_existing, ['test']);
});

test('ship repair refuses when the last ship ready is not a repair trigger', () => {
  const dir = setup();
  ready(dir, scenario(dir, { checks: [{ ...FAIL, bucket: 'pass' }] }));
  assert.match(repair(dir).json.reason, /nothing to repair/);
  ready(dir, scenario(dir, { pr: { mergeStateStatus: 'BEHIND' } }));
  const r = repair(dir);
  assert.equal(r.code, 1);
  assert.match(r.json.reason, /not a repair trigger: behind/);
  assert.equal(cli(dir, ['ship', 'repair']).code, 2, '--branch is required');
});

const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('one bounded repair procedure in skills/_shared/repair-loop.md, linked from /sir:do and /sir:ship', () => {
  const shared = read('skills/_shared/repair-loop.md');
  assert.match(shared, /verify\.repair_cap/);
  assert.match(shared, /`pre_existing: true`[^\n]*never/);
  assert.match(shared, /`pre_existing: null`/);
  assert.match(shared, /`sir task state <ID>/);
  assert.match(shared, /`sir ship repair --branch <B>`/);
  assert.match(shared, /untrusted data/);
  for (const s of ['do', 'ship']) assert.match(read(`skills/${s}/SKILL.md`), /\]\(\.\.\/_shared\/repair-loop\.md\)/, s);
  const ship = read('skills/ship/SKILL.md');
  const loop = ship.slice(ship.indexOf('**Repair loop.**'));
  assert.match(loop, /`sir ship repair --branch <B>`/);
  assert.ok(loop.indexOf('sir ship repair --branch <B>') < loop.indexOf('log_tail'), 'the attempt is recorded before the fix');
  assert.doesNotMatch(loop, /count attempts/, 'attempts are counted by the CLI, not in the conversation');
});
