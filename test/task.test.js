'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const task = require('../lib/task');
const todo = require('../lib/todo');
const { initRepo, cli, git } = require('./helpers');

const contract = {
  title: 'Add health endpoint',
  goal: 'Expose GET /health so the load balancer can probe liveness.',
  inputs: '`src/server.js`',
  constraints: 'Do not change auth middleware.',
  plan: '1. Add route\n2. Add test',
  acceptance_criteria: ['GET /health returns 200 with body {"ok":true}', { text: 'No handler file exceeds 200 lines', enumerate: 'test $(wc -l < src/health.js) -le 200' }],
  depends_on: [],
};

test('render → parse round-trips a contract', () => {
  const md = task.render({ ...contract, id: 'DEMO-001' });
  const p = task.parse(md);
  assert.equal(p.id, 'DEMO-001');
  assert.equal(p.title, 'Add health endpoint');
  assert.equal(p.goal, contract.goal);
  assert.equal(p.acceptance_criteria.length, 2);
  assert.equal(p.acceptance_criteria[1].enumerate, 'test $(wc -l < src/health.js) -le 200');
  assert.deepEqual(task.lint(p, { expectId: 'DEMO-001' }), { errors: [], warnings: [] });
});

test('lint: unfalsifiable ACs are errors, vague-but-anchored are fine, vague-unanchored warn', () => {
  const p = task.parse(task.render({ ...contract, id: 'DEMO-001', acceptance_criteria: ['works well', 'Login is fast', 'Search returns results within 200ms for 10k rows'] }));
  const l = task.lint(p);
  assert.ok(l.errors.some((e) => e.startsWith('AC1')));
  assert.ok(l.warnings.some((w) => w.startsWith('AC2')));
  assert.ok(!l.errors.concat(l.warnings).some((x) => x.startsWith('AC3')));
});

test('lint: template placeholders and missing sections are errors', () => {
  const tpl = fs.readFileSync(path.join(__dirname, '..', 'templates', 'task.md'), 'utf8').replace('{{id}}', 'DEMO-001').replace('{{title}}', 'Something');
  const l = task.lint(task.parse(tpl));
  assert.ok(l.errors.some((e) => /placeholder/.test(e)));
  const l2 = task.lint(task.parse('# DEMO-001 — Thing\n\n## Goal\nDo the thing properly now.\n'));
  assert.ok(l2.errors.some((e) => /acceptance_criteria/.test(e)));
});

test('setAcChecked / setVerified edit in place', () => {
  let md = task.render({ ...contract, id: 'DEMO-001' });
  md = task.setAcChecked(md, 2, true);
  let p = task.parse(md);
  assert.deepEqual(p.acceptance_criteria.map((a) => a.checked), [false, true]);
  assert.equal(p.acceptance_criteria[1].enumerate, contract.acceptance_criteria[1].enumerate);
  md = task.setVerified(task.setAcChecked(md, 1, true), '2026-10-17');
  p = task.parse(md);
  assert.equal(p.verified_on, '2026-10-17');
  md = task.setVerified(md, '2026-10-18');
  assert.equal((md.match(/All criteria verified/g) || []).length, 1);
  assert.equal(task.parse(task.setVerified(md, null)).verified_on, null);
  assert.equal(task.parse(md).acceptance_criteria.length, 2, 'stamp is not parsed as an AC');
});

test('CLI: add allocates sequential ids, rejects duplicates and bad contracts', () => {
  const dir = initRepo();
  const a = cli(dir, ['task', 'add', '--json', JSON.stringify(contract)]);
  assert.equal(a.code, 0, a.stdout);
  assert.equal(a.json.id, 'DEMO-001');
  const dup = cli(dir, ['task', 'add', '--json', JSON.stringify(contract)]);
  assert.equal(dup.code, 1);
  assert.match(dup.json.error, /already exists/);
  const bad = cli(dir, ['task', 'add', '--json', JSON.stringify({ ...contract, title: 'Other', acceptance_criteria: ['works'] })]);
  assert.equal(bad.code, 1);
  assert.equal(bad.json.ok, false);
  const b = cli(dir, ['task', 'add', '--title', 'Quick capture']);
  assert.equal(b.json.id, 'DEMO-002', 'rejected contract did not consume an id');
  const entries = todo.parse(fs.readFileSync(path.join(dir, 'work/todo.md'), 'utf8'));
  assert.deepEqual(entries.map((e) => e.id), ['DEMO-001', 'DEMO-002']);
  assert.equal(entries[1].link, null);
  const w = cli(dir, ['task', 'write', 'DEMO-002', '--json', JSON.stringify({ ...contract, title: 'Quick capture' })]);
  assert.equal(w.code, 0, w.stdout);
  assert.equal(todo.parse(fs.readFileSync(path.join(dir, 'work/todo.md'), 'utf8'))[1].link, 'tasks/DEMO-002.md');
  const again = cli(dir, ['task', 'write', 'DEMO-002', '--json', JSON.stringify(contract)]);
  assert.equal(again.code, 1, 'refuses to overwrite without --replace');
});

test('CLI: ids continue past archived tasks', () => {
  const dir = initRepo();
  cli(dir, ['task', 'add', '--json', JSON.stringify(contract)]);
  cli(dir, ['task', 'done', 'DEMO-001']);
  const ar = cli(dir, ['task', 'archive', 'DEMO-001']);
  assert.equal(ar.code, 0, ar.stdout);
  assert.ok(fs.existsSync(path.join(dir, 'work/done/DEMO-001.md')));
  const text = fs.readFileSync(path.join(dir, 'work/todo.md'), 'utf8');
  assert.match(text, /## Done\n\n- \[x\] `DEMO-001` — Add health endpoint → \[DEMO-001\.md\]\(done\/DEMO-001\.md\)/);
  const n = cli(dir, ['task', 'add', '--title', 'Next one']);
  assert.equal(n.json.id, 'DEMO-002');
});

test('CLI: next ranks ready, needs_plan and blocked', () => {
  const dir = initRepo();
  cli(dir, ['task', 'add', '--json', JSON.stringify(contract)]);
  cli(dir, ['task', 'add', '--json', JSON.stringify({ ...contract, title: 'Depends', depends_on: ['DEMO-001'] })]);
  cli(dir, ['task', 'add', '--title', 'Unplanned']);
  const r = cli(dir, ['task', 'next', '2']);
  assert.deepEqual(r.json.pick, ['DEMO-001']);
  assert.deepEqual(r.json.blocked.map((b) => b.id), ['DEMO-002']);
  assert.deepEqual(r.json.needs_plan.map((b) => b.id), ['DEMO-003']);
  cli(dir, ['task', 'done', 'DEMO-001']);
  assert.deepEqual(cli(dir, ['task', 'next']).json.pick, ['DEMO-002']);
});

// Dry run: a follow-up filed with `task add --title` had a todo line and no contract, so `/sir:do next`
// never picked it up and said nothing was ready.
test('CLI: an entry-only task add says the task needs a contract; one with a draft contract is ready', () => {
  const dir = initRepo();
  const bare = cli(dir, ['task', 'add', '--title', 'Follow-up without a contract']);
  assert.equal(bare.code, 0, bare.stdout);
  assert.equal(bare.json.needs_plan, true);
  assert.match(bare.json.hint, /no contract/);
  assert.match(bare.json.hint, /\/sir:do DEMO-001/);
  const titleOnly = cli(dir, ['task', 'add', '--json', JSON.stringify({ title: 'Also bare' })]);
  assert.equal(titleOnly.json.needs_plan, true, 'a --json with only a title is entry-only too');
  const n = cli(dir, ['task', 'next']).json;
  assert.deepEqual(n.needs_plan.map((x) => x.id), ['DEMO-001', 'DEMO-002']);
  assert.match(n.needs_plan[0].reasons.join(' '), /no task file/);
  assert.deepEqual(n.pick, []);
  const draft = cli(dir, ['task', 'add', '--json', JSON.stringify({ title: 'Follow-up with a draft', goal: 'Keep pre_existing in receipts for every check entry.', inputs: 'Noticed during DEMO-001 in `lib/receipt.js`.', acceptance_criteria: ['a receipt written for a pre-existing failure has pre_existing: true'] })]);
  assert.equal(draft.code, 0, draft.stdout);
  assert.equal(draft.json.needs_plan, false);
  assert.deepEqual(cli(dir, ['task', 'next']).json.pick, ['DEMO-003'], '/sir:do next can pick a follow-up filed with a contract');
});

test('todo lock serializes concurrent adds', async () => {
  const dir = initRepo();
  const { spawn } = require('child_process');
  const { CLI } = require('./helpers');
  const runs = Array.from({ length: 6 }, (_, i) => new Promise((resolve) => {
    const p = spawn(process.execPath, [CLI, 'task', 'add', '--title', `Parallel ${i}`], { cwd: dir });
    let o = '';
    p.stdout.on('data', (d) => { o += d; });
    p.on('close', () => resolve(JSON.parse(o)));
  }));
  const results = await Promise.all(runs);
  const ids = results.map((r) => r.id).sort();
  assert.equal(new Set(ids).size, 6, `duplicate ids: ${ids}`);
  assert.equal(todo.parse(fs.readFileSync(path.join(dir, 'work/todo.md'), 'utf8')).length, 6);
});

test('not-initialized repo gives a clear error', () => {
  const { mkRepo } = require('./helpers');
  const r = cli(mkRepo({}), ['task', 'list']);
  assert.equal(r.code, 1);
  assert.match(r.json.error, /sir:init/);
});

test('CLI: task write with a new title renames the todo entry (no stale "probe" titles)', () => {
  const dir = initRepo();
  cli(dir, ['task', 'add', '--title', 'Revise: probe']);
  const w = cli(dir, ['task', 'write', 'DEMO-001', '--json', JSON.stringify({ ...contract, title: 'Revise: ch-08 flood arithmetic closes' })]);
  assert.equal(w.code, 0, w.stdout);
  const e = todo.parse(fs.readFileSync(path.join(dir, 'work/todo.md'), 'utf8'))[0];
  assert.equal(e.title, 'Revise: ch-08 flood arithmetic closes');
  assert.equal(e.link, 'tasks/DEMO-001.md');
});

test('CLI: task drop removes an unstarted task (entry and contract), never a started or done one', () => {
  const dir = initRepo();
  cli(dir, ['task', 'add', '--json', JSON.stringify(contract)]);
  cli(dir, ['task', 'add', '--json', JSON.stringify({ ...contract, title: 'Started one' })]);
  cli(dir, ['task', 'add', '--json', JSON.stringify({ ...contract, title: 'Finished one' })]);
  const noReason = cli(dir, ['task', 'drop', 'DEMO-001']);
  assert.equal(noReason.code, 1, 'a drop needs a reason');
  const d = cli(dir, ['task', 'drop', 'DEMO-001', '--reason', 'created by mistake; the repair happened in DEMO-000']);
  assert.equal(d.code, 0, d.stdout);
  assert.ok(!fs.existsSync(path.join(dir, 'work/tasks/DEMO-001.md')));
  const ids = () => todo.parse(fs.readFileSync(path.join(dir, 'work/todo.md'), 'utf8')).map((e) => e.id);
  assert.deepEqual(ids(), ['DEMO-002', 'DEMO-003']);
  assert.match(fs.readFileSync(path.join(dir, 'work/dropped.jsonl'), 'utf8'), /"id":"DEMO-001".*created by mistake/);
  cli(dir, ['task', 'state', 'DEMO-002', '--json', JSON.stringify({ step: 'implementing' })]);
  assert.match(cli(dir, ['task', 'drop', 'DEMO-002', '--reason', 'x']).json.error, /started/);
  cli(dir, ['task', 'done', 'DEMO-003']);
  assert.match(cli(dir, ['task', 'drop', 'DEMO-003', '--reason', 'x']).json.error, /done/);
  assert.deepEqual(ids(), ['DEMO-002', 'DEMO-003']);
  // The highest id dropped is not handed out again (commits and traces may name it).
  cli(dir, ['task', 'add', '--title', 'Highest one']);
  assert.equal(cli(dir, ['task', 'drop', 'DEMO-004', '--reason', 'duplicate']).code, 0);
  assert.equal(cli(dir, ['task', 'add', '--title', 'After a drop']).json.id, 'DEMO-005', 'a dropped id is never reused');
});

// ------------------------------------------------------------------ task commit (/sir:build)

// A task worked in its own worktree, cut from the main checkout's HEAD, with a receipt of the given status.
function workedTask(status = 'verified') {
  const dir = initRepo({ 'src/a.js': 'exports.a = 1;\n' });
  cli(dir, ['task', 'add', '--json', JSON.stringify(contract)]);
  const base = git(dir, 'rev-parse', 'HEAD');
  const wt = path.join(dir, '.claude/worktrees/demo-001');
  git(dir, 'worktree', 'add', '-q', wt, '-b', 'worktree-demo-001', base);
  cli(dir, ['task', 'state', 'DEMO-001', '--json', JSON.stringify({ step: 'verifying', worktree: wt, branch: 'worktree-demo-001', base_commit: base })]);
  fs.writeFileSync(path.join(wt, 'src/a.js'), 'exports.a = 1;\nexports.health = () => ({ ok: true });\n');
  fs.writeFileSync(path.join(wt, 'src/health.js'), 'module.exports = require("./a").health;\n');
  fs.rmSync(path.join(wt, '.keep'));
  // sir state inside the worktree is never part of the task's commit.
  fs.mkdirSync(path.join(wt, 'work'), { recursive: true });
  fs.writeFileSync(path.join(wt, 'work/scratch.md'), 'notes\n');
  fs.mkdirSync(path.join(wt, '.sir'), { recursive: true });
  fs.writeFileSync(path.join(wt, '.sir/lessons.md'), 'x\n');
  const receipts = path.join(dir, '.sir/runs/receipts');
  fs.mkdirSync(receipts, { recursive: true });
  fs.writeFileSync(path.join(receipts, 'DEMO-001.json'), JSON.stringify({ task_id: 'DEMO-001', status }));
  return { dir, wt, base };
}

test('CLI: task commit needs a verified receipt', () => {
  const { dir, wt, base } = workedTask('failed');
  const r = cli(dir, ['task', 'commit', 'DEMO-001', '--cwd', wt]);
  assert.equal(r.code, 1, r.stdout);
  assert.match(r.json.reason, /verified/);
  assert.equal(git(wt, 'rev-parse', 'HEAD'), base, 'nothing committed');
  assert.equal(cli(dir, ['task', 'commit']).code, 2, 'the id is required');
});

test('CLI: task commit commits every change but sir state as "<ID>: <title>", records the commit, and is idempotent', () => {
  const { dir, wt, base } = workedTask();
  const r = cli(dir, ['task', 'commit', 'DEMO-001', '--cwd', wt]);
  assert.equal(r.code, 0, r.stdout);
  assert.equal(r.json.committed, true);
  const head = git(wt, 'rev-parse', 'HEAD');
  assert.equal(r.json.commit, head);
  assert.equal(r.json.branch, 'worktree-demo-001');
  assert.equal(git(wt, 'rev-parse', 'HEAD~1'), base);
  assert.equal(git(wt, 'log', '-1', '--format=%s'), 'DEMO-001: Add health endpoint');
  assert.deepEqual(git(wt, 'diff-tree', '--no-commit-id', '--name-only', '-r', 'HEAD').split('\n').sort(), ['.keep', 'src/a.js', 'src/health.js'], 'modified, added and deleted files');
  assert.deepEqual(r.json.left_out.sort(), ['.sir/lessons.md', 'work/scratch.md']);
  assert.ok(fs.existsSync(path.join(wt, 'work/scratch.md')), 'sir state is left where it is');
  assert.equal(cli(dir, ['task', 'state', 'DEMO-001']).json.commit, head, 'commit recorded in run state');
  const again = cli(dir, ['task', 'commit', 'DEMO-001', '--cwd', wt]);
  assert.equal(again.code, 0, again.stdout);
  assert.equal(again.json.committed, false);
  assert.equal(again.json.commit, head);
  assert.equal(git(wt, 'rev-parse', 'HEAD'), head, 'no second commit');
});

test('CLI: task commit without --cwd uses the worktree in run state', () => {
  const { dir, wt } = workedTask();
  const r = cli(dir, ['task', 'commit', 'DEMO-001']);
  assert.equal(r.code, 0, r.stdout);
  assert.equal(r.json.commit, git(wt, 'rev-parse', 'HEAD'));
  assert.equal(r.json.worktree, wt);
});

test('CLI: task commit never commits on the default branch (or a detached HEAD)', () => {
  const { dir } = workedTask();
  const head = git(dir, 'rev-parse', 'HEAD');
  fs.writeFileSync(path.join(dir, 'src/a.js'), 'changed on main\n');
  const r = cli(dir, ['task', 'commit', 'DEMO-001', '--cwd', dir]);
  assert.equal(r.code, 1, r.stdout);
  assert.match(r.json.reason, /default branch/);
  assert.equal(git(dir, 'rev-parse', 'HEAD'), head);
  git(dir, 'checkout', '-q', '--detach');
  const d = cli(dir, ['task', 'commit', 'DEMO-001', '--cwd', dir]);
  assert.equal(d.code, 1, d.stdout);
  assert.match(d.json.reason, /detached/);
});

test('CLI: task commit with nothing to commit and no recorded commit is refused', () => {
  const { dir, wt } = workedTask();
  git(wt, 'checkout', '-q', '--', '.');
  git(wt, 'clean', '-fdq', '-e', 'work', '-e', '.sir');
  const r = cli(dir, ['task', 'commit', 'DEMO-001', '--cwd', wt]);
  assert.equal(r.code, 1, r.stdout);
  assert.match(r.json.reason, /nothing to commit/);
});
