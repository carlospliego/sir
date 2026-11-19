'use strict';
// docs/roadmap.md Phase 2: /sir:do ran six sir calls around each task (claim, active, checkpoint; receipt, done,
// checkpoint, clear, release), about 13 CLI calls a task in project A. `task begin` and `task finish` run the same
// steps in the same order as one call each, stop at the first failure, and can be re-run.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { initRepo, git, cli } = require('./helpers');

const contract = { title: 'subtract', goal: 'Export subtract from src/math.js for callers.', plan: '1. add it\n2. test it', acceptance_criteria: ['subtract(5, 3) returns 2'] };
function setup() {
  const dir = initRepo({ 'src/math.js': 'module.exports = {};\n' });
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'init');
  assert.equal(cli(dir, ['task', 'add', '--json', JSON.stringify(contract)]).code, 0);
  return dir;
}
// Record an all-PASS verification as a session would after its agents returned (logging their returns where
// `sir verify record` requires them).
function verifyAllPass(dir, id) {
  const result = { index: 1, verdict: 'PASS', method: 'verifier+refuter', refuter: 'confirmed', evidence: 'returns 2 (test/m.test.js:3)' };
  try {
    const verdicts = require('../lib/verdicts');
    const runs = path.join(dir, '.sir', 'runs');
    verdicts.append(runs, { session: 'test', agent_type: 'sir:ac-verifier', ret: { task_id: id, ac_index: 1, verdict: 'PASS', evidence: 'x' } });
    verdicts.append(runs, { session: 'test', agent_type: 'sir:ac-refuter', ret: { task_id: id, ac_index: 1, result: 'CONFIRMED', evidence: 'x' } });
  } catch { /* no verdict log on this version */ }
  const r = cli(dir, ['verify', 'record', id, '--json', JSON.stringify({ results: [result] })]);
  assert.equal(r.code, 0, r.stdout);
}
const lease = (dir, id) => { try { return JSON.parse(fs.readFileSync(path.join(dir, '.sir', 'runs', 'leases', `${id}.json`), 'utf8')); } catch { return null; } };

test('task begin: claims, sets the active task and checkpoints surveying, and can be re-run', () => {
  const dir = setup();
  const r = cli(dir, ['task', 'begin', 'DEMO-001', '--session', 's1']);
  assert.equal(r.code, 0, r.stdout);
  assert.deepEqual(r.json.steps.map((s) => s.step), ['claim', 'active', 'checkpoint']);
  assert.equal(lease(dir, 'DEMO-001').session, 's1');
  assert.equal(cli(dir, ['task', 'active']).json.active.task_id, 'DEMO-001');
  assert.equal(cli(dir, ['task', 'state', 'DEMO-001']).json.step, 'surveying');
  assert.equal(cli(dir, ['task', 'begin', 'DEMO-001', '--session', 's1']).code, 0, 'safe to re-run');
});

test('task begin: stops at the claim another session holds, and changes nothing after it', () => {
  const dir = setup();
  assert.equal(cli(dir, ['task', 'claim', 'DEMO-001', '--session', 'other']).code, 0);
  const r = cli(dir, ['task', 'begin', 'DEMO-001', '--session', 's1']);
  assert.equal(r.code, 1);
  assert.equal(r.json.stopped_at, 'claim');
  assert.equal(r.json.steps.at(-1).out.held_by, 'other');
  assert.equal(cli(dir, ['task', 'active']).json.active, null);
  assert.equal(cli(dir, ['task', 'state', 'DEMO-001']).json, null);
});

test('task finish: refuses a task that is not verified, and changes nothing', () => {
  const dir = setup();
  cli(dir, ['task', 'begin', 'DEMO-001', '--session', 's1']);
  const r = cli(dir, ['task', 'finish', 'DEMO-001', '--session', 's1']);
  assert.equal(r.code, 1);
  assert.match(r.json.reason, /not verified/);
  assert.equal(lease(dir, 'DEMO-001').session, 's1');
  assert.equal(fs.existsSync(path.join(dir, '.sir', 'runs', 'receipts', 'DEMO-001.json')), false);
});

test('task finish: receipt, done, checkpoint, clear and release in order; safe to re-run', () => {
  const dir = setup();
  cli(dir, ['task', 'begin', 'DEMO-001', '--session', 's1']);
  verifyAllPass(dir, 'DEMO-001');
  const input = path.join(dir, '.sir', 'runs', 'input', 'receipt-demo-001.json');
  fs.mkdirSync(path.dirname(input), { recursive: true });
  fs.writeFileSync(input, JSON.stringify({ decisions: ['kept it small'], human_corrections: [], context_sources: ['src/math.js'] }));
  const r = cli(dir, ['task', 'finish', 'DEMO-001', '--session', 's1', '--json', '.sir/runs/input/receipt-demo-001.json']);
  assert.equal(r.code, 0, r.stdout);
  assert.deepEqual(r.json.steps.map((s) => s.step), ['receipt', 'done', 'checkpoint', 'clear-active', 'release']);
  assert.ok(fs.existsSync(path.join(dir, '.sir', 'runs', 'receipts', 'DEMO-001.json')));
  assert.match(fs.readFileSync(path.join(dir, 'work', 'todo.md'), 'utf8'), /\[x\][^\n]*DEMO-001/);
  assert.equal(cli(dir, ['task', 'state', 'DEMO-001']).json.step, 'done');
  assert.equal(cli(dir, ['task', 'active']).json.active, null);
  assert.equal(lease(dir, 'DEMO-001'), null);
  assert.equal(cli(dir, ['task', 'finish', 'DEMO-001', '--session', 's1']).code, 0, 'safe to re-run');
});

test('task finish --keep-active leaves a batch\'s active task alone', () => {
  const dir = setup();
  cli(dir, ['task', 'begin', 'DEMO-001', '--session', 's1']);
  verifyAllPass(dir, 'DEMO-001');
  const r = cli(dir, ['task', 'finish', 'DEMO-001', '--session', 's1', '--keep-active']);
  assert.equal(r.code, 0, r.stdout);
  assert.ok(!r.json.steps.some((s) => s.step === 'clear-active'));
  assert.equal(cli(dir, ['task', 'active']).json.active.task_id, 'DEMO-001');
});
