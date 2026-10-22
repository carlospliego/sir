'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const plan = require('../lib/plan');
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
