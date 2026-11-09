'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { initRepo, cli, logReturns } = require('./helpers');

test('retro signals: blocked tasks, repeated AC failures, UNCLEAR verdicts, repeated review categories', () => {
  const dir = initRepo();
  const c = (title) => ({ title, goal: 'A goal that is long enough here.', acceptance_criteria: ['returns 2 for subtract(5, 3)'] });
  cli(dir, ['task', 'add', '--json', JSON.stringify(c('Blocked one'))]);
  cli(dir, ['task', 'add', '--json', JSON.stringify(c('Flaky one'))]);
  cli(dir, ['task', 'state', 'DEMO-001', '--json', '{"step":"blocked","note":"AC1 exhausted"}']);
  const rec = (v) => {
    const body = { results: [{ index: 1, verdict: v, method: 'verifier+refuter', refuter: v === 'PASS' ? 'confirmed' : 'refuted', evidence: 'e' }] };
    logReturns(dir, 'DEMO-002', body.results);
    return cli(dir, ['verify', 'record', 'DEMO-002', '--json', JSON.stringify(body)]);
  };
  rec('FAIL'); rec('UNCLEAR'); rec('PASS');
  for (const id of ['20260101-000000', '20260102-000000']) {
    const d = path.join(dir, '.sir/runs/review/security', id);
    fs.mkdirSync(d, { recursive: true });
    fs.writeFileSync(path.join(d, 'upheld.jsonl'), JSON.stringify({ category: 'sql-injection' }) + '\n');
  }
  const s = cli(dir, ['retro', 'signals']).json.signals;
  const by = Object.fromEntries(s.map((x) => [x.id, x]));
  assert.equal(by['blocked:DEMO-001'].class, 'repeated-loop');
  assert.equal(by['ac-failures:DEMO-002'].class, 'missing-context', 'failed-then-passed → lesson');
  assert.match(by['ac-failures:DEMO-002'].evidence, /passed once/);
  assert.equal(by['unclear:DEMO-002'].class, 'missing-context');
  assert.equal(by['review:security:sql-injection'].count, 2);
  for (const x of s) assert.ok(x.fix && x.target, `${x.id} carries a fix and target`);
  const r = cli(dir, ['retro', 'record', '--json', JSON.stringify({ items: [{ id: 'blocked:DEMO-001', class: 'repeated-loop', decision: 'applied', change: 'split task' }] })]);
  assert.match(fs.readFileSync(path.join(dir, r.json.file), 'utf8'), /\| blocked:DEMO-001 \| repeated-loop \| applied \| split task \|/);
});
