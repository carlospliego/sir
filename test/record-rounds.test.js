'use strict';
// GAPS.md G1, plan v4 Phase 1: every verification round stays on record. In project A and project B a verifier
// FAIL or a refutation that the session repaired before recording vanished: only the final all-PASS round was
// written, so the records showed 0 catches where the transcripts showed 6. Now each verifier and refuter return
// the return validator accepts is logged (.sir/runs/verdicts.jsonl), and `sir verify record` folds any catch the
// new run does not already show into an earlier run of acs.json.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { initRepo, cli, git, hook, logReturns } = require('./helpers');
const schema = require('../lib/schema');

const contract = (title) => ({
  title, goal: `Export ${title} from src/math.js for callers.`, plan: '1. add it\n2. test it',
  acceptance_criteria: ['subtract(5, 3) returns 2', 'subtract(3, 5) returns -2'],
});
function setup() {
  const dir = initRepo({ 'package.json': JSON.stringify({ name: 'x', version: '1.0.0', scripts: { test: 'node --test' } }), 'src/math.js': 'module.exports = {};\n' });
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'sir init');
  assert.equal(cli(dir, ['task', 'add', '--json', JSON.stringify(contract('subtract'))]).code, 0);
  assert.equal(cli(dir, ['task', 'add', '--json', JSON.stringify(contract('multiply'))]).code, 0);
  return dir;
}
// A sir verifier or refuter ending with this JSON return.
function agentReturns(dir, type, ret, agentId = `a-${Math.random().toString(36).slice(2)}`) {
  return hook('agent-end.js', { cwd: dir, session_id: 's', hook_event_name: 'SubagentStop', agent_type: type, agent_id: agentId, last_assistant_message: '```json\n' + JSON.stringify(ret) + '\n```' });
}
const verifierFail = (task, ac) => ({ task_id: task, ac_index: ac, verdict: 'FAIL', evidence: 'subtract(5, 3) returns 8', file: 'src/math.js', line: 1, confidence: 'high', quote: 'a + b' });
const refuted = (task, ac) => ({ task_id: task, ac_index: ac, result: 'REFUTED', evidence: 'the test asserts nothing about negatives', file: 'test/m.test.js', line: 3, quote: 'assert.ok(true)' });
const allPass = { results: [
  { index: 1, verdict: 'PASS', method: 'verifier+refuter', refuter: 'confirmed', evidence: 'returns 2 (test/m.test.js:3)' },
  { index: 2, verdict: 'PASS', method: 'verifier+refuter', refuter: 'confirmed', evidence: 'returns -2 (test/m.test.js:4)' },
] };
// Records as a session would after its agents returned: the backing returns are logged first, unless a test
// checks what happens without them.
const record = (dir, id, body, { backed = true } = {}) => {
  if (backed) logReturns(dir, id, body.results);
  return cli(dir, ['verify', 'record', id, '--json', JSON.stringify(body)]);
};
const runs = (dir, id) => JSON.parse(fs.readFileSync(path.join(dir, `work/tasks/${id}.acs.json`), 'utf8')).runs;

test('rounds: a verifier and refuter return without task_id is malformed', () => {
  const { task_id: _t, ...noTask } = verifierFail('DEMO-001', 1);
  assert.ok(schema.checkDef('returns', 'ac-verifier', noTask).length > 0);
  assert.deepEqual(schema.checkDef('returns', 'ac-verifier', verifierFail('DEMO-001', 1)), []);
  const { task_id: _r, ...noTaskR } = refuted('DEMO-001', 1);
  assert.ok(schema.checkDef('returns', 'ac-refuter', noTaskR).length > 0);
});

test('rounds: FAIL, then a repair, then PASS keeps both rounds', () => {
  const dir = setup();
  agentReturns(dir, 'sir:ac-verifier', verifierFail('DEMO-001', 1));
  const r = record(dir, 'DEMO-001', allPass);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.equal(r.json.all_pass, true);
  const rs = runs(dir, 'DEMO-001');
  assert.equal(rs.length, 2, 'the caught round, then the passing one');
  assert.equal(rs[0].source, 'agent-returns');
  assert.deepEqual(rs[0].results.map((x) => [x.index, x.verdict]), [[1, 'FAIL']]);
  assert.match(rs[0].results[0].evidence, /returns 8/);
  assert.ok(rs[1].results.every((x) => x.verdict === 'PASS'));
  assert.deepEqual(schema.check('acs', JSON.parse(fs.readFileSync(path.join(dir, 'work/tasks/DEMO-001.acs.json'), 'utf8'))), []);
});

test('rounds: refuted, repaired, then PASS is accepted, and the refutation stays on record', () => {
  const dir = setup();
  agentReturns(dir, 'sir:ac-refuter', refuted('DEMO-001', 2));
  const r = record(dir, 'DEMO-001', allPass);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  const rs = runs(dir, 'DEMO-001');
  assert.equal(rs.length, 2);
  assert.deepEqual(rs[0].results.map((x) => [x.index, x.verdict, x.refuter]), [[2, 'FAIL', 'refuted']]);
});

test('rounds: a catch the new run already shows is not folded again', () => {
  const dir = setup();
  agentReturns(dir, 'sir:ac-verifier', verifierFail('DEMO-001', 1));
  agentReturns(dir, 'sir:ac-refuter', refuted('DEMO-001', 2));
  const r = record(dir, 'DEMO-001', { results: [
    { index: 1, verdict: 'FAIL', method: 'verifier+refuter', refuter: null, evidence: 'returns 8' },
    { index: 2, verdict: 'PASS', method: 'verifier+refuter', refuter: 'rejected', evidence: 'refuter misread: the test asserts -2 (test/m.test.js:4)' },
  ] });
  assert.equal(r.code, 3);
  assert.equal(runs(dir, 'DEMO-001').length, 1, 'both catches are in the run itself');
});

test('rounds: a folded return is folded once, and later records fold only newer returns', () => {
  const dir = setup();
  agentReturns(dir, 'sir:ac-verifier', verifierFail('DEMO-001', 1));
  record(dir, 'DEMO-001', allPass);
  record(dir, 'DEMO-001', allPass);
  assert.equal(runs(dir, 'DEMO-001').length, 3, 'caught, pass, pass: no second fold');
  agentReturns(dir, 'sir:ac-verifier', verifierFail('DEMO-001', 2));
  record(dir, 'DEMO-001', allPass);
  const rs = runs(dir, 'DEMO-001');
  assert.equal(rs.length, 5);
  assert.deepEqual(rs[3].results.map((x) => x.index), [2]);
});

test('rounds: a partial re-verify merges onto the last recorded run, never a folded one', () => {
  const dir = setup();
  record(dir, 'DEMO-001', { results: [allPass.results[0], { index: 2, verdict: 'FAIL', method: 'verifier+refuter', refuter: null, evidence: 'returns 2' }] });
  agentReturns(dir, 'sir:ac-refuter', refuted('DEMO-001', 1));
  const r = record(dir, 'DEMO-001', { partial: true, results: [allPass.results[1]] });
  assert.equal(r.code, 0, r.stdout + r.stderr);
  const rs = runs(dir, 'DEMO-001');
  assert.equal(rs[rs.length - 2].source, 'agent-returns');
  assert.deepEqual(rs[rs.length - 1].results.map((x) => [x.index, x.verdict]), [[1, 'PASS'], [2, 'PASS']], 'AC1 carried from the recorded run');
});

test('rounds: in a batch, each verdict is credited to the task its return names', () => {
  const dir = setup();
  agentReturns(dir, 'sir:ac-verifier', verifierFail('DEMO-002', 1));
  record(dir, 'DEMO-001', allPass);
  assert.equal(runs(dir, 'DEMO-001').length, 1, 'DEMO-001 had no catch');
  record(dir, 'DEMO-002', allPass);
  assert.equal(runs(dir, 'DEMO-002').length, 2, 'DEMO-002 keeps its own');
});

test('rounds: a return the validator sends back is not logged; other agents are not logged', () => {
  const dir = setup();
  agentReturns(dir, 'sir:ac-verifier', { ac_index: 1, verdict: 'FAIL' });
  agentReturns(dir, 'sir:surveyor', { task_id: 'DEMO-001', ac_index: 1, verdict: 'FAIL', evidence: 'x', confidence: 'high' });
  record(dir, 'DEMO-001', allPass);
  assert.equal(runs(dir, 'DEMO-001').length, 1);
});

test('rounds: metrics count a folded catch as a run that was not first-pass', () => {
  const dir = setup();
  agentReturns(dir, 'sir:ac-verifier', verifierFail('DEMO-001', 1));
  record(dir, 'DEMO-001', allPass);
  const m = cli(dir, ['metrics', '--days', '30']).json;
  // DEMO-001 is the only verified task; its first recorded round is the folded catch.
  assert.equal(m.metrics.first_pass_verification_rate, 0, JSON.stringify(m.metrics));
  assert.equal(m.metrics.repair_runs_per_task, 1);
});

// The guardrail "never verify without spawning the independent agents" was prose only. The catch suite's
// baseline found the orchestrator recording an AC verdict itself, with no verifier, in 9 of 10 runs
// (catch-stale-ac). A verdict from an agent method must now be backed by a logged return.
test('rounds: a verdict no logged verifier return backs is refused', () => {
  const dir = setup();
  const r = record(dir, 'DEMO-001', { results: [
    { index: 1, verdict: 'UNCLEAR', method: 'verifier+refuter', refuter: null, evidence: 'the AC contradicts the decision' },
    { index: 2, verdict: 'FAIL', method: 'verifier', refuter: null, evidence: 'x' },
  ] }, { backed: false });
  assert.notEqual(r.code, 0);
  assert.match(r.json.error, /AC1: no logged sir:ac-verifier return/);
});

test('rounds: a PASS on the full path also needs a logged refuter return', () => {
  const dir = setup();
  for (const ac of [1, 2]) agentReturns(dir, 'sir:ac-verifier', { task_id: 'DEMO-001', ac_index: ac, verdict: 'PASS', evidence: 'ok', confidence: 'high' });
  agentReturns(dir, 'sir:ac-refuter', { task_id: 'DEMO-001', ac_index: 1, result: 'CONFIRMED', evidence: 'ok' });
  const r = record(dir, 'DEMO-001', allPass, { backed: false });
  assert.notEqual(r.code, 0);
  assert.match(r.json.error, /AC2: no logged sir:ac-refuter return/);
  agentReturns(dir, 'sir:ac-refuter', { task_id: 'DEMO-001', ac_index: 2, result: 'CONFIRMED', evidence: 'ok' });
  assert.equal(record(dir, 'DEMO-001', allPass, { backed: false }).code, 0);
});

test('rounds: a malformed return recorded as UNCLEAR, and an enumerate gate, need no logged return', () => {
  const dir = setup();
  const r = record(dir, 'DEMO-001', { results: [
    { index: 1, verdict: 'UNCLEAR', method: 'verifier+refuter', refuter: null, malformed: true, evidence: 'the verifier return did not parse twice' },
    { index: 2, verdict: 'PASS', method: 'enumerate', refuter: null, evidence: 'exit 0' },
  ] }, { backed: false });
  assert.equal(r.code, 3, r.stdout + r.stderr);
});

test('rounds: a returned verdict backs one record; recording the same verdicts again needs fresh agents', () => {
  const dir = setup();
  assert.equal(record(dir, 'DEMO-001', allPass).code, 0);
  const again = record(dir, 'DEMO-001', allPass, { backed: false });
  assert.notEqual(again.code, 0, 'no new returns since the last record');
});
