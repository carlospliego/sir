'use strict';
// /sir:build state and CLI (lib/build.js, bin/commands/build.js): start, status ordering, assume, mark,
// stop and resume, budget, integrate, the build config block, and ship on a build branch.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { initRepo, cli, git, tmpdir } = require('./helpers');
const build = require('../lib/build');

const STUB = path.join(__dirname, 'fixtures', 'gh-stub');
const ghEnv = () => ({ PATH: `${STUB}:${process.env.PATH}` });

const SPEC = `# Feat X — spec

## User stories
### US-1 — Two things
As a caller, I want two things, so that both work.

Acceptance criteria:
- AC-1.1: first() returns 1
- AC-1.2: second() returns 2
`;
const TASKS = {
  feature: 'feat-x', spec: 'spec.md', tasks: [
    { id: 'T-01', title: 'Add first', goal: 'Export first() from src/a.js.', story_refs: ['US-1'], covers: ['AC-1.1'], acceptance_criteria: ['first() returns 1'], depends_on: [], complexity: 'S' },
    { id: 'T-02', title: 'Add second', goal: 'Export second() from src/a.js.', story_refs: ['US-1'], covers: ['AC-1.2'], acceptance_criteria: ['second() returns 2'], depends_on: ['T-01'], complexity: 'S' },
  ],
};

function setup() {
  const dir = initRepo({ 'src/a.js': 'exports.a = 1;\n' });
  fs.mkdirSync(path.join(dir, 'work/briefs'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'work/briefs/feat-x.md'), '# Feat X\n\nAdd first() and second().\n');
  return dir;
}

// JSON input goes through a file, as the skills pass it.
function jsonFile(obj) {
  const f = path.join(tmpdir('build-input-'), 'in.json');
  fs.writeFileSync(f, JSON.stringify(obj));
  return f;
}

const start = (dir, slug = 'feat-x', brief = 'work/briefs/feat-x.md') => cli(dir, ['build', 'start', slug, ...(brief ? ['--brief', brief] : [])]);
const status = (dir, slug = 'feat-x') => cli(dir, ['build', 'status', slug]);
const statePath = (dir, slug = 'feat-x') => path.join(dir, '.sir/runs/build', slug, 'state.json');
const readState = (dir, slug) => JSON.parse(fs.readFileSync(statePath(dir, slug), 'utf8'));

function planned(dir) {
  assert.equal(cli(dir, ['plan', 'new', 'feature', 'feat-x']).code, 0);
  const d = path.join(dir, 'work/specs/feat-x');
  fs.writeFileSync(path.join(d, 'spec.md'), SPEC);
  assert.equal(cli(dir, ['plan', 'approve', 'feat-x', 'spec']).code, 0);
  fs.writeFileSync(path.join(d, 'plan.md'), '# Feat X — plan\n\nAdd both functions to src/a.js.\n');
  assert.equal(cli(dir, ['plan', 'approve', 'feat-x', 'plan']).code, 0);
  fs.writeFileSync(path.join(d, 'tasks.json'), JSON.stringify(TASKS, null, 2));
  const imp = cli(dir, ['plan', 'import', 'feat-x']);
  assert.equal(imp.code, 0, imp.stdout);
}

// A commit on its own branch that the task "made", recorded in run state the way `sir task commit` does.
function taskCommit(dir, id, file, content, { from = 'build/feat-x' } = {}) {
  const wt = path.join(dir, '.claude/worktrees', id.toLowerCase());
  git(dir, 'worktree', 'add', '-q', wt, '-b', `worktree-${id.toLowerCase()}`, from);
  fs.writeFileSync(path.join(wt, file), content);
  git(wt, 'add', file);
  git(wt, 'commit', '-q', '-m', `${id}: change`);
  const sha = git(wt, 'rev-parse', 'HEAD');
  cli(dir, ['task', 'state', id, '--json', jsonFile({ step: 'done', worktree: wt, branch: `worktree-${id.toLowerCase()}`, commit: sha })]);
  return { wt, sha };
}

// A finished code review run, as `sir review init` + `review report` leave it on disk.
function reviewRun(dir, id, head, upheld) {
  const d = path.join(dir, '.sir/runs/review/code', id);
  fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(d, 'run.json'), JSON.stringify({ run_id: id, profile: 'code', head, branch: 'build/feat-x' }));
  fs.writeFileSync(path.join(d, 'REVIEW-REPORT.md'), '# Code review\n\n**Recommendation: FIX-BEFORE-MERGE**\n');
  fs.writeFileSync(path.join(d, 'upheld.jsonl'), upheld.map((f) => JSON.stringify(f)).join('\n') + (upheld.length ? '\n' : ''));
}

// ------------------------------------------------------------------ start

test('build start: refuses a slug that is not kebab-case, a missing brief, and tracked changes outside sir state', () => {
  const dir = setup();
  assert.equal(cli(dir, ['build', 'start']).code, 2, 'no slug is a usage error');
  const bad = start(dir, 'Feat_X');
  assert.equal(bad.code, 1);
  assert.match(bad.json.reason, /kebab-case/);
  const missing = start(dir, 'feat-x', 'work/briefs/nope.md');
  assert.equal(missing.code, 1);
  assert.match(missing.json.reason, /brief/);
  const noBrief = start(dir, 'feat-x', null);
  assert.equal(noBrief.code, 1, 'a new build needs --brief');
  fs.writeFileSync(path.join(dir, 'src/a.js'), 'exports.a = 2;\n');
  const dirty = start(dir);
  assert.equal(dirty.code, 1);
  assert.match(dirty.json.reason, /src\/a\.js/);
  assert.equal(git(dir, 'rev-parse', '--abbrev-ref', 'HEAD'), 'main', 'nothing switched');
  assert.equal(fs.existsSync(statePath(dir)), false, 'no state written');
});

test('build start: creates build/<slug> from HEAD, switches to it, writes state; a second start resumes', () => {
  const dir = setup();
  const head = git(dir, 'rev-parse', 'HEAD');
  const r = start(dir);
  assert.equal(r.code, 0, r.stdout);
  assert.equal(r.json.resumed, false);
  assert.equal(git(dir, 'rev-parse', '--abbrev-ref', 'HEAD'), 'build/feat-x');
  const st = readState(dir);
  assert.deepEqual({ ...st, started: null }, {
    slug: 'feat-x', brief: 'work/briefs/feat-x.md', branch: 'build/feat-x', base: head, started: null,
    integrated: [], fixed: null, shipped: null, stopped: null,
  });
  assert.ok(Date.parse(st.started) > 0);
  const again = start(dir, 'feat-x', null);
  assert.equal(again.code, 0, again.stdout);
  assert.equal(again.json.resumed, true);
  assert.deepEqual(again.json.state, st);
  // Back on main: start switches back to the build branch.
  git(dir, 'checkout', '-q', 'main');
  const back = start(dir);
  assert.equal(back.code, 0, back.stdout);
  assert.equal(back.json.resumed, true);
  assert.equal(git(dir, 'rev-parse', '--abbrev-ref', 'HEAD'), 'build/feat-x');
});

test('build start: refuses when the build branch is checked out in another worktree', () => {
  const dir = setup();
  assert.equal(start(dir).code, 0);
  git(dir, 'checkout', '-q', 'main');
  const wt = path.join(dir, '.claude/worktrees/elsewhere');
  git(dir, 'worktree', 'add', '-q', wt, 'build/feat-x');
  const r = start(dir);
  assert.equal(r.code, 1);
  assert.match(r.json.reason, /checked out in another worktree/);
  assert.equal(git(dir, 'rev-parse', '--abbrev-ref', 'HEAD'), 'main');
});

test('build start: refuses a new build when build/<slug> already exists without build state', () => {
  const dir = setup();
  git(dir, 'branch', 'build/feat-x');
  const r = start(dir);
  assert.equal(r.code, 1);
  assert.match(r.json.reason, /already exists/);
});

// ------------------------------------------------------------------ status

test('build status: an unknown build is refused; the slug is required', () => {
  const dir = setup();
  assert.equal(cli(dir, ['build', 'status']).code, 2);
  const r = status(dir, 'nope');
  assert.equal(r.code, 1);
  assert.match(r.json.reason, /sir build start/);
});

test('build status: next runs plan → do (dependency order) → review → fix → ship → ready → done', () => {
  const dir = setup();
  assert.equal(start(dir).code, 0);
  const s0 = status(dir);
  assert.equal(s0.code, 0, s0.stdout);
  assert.equal(s0.json.next, 'plan');
  assert.equal(s0.json.detail, 'spec');
  for (const k of ['next', 'detail', 'plan', 'tasks', 'review', 'budget', 'stopped', 'assumptions']) assert.ok(k in s0.json, `status has ${k}`);
  planned(dir);

  let s = status(dir).json;
  assert.equal(s.next, 'do');
  assert.equal(s.detail, 'DEMO-001');
  assert.deepEqual(s.tasks.map((t) => [t.id, t.integrated]), [['DEMO-001', false], ['DEMO-002', false]]);

  // A commit that is not on the build branch is not integrated.
  const { sha: one } = taskCommit(dir, 'DEMO-001', 'src/a.js', 'exports.a = 1;\nexports.first = () => 1;\n');
  s = status(dir).json;
  assert.equal(s.detail, 'DEMO-001', 'committed but not integrated');
  assert.equal(s.tasks[0].commit, one);
  assert.equal(cli(dir, ['build', 'integrate', 'feat-x', 'DEMO-001']).code, 0);
  s = status(dir).json;
  assert.equal(s.next, 'do');
  assert.equal(s.detail, 'DEMO-002', 'the next task whose dependencies are integrated');
  assert.equal(s.tasks[0].integrated, true);
  assert.equal(s.tasks[0].step, 'done');

  taskCommit(dir, 'DEMO-002', 'src/b.js', 'exports.second = () => 2;\n');
  assert.equal(cli(dir, ['build', 'integrate', 'feat-x', 'DEMO-002']).code, 0);
  s = status(dir).json;
  assert.equal(s.next, 'review');
  assert.equal(s.review, null);

  // A review of a commit already on main does not count; one of the branch head does.
  reviewRun(dir, '20260101-000000', git(dir, 'rev-parse', 'main'), []);
  assert.equal(status(dir).json.next, 'review', 'a review of main is not a review of this branch');
  const head = git(dir, 'rev-parse', 'HEAD');
  reviewRun(dir, '20260102-000000', head, [
    { id: 'F-correctness-1', severity: 'medium', title: 'medium one' },
    { id: 'F-correctness-2', severity: 'low', title: 'low one' },
    { id: 'F-correctness-3', severity: 'high', title: 'high one' },
  ]);
  s = status(dir).json;
  assert.equal(s.next, 'fix');
  assert.equal(s.review.run_id, '20260102-000000');
  assert.equal(s.review.head, head);
  assert.equal(s.review.at_fix_min, 2, 'medium and above (build.fix_min default)');
  assert.match(s.detail, /^20260102-000000: 2 upheld finding\(s\) at medium or above$/);

  // A fix commit on the branch keeps the review reachable.
  fs.writeFileSync(path.join(dir, 'src/b.js'), 'exports.second = () => 2; // fixed\n');
  git(dir, 'commit', '-q', '-m', 'fix F-correctness-1', '--', 'src/b.js');
  assert.equal(status(dir).json.next, 'fix');
  assert.equal(cli(dir, ['build', 'mark', 'feat-x', 'fixed', '--json', jsonFile({ review_run: '20260101-000000', fixed: [], filed: [] })]).code, 0);
  assert.equal(status(dir).json.next, 'fix', 'fixed for another run is not fixed for this one');
  assert.equal(cli(dir, ['build', 'mark', 'feat-x', 'fixed', '--json', jsonFile({ review_run: '20260102-000000', fixed: ['F-correctness-1', 'F-correctness-3'], filed: ['DEMO-003'] })]).code, 0);
  s = status(dir).json;
  assert.equal(s.next, 'ship');
  // The /sir:build report names the fixes and filed tasks, also from a later session: status carries them.
  assert.deepEqual(s.fixed, { review_run: '20260102-000000', fixed: ['F-correctness-1', 'F-correctness-3'], filed: ['DEMO-003'] });

  assert.equal(cli(dir, ['build', 'mark', 'feat-x', 'shipped', '--json', jsonFile({ pr: 7, url: 'https://github.com/o/r/pull/7' })]).code, 0);
  s = status(dir).json;
  assert.equal(s.next, 'ready');
  assert.match(s.detail, /no sir ship ready result/);

  const shipDir = path.join(dir, '.sir/runs/ship/build__feat-x');
  fs.mkdirSync(shipDir, { recursive: true });
  fs.writeFileSync(path.join(shipDir, 'ready.json'), JSON.stringify({ ok: false, exit: 1, branch: 'build/feat-x' }));
  s = status(dir).json;
  assert.equal(s.next, 'ready');
  assert.match(s.detail, /exited 1/);
  fs.writeFileSync(path.join(shipDir, 'ready.json'), JSON.stringify({ ok: true, exit: 0, branch: 'build/feat-x' }));
  s = status(dir).json;
  assert.equal(s.next, 'done');
  assert.equal(s.detail, null);

  // build.fix_min from config changes the count.
  const cfg = path.join(dir, '.sir/config.yaml');
  fs.appendFileSync(cfg, 'build:\n  fix_min: low\n');
  assert.equal(status(dir).json.review.at_fix_min, 3);
  assert.equal(status(dir).json.review.fix_min, 'low');
});

test('build status: plan detail follows plan status (spec, plan, tasks)', () => {
  const dir = setup();
  start(dir);
  cli(dir, ['plan', 'new', 'feature', 'feat-x']);
  const d = path.join(dir, 'work/specs/feat-x');
  fs.writeFileSync(path.join(d, 'spec.md'), SPEC);
  cli(dir, ['plan', 'approve', 'feat-x', 'spec']);
  assert.equal(status(dir).json.detail, 'plan');
  fs.writeFileSync(path.join(d, 'plan.md'), '# plan\n\nDo it.\n');
  cli(dir, ['plan', 'approve', 'feat-x', 'plan']);
  const s = status(dir).json;
  assert.equal(s.next, 'plan');
  assert.equal(s.detail, 'tasks');
  assert.equal(s.plan.next, 'tasks');
});

// ------------------------------------------------------------------ stop, resume

test('build stop / resume: stopped comes first in status; resume clears it', () => {
  const dir = setup();
  start(dir);
  assert.equal(cli(dir, ['build', 'stop', 'feat-x']).code, 2, '--reason is required');
  const r = cli(dir, ['build', 'stop', 'feat-x', '--reason', 'question without a recommendation', '--stage', 'do']);
  assert.equal(r.code, 0, r.stdout);
  const st = readState(dir).stopped;
  assert.equal(st.reason, 'question without a recommendation');
  assert.equal(st.stage, 'do');
  assert.ok(Date.parse(st.at) > 0);
  const s = status(dir).json;
  assert.equal(s.next, 'stopped');
  assert.equal(s.detail, 'question without a recommendation');
  assert.deepEqual(s.stopped, st);
  const res = cli(dir, ['build', 'resume', 'feat-x']);
  assert.equal(res.code, 0, res.stdout);
  assert.equal(res.json.resumed, true);
  assert.equal(readState(dir).stopped, null);
  assert.equal(status(dir).json.next, 'plan');
  assert.equal(cli(dir, ['build', 'resume', 'feat-x']).json.resumed, false, 'resume is idempotent');
  assert.equal(cli(dir, ['build', 'stop', 'feat-x', '--reason', 'x']).code, 0);
  assert.equal(readState(dir).stopped.stage, null, 'no --stage: stage is null');
});

// ------------------------------------------------------------------ assume

test('build assume: appends entries to assumptions.md with a header; refuses missing fields', () => {
  const dir = setup();
  start(dir);
  const file = path.join(dir, 'work/specs/feat-x/assumptions.md');
  assert.equal(cli(dir, ['build', 'assume', 'feat-x']).code, 2, '--json is required');
  const bad = cli(dir, ['build', 'assume', 'feat-x', '--json', jsonFile({ stage: 'do', question: 'Which file?', answer: 'src/a.js' })]);
  assert.equal(bad.code, 1);
  assert.match(bad.json.reason, /why/);
  assert.equal(fs.existsSync(file), false);
  const one = cli(dir, ['build', 'assume', 'feat-x', '--json', jsonFile({ stage: 'plan', question: 'Sync or async?', answer: 'Sync', why: 'Every caller is sync.' })]);
  assert.equal(one.code, 0, one.stdout);
  assert.equal(one.json.count, 1);
  const two = cli(dir, ['build', 'assume', 'feat-x', '--json', jsonFile({ stage: 'do', question: 'Split the file?\nIt is long.', answer: 'No', why: 'Out of scope.' })]);
  assert.equal(two.json.count, 2);
  const text = fs.readFileSync(file, 'utf8');
  assert.equal((text.match(/^# Assumptions/gm) || []).length, 1, 'one header');
  assert.match(text, /Sync or async\?/);
  assert.match(text, /Split the file\? It is long\./, 'a value stays on one line');
  const a = build.assumptions({ workDir: path.join(dir, 'work'), root: dir }, 'feat-x');
  assert.deepEqual(a.entries.map((e) => [e.stage, e.question, e.answer, e.why]), [
    ['plan', 'Sync or async?', 'Sync', 'Every caller is sync.'],
    ['do', 'Split the file? It is long.', 'No', 'Out of scope.'],
  ]);
  const s = status(dir).json;
  assert.equal(s.assumptions.count, 2);
  assert.equal(s.assumptions.file, 'work/specs/feat-x/assumptions.md');
  assert.equal(cli(dir, ['build', 'assume', 'nope', '--json', jsonFile({ stage: 'do', question: 'q?', answer: 'a', why: 'w' })]).code, 1, 'no build, no assumption');
});

// ------------------------------------------------------------------ mark

test('build mark: fixed and shipped write state; bad input is refused; an unknown kind is a usage error', () => {
  const dir = setup();
  start(dir);
  assert.equal(cli(dir, ['build', 'mark', 'feat-x', 'merged', '--json', jsonFile({})]).code, 2);
  assert.equal(cli(dir, ['build', 'mark', 'feat-x', 'fixed']).code, 2, '--json is required');
  assert.equal(cli(dir, ['build', 'mark', 'feat-x', 'fixed', '--json', jsonFile({ review_run: 'r1', fixed: 'F-1' })]).code, 1);
  assert.equal(cli(dir, ['build', 'mark', 'feat-x', 'fixed', '--json', jsonFile({ fixed: [], filed: [] })]).code, 1);
  assert.equal(cli(dir, ['build', 'mark', 'feat-x', 'shipped', '--json', jsonFile({ pr: 'seven', url: 'u' })]).code, 1);
  assert.equal(cli(dir, ['build', 'mark', 'feat-x', 'shipped', '--json', jsonFile({ pr: 7 })]).code, 1);
  assert.equal(readState(dir).fixed, null);
  assert.equal(readState(dir).shipped, null);
  assert.equal(cli(dir, ['build', 'mark', 'feat-x', 'fixed', '--json', jsonFile({ review_run: 'r1', fixed: ['F-1'], filed: ['DEMO-009'] })]).code, 0);
  assert.deepEqual(readState(dir).fixed, { review_run: 'r1', fixed: ['F-1'], filed: ['DEMO-009'] });
  assert.equal(cli(dir, ['build', 'mark', 'feat-x', 'shipped', '--json', jsonFile({ pr: 7, url: 'https://github.com/o/r/pull/7' })]).code, 0);
  assert.deepEqual(readState(dir).shipped, { pr: 7, url: 'https://github.com/o/r/pull/7' });
});

// ------------------------------------------------------------------ budget

test('build budget: counts trace rows since the build started; tokens are the last stop total per session', () => {
  const dir = setup();
  start(dir);
  const started = readState(dir).started;
  const before = new Date(Date.parse(started) - 60e3).toISOString();
  const after = (s) => new Date(Date.parse(started) + s * 1000).toISOString();
  const rows = [
    { ts: before, session: 's0', event: 'tool' },
    { ts: before, session: 's0', event: 'stop', tokens: { total: 999999 } },
    { ts: after(1), session: 's1', event: 'tool' },
    { ts: after(2), session: 's1', event: 'tool_failure' },
    { ts: after(3), session: 's1', event: 'subagent_stop' },
    { ts: after(4), session: 's1', event: 'stop', tokens: { total: 1000 } },
    { ts: after(5), session: 's1', event: 'tool' },
    { ts: after(6), session: 's1', event: 'stop', tokens: { total: 1500 } },
    { ts: after(7), session: 's2', event: 'stop', tokens: { total: 200 } },
    { ts: after(8), session: 's2', event: 'stop', tokens: null },
  ];
  fs.writeFileSync(path.join(dir, '.sir/runs/traces.jsonl'), rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
  let b = cli(dir, ['build', 'budget', 'feat-x']);
  assert.equal(b.code, 0, b.stdout);
  assert.deepEqual(b.json, { used: { tool_calls: 3, tokens: 1700, subagent_tokens: 0, usd: 0 }, limits: { max_tool_calls: null, max_tokens: null, max_usd: null }, exceeded: false, over: [], carried_in: { tokens: 0, usd: 0 } });
  fs.appendFileSync(path.join(dir, '.sir/config.yaml'), 'build:\n  budget:\n    max_tool_calls: 3\n    max_tokens: 1000\n');
  b = cli(dir, ['build', 'budget', 'feat-x']).json;
  assert.equal(b.exceeded, true);
  assert.deepEqual(b.over, ['max_tokens'], 'at the cap is not over it');
  const s = status(dir).json;
  assert.equal(s.next, 'stopped', 'an exceeded budget stops the build');
  assert.match(s.detail, /max_tokens/);
  assert.equal(readState(dir).stopped, null, 'reported, not written');
  assert.deepEqual(s.budget, b);
});

test('build budget: help says subagent transcripts are included', () => {
  const help = cli(setup(), []).stdout;
  const line = help.split('\n').find((l) => /^ {2}build budget\s/.test(l));
  assert.ok(line, 'build budget is listed');
  assert.match(line, /subagent transcripts included/i);
  for (const c of ['start', 'status', 'assume', 'mark', 'stop', 'resume', 'budget', 'integrate']) assert.match(help, new RegExp(`^ {2}build ${c}\\s`, 'm'), `build ${c}`);
});

// ------------------------------------------------------------------ integrate

test('build integrate: needs the build branch checked out and a recorded commit; fast-forwards; idempotent', () => {
  const dir = setup();
  start(dir);
  planned(dir);
  assert.equal(cli(dir, ['build', 'integrate', 'feat-x']).code, 2, 'the task id is required');
  const none = cli(dir, ['build', 'integrate', 'feat-x', 'DEMO-001']);
  assert.equal(none.code, 1);
  assert.match(none.json.reason, /no commit/);
  const { sha } = taskCommit(dir, 'DEMO-001', 'src/a.js', 'exports.a = 1;\nexports.first = () => 1;\n');
  git(dir, 'checkout', '-q', 'main');
  const off = cli(dir, ['build', 'integrate', 'feat-x', 'DEMO-001']);
  assert.equal(off.code, 1);
  assert.match(off.json.reason, /build\/feat-x/);
  git(dir, 'checkout', '-q', 'build/feat-x');
  const r = cli(dir, ['build', 'integrate', 'feat-x', 'DEMO-001']);
  assert.equal(r.code, 0, r.stdout);
  assert.equal(git(dir, 'rev-parse', 'HEAD'), sha, 'fast-forwarded to the task commit');
  assert.deepEqual(readState(dir).integrated, ['DEMO-001']);
  const again = cli(dir, ['build', 'integrate', 'feat-x', 'DEMO-001']);
  assert.equal(again.code, 0, again.stdout);
  assert.equal(again.json.already, true);
  assert.deepEqual(readState(dir).integrated, ['DEMO-001'], 'listed once');
});

test('build integrate: a task commit that no longer fast-forwards is cherry-picked onto the build branch', () => {
  const dir = setup();
  start(dir);
  planned(dir);
  taskCommit(dir, 'DEMO-001', 'src/a.js', 'exports.a = 1;\nexports.first = () => 1;\n');
  // The build branch moved on meanwhile: the task commit no longer fast-forwards.
  fs.writeFileSync(path.join(dir, 'src/c.js'), 'exports.c = 3;\n');
  git(dir, 'add', 'src/c.js');
  git(dir, 'commit', '-q', '-m', 'other');
  const head = git(dir, 'rev-parse', 'HEAD');
  const r = cli(dir, ['build', 'integrate', 'feat-x', 'DEMO-001']);
  assert.equal(r.code, 0, r.stdout);
  assert.equal(r.json.mode, 'cherry-pick');
  assert.equal(git(dir, 'rev-parse', 'HEAD~1'), head, 'one commit on top of the moved branch, never a merge');
  assert.equal(r.json.reverify, true, 'verified on another tree: it waits for its criteria to pass again here');
  assert.deepEqual(readState(dir).integrated, []);
});

// ------------------------------------------------------------------ config

test('config: the build block has defaults and is validated', () => {
  const dir = setup();
  assert.equal(cli(dir, ['config', 'get', 'build.version']).json.value, 'keep');
  assert.equal(cli(dir, ['config', 'get', 'build.fix_min']).json.value, 'medium');
  assert.equal(cli(dir, ['config', 'get', 'build.on_pre_existing']).json.value, 'continue');
  assert.equal(cli(dir, ['config', 'get', 'build.budget.max_tool_calls']).json.value, null);
  assert.equal(cli(dir, ['config', 'get', 'build.budget.max_tokens']).json.value, null);
  const cfg = path.join(dir, '.sir/config.yaml');
  const base = fs.readFileSync(cfg, 'utf8');
  fs.writeFileSync(cfg, `${base}build:\n  version: minor\n  fix_min: high\n  on_pre_existing: stop\n  budget:\n    max_tool_calls: 500\n    max_tokens: null\n`);
  assert.equal(cli(dir, ['config', 'validate']).code, 0);
  for (const bad of ['build:\n  fix_min: urgent\n', 'build:\n  version: bump\n', 'build:\n  on_pre_existing: ignore\n', 'build:\n  budget:\n    max_tokens: lots\n', 'build:\n  colour: red\n']) {
    fs.writeFileSync(cfg, base + bad);
    assert.notEqual(cli(dir, ['config', 'validate']).code, 0, bad);
  }
});

// ------------------------------------------------------------------ ship on a build branch

test('ship plan and ship prepare work on a build branch whose task branches are already ancestors; the PR body lists the assumptions', () => {
  const dir = setup();
  const remote = path.join(tmpdir(), 'origin.git');
  git(path.dirname(remote), 'init', '-q', '--bare', '-b', 'main', remote);
  git(dir, 'remote', 'add', 'origin', remote);
  git(dir, 'push', '-q', '-u', 'origin', 'main');
  start(dir);
  planned(dir);
  const { wt } = taskCommit(dir, 'DEMO-001', 'src/a.js', 'exports.a = 1;\nexports.first = () => 1;\n');
  assert.equal(cli(dir, ['build', 'integrate', 'feat-x', 'DEMO-001']).code, 0);
  cli(dir, ['task', 'done', 'DEMO-001']);
  cli(dir, ['build', 'assume', 'feat-x', '--json', jsonFile({ stage: 'do', question: 'Name it first or one?', answer: 'first', why: 'The spec says first().' })]);

  const sp = cli(dir, ['ship', 'plan', '--no-bump'], undefined, ghEnv());
  assert.equal(sp.code, 0, sp.stdout);
  assert.equal(sp.json.branch, 'build/feat-x', 'the build branch is the ship branch');
  assert.deepEqual(sp.json.tasks.map((t) => [t.id, t.worktree, t.branch]), [['DEMO-001', wt, 'worktree-demo-001']]);
  const prep = cli(dir, ['ship', 'prepare', '--no-bump'], undefined, ghEnv());
  assert.equal(prep.code, 0, prep.stdout);
  assert.deepEqual(prep.json.merged, [], 'nothing to merge');
  assert.ok(prep.json.steps.includes('DEMO-001 already integrated on this branch: worktree-demo-001 not merged again'), prep.json.steps.join('\n'));
  assert.equal(git(dir, 'rev-parse', '--abbrev-ref', 'HEAD'), 'build/feat-x');
  assert.ok(prep.json.staged.includes('work/specs/feat-x/assumptions.md'), 'assumptions are committed with the branch');
  const body = fs.readFileSync(path.join(dir, prep.json.pr_body_file), 'utf8');
  assert.match(body, /\n## Assumptions\n/);
  assert.match(body, /Name it first or one\?/);
  assert.match(body, /first/);
  assert.ok(body.indexOf('## Assumptions') < body.indexOf('## Evidence'));
});

test('ship prepare: no Assumptions section off a build branch or without the file', () => {
  const dir = setup();
  const remote = path.join(tmpdir(), 'origin.git');
  git(path.dirname(remote), 'init', '-q', '--bare', '-b', 'main', remote);
  git(dir, 'remote', 'add', 'origin', remote);
  start(dir);
  const prep = cli(dir, ['ship', 'prepare', '--no-bump'], undefined, ghEnv());
  assert.equal(prep.code, 0, prep.stdout);
  assert.doesNotMatch(fs.readFileSync(path.join(dir, prep.json.pr_body_file), 'utf8'), /## Assumptions/, 'a build with no assumptions file');
});

test('lib/build NEXT lists every value status can return', () => {
  assert.deepEqual(build.NEXT, ['stopped', 'sync', 'plan', 'do', 'review', 'fix', 'ship', 'ready', 'done']);
});

// G12: a hands-off build must not run without sir's hooks (policy gate, done-gate, return validator).
// The SessionStart hook traces a session_start row for the session; without one, the hooks are not loaded.
function traceSessionStart(dir, session) {
  const f = path.join(dir, '.sir/runs/traces.jsonl');
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.appendFileSync(f, JSON.stringify({ ts: new Date().toISOString(), session, event: 'session_start' }) + '\n');
}

test('build start --session refuses when sir\'s hooks never traced that session, and creates no branch', () => {
  const dir = setup();
  traceSessionStart(dir, 'other-session');
  const r = cli(dir, ['build', 'start', 'feat-x', '--brief', 'work/briefs/feat-x.md', '--session', 'sess-1']);
  assert.equal(r.code, 1, r.stdout);
  assert.equal(r.json.ok, false);
  assert.match(r.json.reason, /hooks/i);
  assert.match(r.json.reason, /sess-1/);
  assert.equal(String(git(dir, 'branch', '--list', 'build/feat-x')).trim(), '', 'no build branch');
  assert.ok(!fs.existsSync(statePath(dir)), 'no build state');
});

test('build start --session starts once the SessionStart hook traced that session; resume checks the new session too', () => {
  const dir = setup();
  traceSessionStart(dir, 'sess-1');
  const r = cli(dir, ['build', 'start', 'feat-x', '--brief', 'work/briefs/feat-x.md', '--session', 'sess-1']);
  assert.equal(r.code, 0, r.stdout);
  assert.equal(r.json.resumed, false);
  const again = cli(dir, ['build', 'start', 'feat-x', '--session', 'sess-2']);
  assert.equal(again.code, 1, again.stdout);
  assert.match(again.json.reason, /sess-2/);
  traceSessionStart(dir, 'sess-2');
  assert.equal(cli(dir, ['build', 'start', 'feat-x', '--session', 'sess-2']).json.resumed, true);
});

test('/sir:build passes its session to build start, so the hook check always runs', () => {
  const body = fs.readFileSync(path.join(__dirname, '..', 'skills/build/SKILL.md'), 'utf8');
  const step0 = body.slice(body.indexOf('## Step 0'), body.indexOf('## Step 1'));
  for (const m of step0.matchAll(/`sir build start [^`]*`/g)) assert.match(m[0], /--session \$\{CLAUDE_SESSION_ID\}/, m[0]);
  assert.ok([...step0.matchAll(/`sir build start [^`]*`/g)].length >= 2, 'both forms (brief path and slug) are shown');
});

// GAPS.md G4: a build that ends reports what the retro found since it started; one still running does not.
test('build status: a stopped or done build carries lessons from retro signals since it started', () => {
  const dir = setup();
  start(dir);
  assert.equal(status(dir).json.lessons, null, 'not while the build runs');
  const runs = path.join(dir, '.sir', 'runs');
  const now = new Date(Date.now() + 1000).toISOString();
  const old = '2020-01-01T00:00:00.000Z';
  fs.writeFileSync(path.join(runs, 'policy-decisions.jsonl'), [
    { ts: now, rule: 'rm-recursive', decision: 'deny', input: 'rm -rf src' },
    { ts: now, rule: 'rm-recursive', decision: 'deny', input: 'rm -rf lib' },
    { ts: old, rule: 'git-push-force', decision: 'deny', input: 'git push -f' },
    { ts: old, rule: 'git-push-force', decision: 'deny', input: 'git push -f' },
  ].map((r) => JSON.stringify(r)).join('\n') + '\n');
  cli(dir, ['build', 'stop', 'feat-x', '--reason', 'x', '--stage', 'do']);
  const l = status(dir).json.lessons;
  assert.equal(l.count, 1, 'only signals since the build started');
  assert.deepEqual(l.top, [{ id: 'policy:rm-recursive', class: 'unsafe-action', count: 2 }]);
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'skills', 'build', 'SKILL.md'), 'utf8'), /Lessons: <lessons\.count> retro candidate/);
});
