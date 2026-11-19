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
  assert.match(fs.readFileSync(path.join(dir, r.json.file), 'utf8'), /\| blocked:DEMO-001 \| project \| repeated-loop \| applied \| split task \|/);
});

// A real retro proposed again the counts the owner had declined the week before, and proposed only project edits for
// problems sir itself caused.
test('retro remembers declined signals until they grow, and routes sir\'s own problems to for-sir.md', () => {
  const { initRepo, cli } = require('./helpers');
  const fs = require('fs');
  const path = require('path');
  const dir = initRepo();
  const log = path.join(dir, '.sir/runs/policy-decisions.jsonl');
  fs.mkdirSync(path.dirname(log), { recursive: true });
  const row = (rule, input) => JSON.stringify({ ts: new Date().toISOString(), rule, decision: 'deny', would_decision: 'deny', input });
  fs.writeFileSync(log, [row('rm-recursive', 'rm -rf build'), row('rm-recursive', 'rm -rf dist'), row('sandbox-bypass', 'node "/p/bin/sir.js" task state X'), row('sandbox-bypass', 'node "/p/bin/sir.js" task state Y')].join('\n') + '\n');
  const first = cli(dir, ['retro', 'signals']).json;
  const byId = Object.fromEntries(first.signals.map((s) => [s.id, s]));
  assert.equal(byId['policy:rm-recursive'].scope, 'project');
  assert.equal(byId['policy:sandbox-bypass'].scope, 'sir');
  const rec = cli(dir, ['retro', 'record', '--json', JSON.stringify({ items: [
    { id: 'policy:rm-recursive', class: 'unsafe-action', scope: 'project', count: 2, decision: 'declined', change: 'none' },
    { id: 'policy:sandbox-bypass', class: 'unsafe-action', scope: 'sir', count: 2, decision: 'applied', change: 'sir task state ran outside the sandbox: its state was not writable from a worktree' },
  ] })]).json;
  assert.match(rec.for_sir, /for-sir\.md$/);
  assert.match(fs.readFileSync(path.join(dir, rec.for_sir), 'utf8'), /sir task state ran outside the sandbox/);
  const again = cli(dir, ['retro', 'signals']).json;
  assert.ok(!again.signals.some((s) => s.id === 'policy:rm-recursive'), 'a declined signal is not proposed again');
  assert.deepEqual(again.declined_hidden.map((h) => h.id), ['policy:rm-recursive']);
  assert.equal(again.signals.find((s) => s.id === 'policy:sandbox-bypass').previously.decision, 'applied');
  assert.ok(cli(dir, ['retro', 'signals', '--all']).json.signals.some((s) => s.id === 'policy:rm-recursive'));
  fs.appendFileSync(log, row('rm-recursive', 'rm -rf out') + '\n');
  assert.ok(cli(dir, ['retro', 'signals']).json.signals.some((s) => s.id === 'policy:rm-recursive'), 'it comes back once it grows');
});
