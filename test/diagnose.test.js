'use strict';
// GAPS.md G14: `sir diagnose` explains where a task's cost, time and friction went, from .sir/runs alone.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { initRepo, cli } = require('./helpers');

function setup() {
  const dir = initRepo({ 'src/a.js': 'x' });
  const runs = path.join(dir, '.sir', 'runs');
  fs.mkdirSync(path.join(runs, 'receipts'), { recursive: true });
  const t = (min) => new Date(Date.UTC(2026, 10, 9, 10, min)).toISOString();
  const tok = (usd) => ({ input: 1, output: 1, cache_read: 1, cache_creation: 1, usd, unpriced_tokens: 0, total: 1000 });
  const rows = [
    { ts: t(0), session: 's1', event: 'tool', tool: 'Bash', task_id: 'DEMO-001', stage: 'surveying', ok: true },
    { ts: t(5), session: 's1', event: 'subagent_stop', agent_type: 'sir:surveyor', agent_id: 'a1', task_id: 'DEMO-001', stage: 'surveying', tokens: tok(0.5) },
    { ts: t(10), session: 's1', event: 'tool_failure', tool: 'Bash', task_id: 'DEMO-001', stage: 'implementing', ok: false },
    { ts: t(20), session: 's1', event: 'subagent_stop', agent_type: 'sir:implementer', agent_id: 'a2', task_id: 'DEMO-001', stage: 'implementing', tokens: tok(1) },
    { ts: t(21), session: 's1', event: 'subagent_stop', agent_type: 'sir:implementer', agent_id: 'a2', task_id: 'DEMO-001', stage: 'implementing', tokens: tok(1.2) },
    { ts: t(25), session: 's1', event: 'subagent_stop', agent_type: 'sir:ac-refuter', agent_id: 'a3', task_id: 'DEMO-001', stage: 'verifying', tokens: tok(0.1) },
    { ts: t(40), session: 's2', event: 'tool', tool: 'Read', task_id: 'DEMO-002', stage: 'implementing', ok: true },
  ];
  fs.writeFileSync(path.join(runs, 'traces.jsonl'), rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
  fs.writeFileSync(path.join(runs, 'receipts', 'DEMO-001.json'), JSON.stringify({ task_id: 'DEMO-001', created: t(30), status: 'verified', retries: 1, cost: { usd: 6 } }));
  fs.writeFileSync(path.join(runs, 'policy-decisions.jsonl.1'), JSON.stringify({ ts: t(12), session: 's1', decision: 'deny', rule: 'hidden-command' }) + '\n');
  fs.writeFileSync(path.join(runs, 'policy-decisions.jsonl'), [
    { ts: t(13), session: 's1', decision: 'deny', rule: null },
    { ts: t(14), session: 's1', decision: 'none', rule: null },
    { ts: t(50), session: 's1', decision: 'deny', rule: 'rm-recursive' },
    { ts: t(13), session: 'other', decision: 'deny', rule: 'rm-recursive' },
  ].map((r) => JSON.stringify(r)).join('\n') + '\n');
  fs.writeFileSync(path.join(runs, 'verdicts.jsonl'), [
    { task_id: 'DEMO-001', agent: 'ac-verifier', outcome: 'PASS' },
    { task_id: 'DEMO-001', agent: 'ac-refuter', outcome: 'REFUTED' },
  ].map((r) => JSON.stringify(r)).join('\n') + '\n');
  return dir;
}

test('diagnose: a task\'s stages, cost by agent, main-session share, denials in its window, verdicts and notes', () => {
  const r = cli(setup(), ['diagnose', 'DEMO-001']).json;
  assert.equal(r.status, 'verified');
  assert.equal(r.usd, 6);
  assert.deepEqual(r.stages, ['surveying', 'implementing', 'verifying']);
  assert.deepEqual(r.agents['sir:implementer'], { runs: 1, usd: 1.2, tokens: 1000 }, 'a repeated SubagentStop counts once, at its last total');
  assert.equal(r.main_usd, 4.2);
  assert.equal(r.main_share, 0.7);
  assert.deepEqual(r.denials, { 'hidden-command': 1, 'agent-limit': 1 }, 'only its sessions, inside its window, both logs');
  assert.equal(r.failures, 1);
  assert.equal(r.retries, 1);
  assert.deepEqual(r.verdicts, { 'ac-verifier:PASS': 1, 'ac-refuter:REFUTED': 1 });
  assert.equal(r.window.minutes, 30);
  for (const want of [/delegated to sir:implementer/, /2 gate denial/, /1 repair round/, /ac-refuter:REFUTED 1/]) assert.ok(r.notes.some((n) => want.test(n)), String(want));
});

test('diagnose: a task with no receipt says where it stopped; --recent lists newest first; unknown ids fail', () => {
  const dir = setup();
  const d = cli(dir, ['diagnose', 'DEMO-002']).json;
  assert.equal(d.stopped_at, 'implementing');
  assert.ok(d.notes.some((n) => /stopped at "implementing"/.test(n)));
  const recent = cli(dir, ['diagnose', '--recent', '5']).json.tasks;
  assert.deepEqual(recent.map((t) => t.task_id), ['DEMO-002', 'DEMO-001']);
  assert.equal(recent[1].non_pass, 1);
  const none = cli(dir, ['diagnose', 'DEMO-404']);
  assert.equal(none.code, 1);
  assert.match(none.json.reason, /no trace or receipt/);
});

test('diagnose: /sir:metrics offers it for one task', () => {
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'skills', 'metrics', 'SKILL.md'), 'utf8'), /sir diagnose <TASK-ID>[\s\S]*diagnose --recent/);
});

test('diagnose: an implementer spawned by a single-task /sir:do is flagged as delegated; a parallel build is not', () => {
  const dir = setup();
  const r = cli(dir, ['diagnose', 'DEMO-001']).json;
  assert.equal(r.delegated, true, 'single-task /sir:do does the work itself (skills/do Step 5)');
  assert.ok(r.notes.some((n) => /delegated to sir:implementer \(1 run\(s\), \$1\.2\)/.test(n)), r.notes.join(' | '));
  assert.equal(cli(dir, ['diagnose', '--recent', '5']).json.tasks[1].delegated, true);
  assert.equal(cli(dir, ['diagnose', 'DEMO-002']).json.delegated, false);
  // A batch: another task's implementer ran in the same session during DEMO-001's window.
  const tf = path.join(dir, '.sir', 'runs', 'traces.jsonl');
  fs.appendFileSync(tf, JSON.stringify({ ts: new Date(Date.UTC(2026, 10, 9, 10, 20, 30)).toISOString(), session: 's1', event: 'subagent_stop', agent_type: 'sir:implementer', agent_id: 'a9', task_id: 'DEMO-003', stage: 'implementing', tokens: { input: 1, output: 1, cache_read: 1, cache_creation: 1, usd: 1, unpriced_tokens: 0, total: 1000 } }) + '\n');
  const p = cli(dir, ['diagnose', 'DEMO-001']).json;
  assert.equal(p.delegated, false, 'a parallel build fans work out to implementers by design');
  assert.ok(!p.notes.some((n) => /delegated/.test(n)));
});

test('diagnose: the cost a session carried in before the task began, and from which tasks; a fresh session carries none', () => {
  const dir = setup();
  const runs = path.join(dir, '.sir', 'runs');
  const t = (min) => new Date(Date.UTC(2026, 10, 9, 9, min)).toISOString();
  const earlier = [
    { ts: t(0), session: 's1', event: 'tool', tool: 'Bash', task_id: 'DEMO-000', stage: 'implementing', ok: true },
    { ts: t(30), session: 's1', event: 'stop', task_id: 'DEMO-000', stage: 'done', tokens: { usd: 3.5, cache_read: 1, total: 1 } },
  ];
  const rest = fs.readFileSync(path.join(runs, 'traces.jsonl'), 'utf8');
  fs.writeFileSync(path.join(runs, 'traces.jsonl'), earlier.map((r) => JSON.stringify(r)).join('\n') + '\n' + rest);
  const r = cli(dir, ['diagnose', 'DEMO-001']).json;
  assert.deepEqual(r.carried_in, { usd: 3.5, tasks: ['DEMO-000'] });
  assert.ok(r.notes.some((n) => /carried in \$3\.5 from DEMO-000/.test(n)), r.notes.join(' | '));
  assert.ok(!r.notes.some((n) => /main session was \d+% of the cost/.test(n)), 'a high main-session share alone is normal: the main session implements');
  const fresh = cli(dir, ['diagnose', 'DEMO-002']).json;
  assert.deepEqual(fresh.carried_in, { usd: 0, tasks: [] });
  assert.equal(cli(dir, ['diagnose', '--recent', '5']).json.tasks.find((x) => x.task_id === 'DEMO-001').carried_usd, 3.5);
});
