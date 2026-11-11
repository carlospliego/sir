'use strict';
// A build over a subset of a planned feature's tasks (`sir build start <build> --feature <f> --tasks A..B`), and
// a task shipped outside a build (plain /sir:do + sir ship) counted as integrated, so no build runs it again.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { initRepo, cli, git, tmpdir } = require('./helpers');

const SPEC = `# Chain — spec

## User stories
### US-1 — Three steps
As a caller, I want three steps, so that they chain.

Acceptance criteria:
- AC-1.1: one() returns 1
- AC-1.2: two() returns 2
- AC-1.3: three() returns 3
`;
const t = (n, deps) => ({ id: `T-0${n}`, title: `Step ${n}`, goal: `Export step${n}() from src/a.js.`, story_refs: ['US-1'], covers: [`AC-1.${n}`], acceptance_criteria: [`step${n}() returns ${n}`], depends_on: deps, complexity: 'S' });
const TASKS = { feature: 'chain', spec: 'spec.md', tasks: [t(1, []), t(2, ['T-01']), t(3, ['T-02'])] };

const jsonFile = (obj) => { const f = path.join(tmpdir('subset-in-'), 'in.json'); fs.writeFileSync(f, JSON.stringify(obj)); return f; };

// A repo with feature `chain` planned and imported as DEMO-001..003 (a strict chain), on main.
function planned() {
  const dir = initRepo({ 'src/a.js': 'exports.a = 1;\n' });
  fs.writeFileSync(path.join(dir, '.gitignore'), '.sir/runs/\n');
  assert.equal(cli(dir, ['plan', 'new', 'feature', 'chain']).code, 0);
  const d = path.join(dir, 'work/specs/chain');
  fs.writeFileSync(path.join(d, 'spec.md'), SPEC);
  assert.equal(cli(dir, ['plan', 'approve', 'chain', 'spec']).code, 0);
  fs.writeFileSync(path.join(d, 'plan.md'), '# Chain — plan\n\nAdd three functions to src/a.js.\n');
  assert.equal(cli(dir, ['plan', 'approve', 'chain', 'plan']).code, 0);
  fs.writeFileSync(path.join(d, 'tasks.json'), JSON.stringify(TASKS, null, 2));
  const imp = cli(dir, ['plan', 'import', 'chain']);
  assert.equal(imp.code, 0, imp.stdout);
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'plan chain');
  return dir;
}

// DEMO-<n> done outside any build: verified receipt, run state done (no commit recorded, as plain /sir:do + sir
// ship leaves it), and its `<ID>: <title>` commit on main.
function shippedOutside(dir, id) {
  fs.mkdirSync(path.join(dir, '.sir/runs/receipts'), { recursive: true });
  fs.writeFileSync(path.join(dir, '.sir/runs/receipts', `${id}.json`), JSON.stringify({ task_id: id, created: new Date().toISOString(), status: 'verified', cost: { usd: 1 } }));
  assert.equal(cli(dir, ['task', 'state', id, '--json', jsonFile({ step: 'done' })]).code, 0);
  fs.appendFileSync(path.join(dir, 'src/a.js'), `// ${id}\n`);
  git(dir, 'add', 'src/a.js');
  git(dir, 'commit', '-q', '-m', `${id}: Step`);
}

const start = (dir, ...a) => cli(dir, ['build', 'start', ...a]);
const status = (dir, slug) => cli(dir, ['build', 'status', slug]).json;

test('subset build: --feature and --tasks (a range) build only those tasks, on build/<build-slug>, with the feature\'s plan counted done', () => {
  const dir = planned();
  shippedOutside(dir, 'DEMO-001');
  const r = start(dir, 'chain-b', '--feature', 'chain', '--tasks', 'DEMO-002..DEMO-003');
  assert.equal(r.code, 0, r.stdout);
  assert.equal(r.json.branch, 'build/chain-b');
  assert.equal(r.json.state.feature, 'chain');
  assert.deepEqual(r.json.state.tasks, ['DEMO-002', 'DEMO-003']);
  const s = status(dir, 'chain-b');
  assert.equal(s.next, 'do');
  assert.equal(s.detail, 'DEMO-002');
  assert.deepEqual(s.tasks.map((x) => x.id), ['DEMO-002', 'DEMO-003'], 'only the listed tasks');
  assert.equal(s.plan.next, 'done');
  // A short range and a list name the same tasks.
  for (const spec of ['DEMO-002..003', 'DEMO-002,DEMO-003']) {
    const d2 = planned();
    shippedOutside(d2, 'DEMO-001');
    assert.deepEqual(start(d2, 'chain-b', '--feature', 'chain', '--tasks', spec).json.state.tasks, ['DEMO-002', 'DEMO-003'], spec);
  }
});

test('subset build: refuses an unplanned feature, an id outside the feature, --tasks without --feature, and a dependency outside the list that is not on the base branch', () => {
  const dir = planned();
  assert.match(start(dir, 'chain-x', '--feature', 'nope', '--tasks', 'DEMO-001').json.reason, /feature "nope"/);
  assert.match(start(dir, 'chain-x', '--feature', 'chain', '--tasks', 'DEMO-001,DEMO-009').json.reason, /DEMO-009 is not a task of feature chain/);
  assert.match(start(dir, 'chain-x', '--tasks', 'DEMO-001').json.reason, /--tasks needs --feature/);
  const dep = start(dir, 'chain-b', '--feature', 'chain', '--tasks', 'DEMO-002..DEMO-003');
  assert.equal(dep.code, 1);
  assert.match(dep.json.reason, /DEMO-002 depends on DEMO-001, which is not in the list and not integrated/);
  assert.equal(git(dir, 'rev-parse', '--abbrev-ref', 'HEAD'), 'main', 'a refused start leaves the checkout alone');
  assert.equal(start(dir, 'chain-a', '--feature', 'chain', '--tasks', 'DEMO-001').code, 0, 'a list with no outside dependency starts');
  // Imported, but planned without sir's gates: say which approvals to record, never skip them.
  const raw = planned();
  fs.rmSync(path.join(raw, 'work/specs/chain/approvals.json'));
  const r = start(raw, 'chain-a', '--feature', 'chain', '--tasks', 'DEMO-001');
  assert.equal(r.code, 1);
  assert.match(r.json.reason, /no recorded approval of its spec and plan[\s\S]*sir plan approve chain spec then sir plan approve chain plan/);
});

test('subset build: assumptions go to the build\'s own file in the feature\'s spec dir', () => {
  const dir = planned();
  assert.equal(start(dir, 'chain-a', '--feature', 'chain', '--tasks', 'DEMO-001..DEMO-002').code, 0);
  const a = cli(dir, ['build', 'assume', 'chain-a', '--json', jsonFile({ stage: 'do', question: 'q?', answer: 'a', why: 'w' })]);
  assert.equal(a.code, 0, a.stdout);
  assert.equal(a.json.file, 'work/specs/chain/assumptions-chain-a.md');
  assert.equal(status(dir, 'chain-a').assumptions.count, 1);
});

test('a task shipped outside a build (verified, done, its <ID>: commit on the branch) counts as integrated; done without that commit does not', () => {
  const dir = planned();
  shippedOutside(dir, 'DEMO-001');
  // DEMO-002: done and verified, but its change never reached main.
  fs.writeFileSync(path.join(dir, '.sir/runs/receipts/DEMO-002.json'), JSON.stringify({ task_id: 'DEMO-002', status: 'verified', created: new Date().toISOString() }));
  assert.equal(cli(dir, ['task', 'state', 'DEMO-002', '--json', jsonFile({ step: 'done' })]).code, 0);
  assert.equal(start(dir, 'chain', '--brief', 'work/specs/chain/spec.md').code, 0);
  const s = status(dir, 'chain');
  assert.equal(s.tasks.find((x) => x.id === 'DEMO-001').integrated, true);
  assert.equal(s.tasks.find((x) => x.id === 'DEMO-002').integrated, false);
  assert.equal(s.detail, 'DEMO-002', 'the build does not run DEMO-001 again');
});
