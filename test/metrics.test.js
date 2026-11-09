'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { initRepo, cli, git, logReturns } = require('./helpers');
const metrics = require('../lib/metrics');

test('median/mean helpers', () => {
  assert.equal(metrics.median([3, 1, 2]), 2);
  assert.equal(metrics.median([4, 1, 2, 3]), 2.5);
  assert.equal(metrics.median([]), null);
  assert.equal(metrics.mean([1, 2, null, 3]), 2);
});

test('metrics on a synthetic history with known answers; every speed metric has its quality pair', () => {
  const dir = initRepo();
  const c = (t) => ({ title: t, goal: 'A goal that is long enough.', acceptance_criteria: ['returns 2 for subtract(5, 3)'] });
  for (const t of ['First', 'Second', 'Third']) cli(dir, ['task', 'add', '--json', JSON.stringify(c(t))]);
  const rec = (id, v) => {
    const body = { results: [{ index: 1, verdict: v, method: 'verifier+refuter', refuter: v === 'PASS' ? 'confirmed' : 'refuted', evidence: 'e' }] };
    logReturns(dir, id, body.results);
    return cli(dir, ['verify', 'record', id, '--json', JSON.stringify(body)]);
  };
  rec('DEMO-001', 'PASS');                                   // first pass
  rec('DEMO-002', 'FAIL'); rec('DEMO-002', 'FAIL'); rec('DEMO-002', 'PASS'); // 2 repairs
  const runs = path.join(dir, '.sir/runs');
  const state = (id, startIso) => { fs.mkdirSync(path.join(runs, 'tasks', id), { recursive: true }); fs.writeFileSync(path.join(runs, 'tasks', id, 'state.json'), JSON.stringify({ task_id: id, step: 'done', history: [{ step: 'surveying', at: startIso }] })); };
  const now = Date.now();
  state('DEMO-001', new Date(now - 2 * 3600e3).toISOString());
  state('DEMO-002', new Date(now - 6 * 3600e3).toISOString());
  for (const [id, calls] of [['DEMO-001', 10], ['DEMO-002', 30]]) {
    fs.mkdirSync(path.join(runs, 'receipts'), { recursive: true });
    fs.writeFileSync(path.join(runs, 'receipts', `${id}.json`), JSON.stringify({ task_id: id, created: new Date(now).toISOString(), status: 'verified', retries: 0, cost: { tool_calls: calls, actual_tokens: calls * 1000, usd: calls / 10 } }));
  }
  // reviews: 3 upheld (2 same category) + 1 rejected
  const rv = (id, up, rej) => { const d = path.join(runs, 'review/security', id); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, 'upheld.jsonl'), up.map((x) => JSON.stringify(x)).join('\n') + (up.length ? '\n' : '')); fs.writeFileSync(path.join(d, 'rejected-by-validator.jsonl'), rej.map((x) => JSON.stringify(x)).join('\n') + (rej.length ? '\n' : '')); };
  const stamp = (t) => { const d = new Date(t); const p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`; };
  rv(stamp(now - 5 * 86400e3), [{ category: 'sql-injection' }, { category: 'xss' }], [{ category: 'idor' }]);
  rv(stamp(now - 1 * 86400e3), [{ category: 'sql-injection' }], []);
  // policy log: 2 sessions, 2 asks, 1 safety block
  fs.writeFileSync(path.join(runs, 'policy-decisions.jsonl'), [
    { session: 'a', decision: 'ask', would_decision: 'ask', class: 'outward' },
    { session: 'a', decision: 'none', would_decision: 'none', class: 'local-write' },
    { session: 'b', decision: 'ask', would_decision: 'ask', class: 'outward' },
    { session: 'b', decision: 'deny', would_decision: 'deny', class: 'destructive' },
  ].map((x) => JSON.stringify({ ts: new Date(now).toISOString(), ...x })).join('\n') + '\n');
  // spec → plan: two commits an hour apart
  const sd = path.join(dir, 'work/specs/feat-x');
  fs.mkdirSync(sd, { recursive: true });
  fs.writeFileSync(path.join(sd, 'spec.md'), '# s\n');
  git(dir, 'add', 'work/specs/feat-x/spec.md');
  require('child_process').execFileSync('git', ['commit', '-q', '-m', 'spec'], { cwd: dir, env: { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@e', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@e', GIT_AUTHOR_DATE: '2026-10-01T10:00:00Z', GIT_COMMITTER_DATE: '2026-10-01T10:00:00Z' } });
  fs.writeFileSync(path.join(sd, 'plan.md'), '# p\n');
  git(dir, 'add', 'work/specs/feat-x/plan.md');
  require('child_process').execFileSync('git', ['commit', '-q', '-m', 'plan'], { cwd: dir, env: { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@e', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@e', GIT_AUTHOR_DATE: '2026-10-01T13:00:00Z', GIT_COMMITTER_DATE: '2026-10-01T13:00:00Z' } });

  const r = cli(dir, ['metrics']).json;
  const m = r.metrics;
  assert.equal(m.tasks_total, 3);
  assert.equal(m.first_pass_verification_rate, 0.5);
  assert.equal(m.repair_runs_per_task, 1);
  assert.equal(m.task_cycle_hours_median, 4);
  assert.equal(m.accepted_changes, 2);
  assert.equal(m.tool_calls_per_accepted_change, 20);
  assert.equal(m.tokens_per_accepted_change, 20000);
  assert.equal(m.usd_per_accepted_change, 2);
  assert.equal(m.accepted_changes_priced, 2);
  assert.equal(m.spec_to_plan_hours_median, 3);
  assert.equal(m.review_validation_precision, 0.75);
  assert.equal(m.repeat_incident_rate, 0.5);
  assert.deepEqual(m.repeat_incident_categories, ['security:sql-injection']);
  assert.equal(m.policy_asks_per_session, 1);
  assert.equal(m.safety_blocks, 1);
  assert.equal(r.pairs.length, 5);
  for (const p of r.pairs) assert.ok(p.speed && p.quality && p.why);
  const md = cli(dir, ['metrics', '--md']).stdout;
  assert.match(md, /\| tasks_shipped \| \*\*0\*\* \| first_pass_verification_rate \| \*\*0\.5\*\* \|/);
  assert.ok(fs.existsSync(path.join(runs, 'metrics.md')));
});

test('metrics on an empty repo report "not enough data" rather than zeros or errors', () => {
  const dir = initRepo();
  const r = cli(dir, ['metrics']).json;
  assert.equal(r.metrics.first_pass_verification_rate, null);
  assert.equal(r.metrics.review_validation_precision, null);
  assert.match(cli(dir, ['metrics', '--md']).stdout, /— = not enough data/);
});
