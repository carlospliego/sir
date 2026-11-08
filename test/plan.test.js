'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const plan = require('../lib/plan');
const { spawnSync } = require('child_process');
const { initRepo, cli, git } = require('./helpers');

const SPEC = `# Export — spec

## Problem
Accountants re-type invoice data into spreadsheets every month.

## User stories
### US-1 — Export invoices as CSV
As an accountant, I want to download invoices as CSV, so that I can import them into my spreadsheet.

Acceptance criteria:
- AC-1.1: GET /invoices/export.csv returns 200 with text/csv and one row per invoice
- AC-1.2: amounts are formatted with two decimals

### US-2 — Limit export size
As an operator, I want exports capped, so that a single request cannot exhaust memory.

Acceptance criteria:
- AC-2.1: requests for more than 10000 rows return 413
`;

const tasks = (over = {}) => ({
  feature: 'export',
  spec: 'spec.md',
  tasks: [
    { id: 'T-01', title: 'CSV serializer', goal: 'Serialize invoices to CSV rows with fixed columns.', story_refs: ['US-1'], covers: ['AC-1.2'], acceptance_criteria: ['serialize([{amount: 5}]) returns "5.00" in the amount column'], depends_on: [], complexity: 'S' },
    { id: 'T-02', title: 'Export endpoint', goal: 'Expose GET /invoices/export.csv using the serializer.', story_refs: ['US-1'], covers: ['AC-1.1'], acceptance_criteria: ['GET /invoices/export.csv returns 200 with content-type text/csv'], depends_on: ['T-01'], complexity: 'M' },
    { id: 'T-03', title: 'Row cap', goal: 'Reject exports above 10000 rows with HTTP 413.', story_refs: ['US-2'], covers: ['AC-2.1'], acceptance_criteria: ['a request matching 10001 invoices returns 413'], depends_on: ['T-02'], complexity: 'S' },
  ],
  ...over,
});

function setup(t = tasks()) {
  const dir = initRepo();
  const r = cli(dir, ['plan', 'new', 'feature', 'export']);
  assert.equal(r.code, 0, r.stdout);
  const d = path.join(dir, 'work/specs/export');
  fs.writeFileSync(path.join(d, 'spec.md'), SPEC);
  fs.writeFileSync(path.join(d, 'tasks.json'), JSON.stringify(t, null, 2));
  return { dir, d };
}

test('plan new scaffolds without overwriting; rejects bad slugs', () => {
  const dir = initRepo();
  assert.deepEqual(cli(dir, ['plan', 'new', 'feature', 'export']).json.created, ['spec.md', 'plan.md']);
  assert.deepEqual(cli(dir, ['plan', 'new', 'feature', 'export']).json.kept, ['spec.md', 'plan.md']);
  assert.equal(cli(dir, ['plan', 'new', 'initiative', 'billing-v2']).json.created.length, 4);
  assert.match(cli(dir, ['plan', 'new', 'feature', 'Bad Slug']).json.error, /kebab-case/);
});

test('parseSpec reads stories and ACs', () => {
  const s = plan.parseSpec(SPEC);
  assert.deepEqual(s.map((x) => [x.id, x.acs.map((a) => a.id)]), [['US-1', ['AC-1.1', 'AC-1.2']], ['US-2', ['AC-2.1']]]);
});

test('check passes a traceable breakdown', () => {
  const { dir } = setup();
  const r = cli(dir, ['plan', 'check', 'export']);
  assert.equal(r.code, 0, r.stdout);
  assert.deepEqual([r.json.stories, r.json.acs, r.json.tasks], [2, 3, 3]);
});

test('check catches uncovered ACs, unknown refs, cycles, vague ACs, template leftovers', () => {
  const t = tasks();
  t.tasks[2].covers = ['AC-9.9'];
  t.tasks[0].depends_on = ['T-03'];
  t.tasks[1].acceptance_criteria = ['works well'];
  t.tasks[1].story_refs = ['US-7'];
  const { dir, d } = setup(t);
  const r = cli(dir, ['plan', 'check', 'export']);
  assert.equal(r.code, 1);
  const e = r.json.errors.join('\n');
  assert.match(e, /AC-2\.1 \(US-2\) is not covered/);
  assert.match(e, /T-03 covers unknown AC-9\.9/);
  assert.match(e, /T-02 references unknown US-7/);
  assert.match(e, /dependency cycle/);
  assert.match(e, /T-02: AC1: unfalsifiable/);
  fs.writeFileSync(path.join(d, 'spec.md'), fs.readFileSync(path.join(__dirname, '..', 'templates', 'spec.md'), 'utf8'));
  assert.match(cli(dir, ['plan', 'check', 'export']).json.errors.join('\n'), /placeholders/);
});

test('import creates valid contracts in dependency order, maps depends_on, and is idempotent', () => {
  const t = tasks();
  t.tasks = [t.tasks[2], t.tasks[0], t.tasks[1]]; // out of order on purpose
  const { dir, d } = setup(t);
  const r = cli(dir, ['plan', 'import', 'export']);
  assert.equal(r.code, 0, r.stdout);
  assert.deepEqual(r.json.created, [{ task: 'T-01', id: 'DEMO-001' }, { task: 'T-02', id: 'DEMO-002' }, { task: 'T-03', id: 'DEMO-003' }]);
  for (const id of ['DEMO-001', 'DEMO-002', 'DEMO-003']) assert.equal(cli(dir, ['task', 'validate', id]).code, 0, id);
  const show = cli(dir, ['task', 'show', 'DEMO-003']).json;
  assert.deepEqual(show.parsed.depends_on, ['DEMO-002']);
  assert.match(show.parsed.inputs, /work\/specs\/export\/spec\.md` \(AC-2\.1\)/);
  const again = cli(dir, ['plan', 'import', 'export']);
  assert.deepEqual(again.json.created, []);
  assert.equal(again.json.already_imported, 3);
  assert.equal(JSON.parse(fs.readFileSync(path.join(d, 'tasks.json'), 'utf8')).tasks.find((x) => x.id === 'T-03').imported_as, 'DEMO-003');
  const next = cli(dir, ['task', 'next', '3']).json;
  assert.deepEqual(next.pick, ['DEMO-001'], 'only the dependency-free task is ready');
  assert.deepEqual(next.blocked.map((b) => b.id), ['DEMO-002', 'DEMO-003']);
});

test('import refuses when the breakdown fails its check', () => {
  const t = tasks();
  t.tasks.pop();
  const { dir } = setup(t);
  const r = cli(dir, ['plan', 'import', 'export']);
  assert.equal(r.code, 1);
  assert.match(r.json.errors.join(' '), /AC-2\.1/);
  assert.equal(cli(dir, ['task', 'list']).json.length, 0);
});

test('review --spec scopes document reviews to the planning docs', () => {
  const { dir } = setup();
  fs.writeFileSync(path.join(dir, 'work/specs/export/plan.md'), '# plan\n');
  git(dir, 'add', '-A'); git(dir, 'commit', '-q', '-m', 'docs');
  const s = cli(dir, ['review', 'init', 'spec', '--spec', 'export']).json;
  assert.deepEqual(s.scope.list, ['work/specs/export/spec.md']);
  const p = cli(dir, ['review', 'init', 'plan', '--spec', 'export']).json;
  assert.deepEqual(p.scope.list, ['work/specs/export/plan.md', 'work/specs/export/spec.md', 'work/specs/export/tasks.json']);
  assert.match(cli(dir, ['review', 'init', 'spec', '--all']).json.error, /reviews documents/);
});

// Dry run: a resumed /sir:plan found spec.md and plan.md on disk but no record of which gates were
// approved, and had to guess from a log. Gate approvals are recorded next to the plan and committed with it.
test('plan approve records each gate durably under work/specs/<slug>/; plan status reads it back', () => {
  const { dir, d } = setup();
  git(dir, 'add', '-A'); git(dir, 'commit', '-q', '-m', 'plan docs');
  const head = git(dir, 'rev-parse', 'HEAD');
  let st = cli(dir, ['plan', 'status', 'export']);
  assert.equal(st.code, 0, st.stdout);
  assert.equal(st.json.gates.spec.status, 'not_approved');
  assert.equal(st.json.gates.plan.status, 'not_approved');
  assert.equal(st.json.next, 'spec');
  const a = cli(dir, ['plan', 'approve', 'export', 'spec']);
  assert.equal(a.code, 0, a.stdout);
  assert.equal(a.json.file, 'work/specs/export/approvals.json');
  const rec = JSON.parse(fs.readFileSync(path.join(d, 'approvals.json'), 'utf8')).gates.spec;
  assert.equal(rec.gate, 'spec');
  assert.equal(rec.artifact, 'spec.md');
  assert.equal(rec.head, head);
  assert.match(rec.sha256, /^[0-9a-f]{64}$/);
  assert.ok(!Number.isNaN(Date.parse(rec.approved_at)), 'approved_at is a timestamp');
  assert.notEqual(spawnSync('git', ['check-ignore', '-q', 'work/specs/export/approvals.json'], { cwd: dir }).status, 0, 'the record is not gitignored, so it is committed with the plan');
  st = cli(dir, ['plan', 'status', 'export']).json;
  assert.equal(st.gates.spec.status, 'approved');
  assert.equal(st.next, 'plan');
  // A gate's artifact edited after approval is no longer approved.
  fs.appendFileSync(path.join(d, 'spec.md'), '\n## Open questions\n- none\n');
  st = cli(dir, ['plan', 'status', 'export']).json;
  assert.equal(st.gates.spec.status, 'changed_since_approval');
  assert.equal(st.next, 'spec');
  assert.match(cli(dir, ['plan', 'approve', 'export', 'plan']).json.error, /spec/, 'the plan gate needs a current spec approval first');
  assert.equal(cli(dir, ['plan', 'approve', 'export', 'spec']).code, 0, 're-approving the edited spec');
  fs.writeFileSync(path.join(d, 'plan.md'), '# Export — implementation plan\n\n## Approach\nStream rows.\n');
  assert.equal(cli(dir, ['plan', 'approve', 'export', 'plan']).code, 0);
  st = cli(dir, ['plan', 'status', 'export']).json;
  assert.deepEqual([st.gates.spec.status, st.gates.plan.status, st.next], ['approved', 'approved', 'tasks']);
  assert.match(cli(dir, ['plan', 'approve', 'export', 'tasks']).json.error, /spec or plan/);
});

test('plan approve refuses a missing artifact or a spec that is still the template', () => {
  const dir = initRepo();
  cli(dir, ['plan', 'new', 'feature', 'export']);
  assert.match(cli(dir, ['plan', 'approve', 'export', 'spec']).json.error, /placeholders/);
  assert.match(cli(dir, ['plan', 'approve', 'nothing-here', 'spec']).json.error, /spec\.md/);
});

test('plan status reports when HEAD has moved since the plan approval, and whether code changed', () => {
  const { dir, d } = setup();
  fs.writeFileSync(path.join(dir, 'src.js'), 'exports.a = 1;\n');
  git(dir, 'add', '-A'); git(dir, 'commit', '-q', '-m', 'plan docs');
  cli(dir, ['plan', 'approve', 'export', 'spec']);
  cli(dir, ['plan', 'approve', 'export', 'plan']);
  let h = cli(dir, ['plan', 'status', 'export']).json.head;
  assert.deepEqual([h.moved, h.recheck_citations], [false, false]);
  // Committing the approval record (sir state) moves HEAD but cannot stale a citation.
  git(dir, 'add', '-A'); git(dir, 'commit', '-q', '-m', 'approvals');
  h = cli(dir, ['plan', 'status', 'export']).json.head;
  assert.equal(h.moved, true);
  assert.equal(h.commits, 1);
  assert.deepEqual(h.files_changed, []);
  assert.equal(h.recheck_citations, false);
  fs.writeFileSync(path.join(dir, 'src.js'), 'exports.a = 2;\n');
  git(dir, 'commit', '-q', '-am', 'code moved');
  h = cli(dir, ['plan', 'status', 'export']).json.head;
  assert.deepEqual([h.moved, h.commits, h.files_changed, h.recheck_citations], [true, 2, ['src.js'], true]);
  assert.equal(h.approved_at_head, JSON.parse(fs.readFileSync(path.join(d, 'approvals.json'), 'utf8')).gates.plan.head);
});

test('plan status: a plan approved against an older spec is not approved once the spec is revised', () => {
  const { dir, d } = setup();
  cli(dir, ['plan', 'approve', 'export', 'spec']);
  fs.writeFileSync(path.join(d, 'plan.md'), '# Export — implementation plan\n');
  cli(dir, ['plan', 'approve', 'export', 'plan']);
  fs.appendFileSync(path.join(d, 'spec.md'), '\n## Open questions\n- none\n');
  cli(dir, ['plan', 'approve', 'export', 'spec']);
  const st = cli(dir, ['plan', 'status', 'export']).json;
  assert.deepEqual([st.gates.spec.status, st.gates.plan.status, st.next], ['approved', 'changed_since_approval', 'plan']);
});

test('/sir:plan records each gate approval, resumes from plan status, and re-checks citations when HEAD moved', () => {
  const body = fs.readFileSync(path.join(__dirname, '..', 'skills', 'plan', 'SKILL.md'), 'utf8');
  assert.match(body, /`sir plan approve <slug> spec`/, 'the spec gate records its approval');
  assert.match(body, /`sir plan approve <slug> plan`/, 'the plan gate records its approval');
  assert.match(body, /`sir plan status <slug>`/, 'a resume reads the gate record');
  assert.match(body, /recheck_citations/, 'a moved HEAD re-runs the Phase 0 citation check');
  assert.doesNotMatch(body, /resume at the first unapproved phase\)/, 'resume no longer guesses from the files on disk');
});

// ---------------------------------------------------------------- initiative briefs

const ROADMAP = `# Game — roadmap

| Phase | Goal | Features (→ /sir:plan feature <slug>) | Exit criteria | Depends on |
|---|---|---|---|---|
| 1 | Playable skeleton | \`core-loop\` | A level starts and ends | |
| 2 | Progression | level-select, \`scoring\` | Scores persist across launches | 1 |
`;

function initiative(roadmap = ROADMAP) {
  const dir = initRepo({ 'docs/game.md': '# Game\n' });
  assert.equal(cli(dir, ['plan', 'new', 'initiative', 'game']).code, 0);
  fs.writeFileSync(path.join(dir, 'work/initiatives/game/roadmap.md'), roadmap);
  return dir;
}

test('plan briefs: one brief per roadmap feature, in build order, linking the spec, initiative docs and dependencies', () => {
  const dir = initiative();
  const r = cli(dir, ['plan', 'briefs', 'game', '--source', 'docs/game.md']);
  assert.equal(r.code, 0, r.stdout);
  assert.deepEqual(r.json.briefs.map((b) => [b.phase, b.slug, b.status]), [['1', 'core-loop', 'created'], ['2', 'level-select', 'created'], ['2', 'scoring', 'created']]);
  assert.deepEqual(r.json.commands, ['/sir:build work/briefs/core-loop.md', '/sir:build work/briefs/level-select.md', '/sir:build work/briefs/scoring.md']);
  const b = fs.readFileSync(path.join(dir, 'work/briefs/scoring.md'), 'utf8');
  assert.match(b, /Phase 2 of work\/initiatives\/game\/roadmap\.md: Progression/);
  assert.match(b, /Scores persist across launches/);
  assert.match(b, /docs\/game\.md/);
  assert.match(b, /work\/initiatives\/game\/architecture\.md/);
  assert.match(b, /`level-select`/, 'names the other feature in its phase');
  assert.match(b, /`core-loop`/, 'names the builds it depends on');
  assert.deepEqual(r.json.briefs[2].depends_on, ['core-loop']);
});

test('plan briefs: re-running keeps edited briefs', () => {
  const dir = initiative();
  cli(dir, ['plan', 'briefs', 'game']);
  fs.writeFileSync(path.join(dir, 'work/briefs/core-loop.md'), '# edited\n');
  const r = cli(dir, ['plan', 'briefs', 'game']);
  assert.equal(r.code, 0, r.stdout);
  assert.deepEqual(r.json.briefs.map((b) => b.status), ['kept', 'kept', 'kept']);
  assert.equal(fs.readFileSync(path.join(dir, 'work/briefs/core-loop.md'), 'utf8'), '# edited\n');
});

test('plan briefs: refuses an unfilled or inconsistent roadmap and writes nothing', () => {
  const cases = [
    [null, /phase 1 lists no features/],
    [ROADMAP.replace('`scoring`', 'Scoring Screen'), /"Scoring Screen" is not a lowercase kebab-case slug/],
    [ROADMAP.replace('`scoring`', 'core-loop'), /core-loop is listed twice/],
    [ROADMAP.replace(/\| 1 \|\n$/, '| 3 |\n'), /phase 2 depends on phase 3, which is not an earlier phase/],
  ];
  for (const [roadmap, err] of cases) {
    const dir = roadmap ? initiative(roadmap) : (() => { const d = initRepo(); cli(d, ['plan', 'new', 'initiative', 'game']); return d; })();
    const r = cli(dir, ['plan', 'briefs', 'game']);
    assert.equal(r.code, 1, r.stdout);
    assert.match(r.json.errors.join('\n'), err);
    assert.equal(fs.existsSync(path.join(dir, 'work/briefs')), false, 'nothing written');
  }
  const dir = initiative();
  const r = cli(dir, ['plan', 'briefs', 'game', '--source', 'docs/missing.md']);
  assert.equal(r.code, 1);
  assert.match(r.json.errors.join('\n'), /docs\/missing\.md does not exist/);
  assert.match(cli(initRepo(), ['plan', 'briefs', 'nope']).json.errors.join('\n'), /work\/initiatives\/nope\/roadmap\.md is missing/);
});

test('/sir:plan initiative writes the briefs after the roadmap and hands off to /sir:build', () => {
  const body = fs.readFileSync(path.join(__dirname, '..', 'skills', 'plan', 'SKILL.md'), 'utf8');
  const sec = body.slice(body.indexOf('## initiative <slug>'), body.indexOf('## Guardrails'));
  assert.match(sec, /`sir plan briefs <slug>( --source [^`]+)?`/, 'the initiative runs plan briefs');
  assert.match(sec, /\/sir:build work\/briefs\//, 'it hands off each brief to /sir:build');
  assert.match(body, /work\/specs\|initiatives\|briefs\//, 'the write guardrail allows work/briefs');
  const tpl = fs.readFileSync(path.join(__dirname, '..', 'templates', 'initiative-roadmap.md'), 'utf8');
  assert.match(tpl, /work\/briefs\/<slug>\.md/, 'the roadmap template says what the Features column becomes');
});
