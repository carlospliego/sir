'use strict';
// `sir verify record <ID> --from-log` builds the verdicts from the verifier and refuter returns the return
// validator already checked and logged (.sir/runs/verdicts.jsonl), so the session neither re-validates each
// return nor copies it into a results file. Project A's 5.7.0 round: the verification stage was about a quarter
// of the main session's cost, 147 calls over 7 tasks, most of them that copying. The session still adjudicates
// every refutation; a verdict no logged return backs is still refused.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { initRepo, cli, git, hook } = require('./helpers');

function setup() {
  const dir = initRepo({ 'package.json': JSON.stringify({ name: 'x', version: '1.0.0', scripts: { test: 'node --test' } }), 'src/math.js': 'module.exports = {};\n' });
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'sir init');
  const c = { title: 'subtract', goal: 'Export subtract from src/math.js for callers.', plan: '1. add it\n2. test it', acceptance_criteria: ['subtract(5, 3) returns 2', 'subtract(3, 5) returns -2'] };
  assert.equal(cli(dir, ['task', 'add', '--json', JSON.stringify(c)]).code, 0);
  return dir;
}
let n = 0;
const ends = (dir, type, ret) => hook('agent-end.js', { cwd: dir, session_id: 's', hook_event_name: 'SubagentStop', agent_type: type, agent_id: `a${++n}`, last_assistant_message: '```json\n' + JSON.stringify(ret) + '\n```' });
const verifier = (dir, ac, verdict, extra = {}) => ends(dir, 'sir:ac-verifier', { task_id: 'DEMO-001', ac_index: ac, verdict, evidence: `AC${ac} ${verdict} evidence`, file: 'src/math.js', line: ac, confidence: 'high', quote: `quote ${ac}`, ...extra });
const refuter = (dir, ac, result) => ends(dir, 'sir:ac-refuter', { task_id: 'DEMO-001', ac_index: ac, result, evidence: `AC${ac} ${result}`, file: 'test/m.test.js', line: 3, quote: 'assert.ok(true)' });
const fromLog = (dir, extra = [], body) => cli(dir, ['verify', 'record', 'DEMO-001', '--from-log', ...extra, ...(body ? ['--json', JSON.stringify(body)] : [])]);
const lastRun = (dir) => { const r = JSON.parse(fs.readFileSync(path.join(dir, 'work/tasks/DEMO-001.acs.json'), 'utf8')).runs; return r[r.length - 1]; };

test('from-log: a confirmed PASS for every AC records all PASS, with the verifier\'s evidence, file, line and quote', () => {
  const dir = setup();
  for (const ac of [1, 2]) { verifier(dir, ac, 'PASS'); refuter(dir, ac, 'CONFIRMED'); }
  const r = fromLog(dir);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.equal(r.json.all_pass, true);
  const res = lastRun(dir).results;
  assert.deepEqual(res[0], { index: 1, verdict: 'PASS', method: 'verifier+refuter', refuter: 'confirmed', evidence: 'AC1 PASS evidence', file: 'src/math.js', line: 1, quote: 'quote 1' });
  assert.match(fs.readFileSync(path.join(dir, 'work/tasks/DEMO-001.md'), 'utf8'), /All criteria verified/);
});

test('from-log: a verifier FAIL is recorded as FAIL; the newest return per AC wins and the earlier catch stays on record', () => {
  const dir = setup();
  verifier(dir, 1, 'FAIL'); verifier(dir, 2, 'PASS'); refuter(dir, 2, 'CONFIRMED');
  const r = fromLog(dir);
  assert.equal(r.code, 3);
  assert.deepEqual(r.json.failing, [1]);
  verifier(dir, 1, 'PASS'); refuter(dir, 1, 'CONFIRMED');
  const again = fromLog(dir, ['--partial']);
  assert.equal(again.code, 0, again.stdout + again.stderr);
  assert.equal(again.json.all_pass, true);
  assert.equal(lastRun(dir).results.find((x) => x.index === 1).verdict, 'PASS');
});

test('from-log: a refutation is never decided by the CLI; the session adjudicates it', () => {
  const dir = setup();
  verifier(dir, 1, 'PASS'); refuter(dir, 1, 'REFUTED');
  verifier(dir, 2, 'PASS'); refuter(dir, 2, 'CONFIRMED');
  const none = fromLog(dir);
  assert.notEqual(none.code, 0);
  assert.match(none.json.error, /AC1: the refuter refuted this PASS.*adjudicat/);
  const held = fromLog(dir, [], { adjudications: [{ index: 1, refuter: 'refuted', why: 'the test asserts nothing about negatives' }] });
  assert.equal(held.code, 3);
  assert.deepEqual(lastRun(dir).results[0].verdict, 'FAIL');
  assert.equal(lastRun(dir).results[0].refuter, 'refuted');
  verifier(dir, 1, 'PASS'); refuter(dir, 1, 'REFUTED');
  const rejected = fromLog(dir, ['--partial'], { adjudications: [{ index: 1, refuter: 'rejected', why: 'test/m.test.js:4 asserts -2' }] });
  assert.equal(rejected.code, 0, rejected.stdout + rejected.stderr);
  const r1 = lastRun(dir).results[0];
  assert.equal(r1.refuter, 'rejected');
  assert.match(r1.evidence, /rejected: test\/m\.test\.js:4 asserts -2/);
  const bad = fromLog(dir, [], { adjudications: [{ index: 2, refuter: 'confirmed', why: 'x' }] });
  assert.notEqual(bad.code, 0, 'an adjudication is refuted or rejected, of a refutation, with a reason');
});

test('from-log: a PASS with no refuter return, or an AC with no verifier return, is refused', () => {
  const dir = setup();
  verifier(dir, 1, 'PASS'); refuter(dir, 1, 'CONFIRMED'); verifier(dir, 2, 'PASS');
  const noRef = fromLog(dir);
  assert.notEqual(noRef.code, 0);
  assert.match(noRef.json.error, /AC2: .*no logged sir:ac-refuter return/);
  const dir2 = setup();
  verifier(dir2, 1, 'PASS'); refuter(dir2, 1, 'CONFIRMED');
  const noVer = fromLog(dir2);
  assert.notEqual(noVer.code, 0);
  assert.match(noVer.json.error, /AC2: no logged sir:ac-verifier return.*malformed/);
  const unclear = fromLog(dir2, [], { results: [{ index: 2, verdict: 'UNCLEAR', method: 'verifier+refuter', refuter: null, malformed: true, evidence: 'the verifier return would not parse' }] });
  assert.equal(unclear.code, 3, unclear.stdout + unclear.stderr);
  assert.equal(lastRun(dir2).results[1].malformed, true);
});

test('from-log: --partial records only the ACs with returns since the last record', () => {
  const dir = setup();
  for (const ac of [1, 2]) { verifier(dir, ac, 'PASS'); refuter(dir, ac, 'CONFIRMED'); }
  assert.equal(fromLog(dir).code, 0);
  const nothing = fromLog(dir, ['--partial']);
  assert.notEqual(nothing.code, 0, 'no new returns, nothing to record');
  verifier(dir, 2, 'FAIL');
  const r = fromLog(dir, ['--partial']);
  assert.equal(r.code, 3);
  assert.deepEqual(r.json.failing, [2]);
  assert.equal(lastRun(dir).results.find((x) => x.index === 1).verdict, 'PASS', 'AC1 keeps its earlier verdict');
});

test('from-log: the shared procedure records from the log and no longer re-checks each verifier and refuter return', () => {
  const p = fs.readFileSync(path.join(__dirname, '..', 'skills', '_shared', 'ac-verification.md'), 'utf8');
  assert.match(p, /sir verify record <ID> --from-log/);
  assert.doesNotMatch(p, /sir return check ac-(verifier|refuter)/);
});
