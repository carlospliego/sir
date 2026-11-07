'use strict';
// `sir ship prepare` re-run on its own ship branch adds a task finished after the first prepare: no
// blocker from its own changelog and version edits, no second bump, one changelog section and list.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { initRepo, cli, git, tmpdir, gitEnv } = require('./helpers');

const STUB = path.join(__dirname, 'fixtures', 'gh-stub');
const env = () => ({ ...gitEnv(), PATH: `${STUB}:${process.env.PATH}` });

function repo() {
  const dir = initRepo({
    'package.json': JSON.stringify({ name: 'x', version: '1.2.0' }, null, 2) + '\n',
    'CHANGELOG.md': '# Changelog\n\n## [Unreleased]\n\n### Added\n- something earlier\n\n## [1.2.0] — 2026-01-01\n- old\n',
    'src/math.js': 'exports.add = (a, b) => a + b;\n',
    'src/str.js': 'exports.up = (s) => s.toUpperCase();\n',
  });
  const remote = path.join(tmpdir(), 'origin.git');
  git(path.dirname(remote), 'init', '-q', '--bare', '-b', 'main', remote);
  git(dir, 'remote', 'add', 'origin', remote);
  git(dir, 'push', '-q', '-u', 'origin', 'main');
  return dir;
}

// A verified, done task whose change sits uncommitted in its own worktree, branched from main.
function finishTask(dir, id, title, file, content) {
  cli(dir, ['task', 'add', '--json', JSON.stringify({ title, goal: `${title} in ${file}.`, acceptance_criteria: [`${file} has the change`] })]);
  const base = git(dir, 'rev-parse', 'main');
  const slug = id.toLowerCase();
  const wt = path.join(dir, '.claude', 'worktrees', slug);
  git(dir, 'worktree', 'add', '-q', wt, '-b', `sir/${slug}`, base);
  fs.writeFileSync(path.join(wt, file), content);
  cli(dir, ['task', 'state', id, '--json', JSON.stringify({ step: 'done', worktree: wt, branch: `sir/${slug}`, base_commit: base })]);
  cli(dir, ['verify', 'record', id, '--json', JSON.stringify({ results: [{ index: 1, verdict: 'PASS', method: 'verifier+refuter', refuter: 'confirmed', evidence: 'checked' }] })]);
  cli(dir, ['receipt', 'write', id]);
  cli(dir, ['task', 'done', id]);
}

const count = (text, re) => (text.match(re) || []).length;

for (const committed of [false, true]) {
  test(`prepare re-run on its ship branch (first prepare ${committed ? 'committed' : 'staged, not committed'}): adds the new task, keeps the version, one changelog list`, () => {
    const dir = repo();
    finishTask(dir, 'DEMO-001', 'Add subtract', 'src/math.js', 'exports.add = (a, b) => a + b;\nexports.subtract = (a, b) => a - b;\n');
    const first = cli(dir, ['ship', 'prepare', '--branch', 'ship/both'], undefined, env());
    assert.equal(first.code, 0, first.stdout);
    assert.equal(first.json.version, '1.2.1');
    if (committed) assert.equal(cli(dir, ['ship', 'commit', '--json', '{"message": "release 1.2.1: DEMO-001"}'], undefined, env()).code, 0);

    // A task finished after the first prepare (branched from main, like /sir:do does).
    finishTask(dir, 'DEMO-002', 'Add lower', 'src/str.js', 'exports.up = (s) => s.toUpperCase();\nexports.low = (s) => s.toLowerCase();\n');
    const p = cli(dir, ['ship', 'plan'], undefined, env()).json;
    assert.equal(p.ok, true, `no blocker from the ship's own CHANGELOG.md / package.json: ${JSON.stringify(p.blockers)}`);
    assert.equal(p.branch, 'ship/both');
    assert.equal(p.reprepare, true);
    assert.deepEqual(p.tasks.map((t) => t.id), ['DEMO-002']);
    assert.equal(p.versioning.next, '1.2.1', 'the saved version, not a second bump');

    const again = cli(dir, ['ship', 'prepare'], undefined, env());
    assert.equal(again.code, 0, again.stdout);
    assert.equal(again.json.version, '1.2.1');
    assert.deepEqual(again.json.merged, ['sir/demo-002']);
    assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')).version, '1.2.1', 'bumped once');
    assert.ok(fs.existsSync(path.join(dir, 'work', 'done', 'DEMO-002.md')), 'new task archived');
    assert.match(fs.readFileSync(path.join(dir, 'src/str.js'), 'utf8'), /low/, 'new task merged');
    assert.match(fs.readFileSync(path.join(dir, 'src/math.js'), 'utf8'), /subtract/, 'first task still there');

    const cl = fs.readFileSync(path.join(dir, 'CHANGELOG.md'), 'utf8');
    assert.equal(count(cl, /^## \[1\.2\.1\]/gm), 1, cl);
    assert.equal(count(cl, /^### Shipped tasks$/gm), 1, cl);
    assert.match(cl, /## \[Unreleased\]\n\n## \[1\.2\.1\] — \d{4}-\d{2}-\d{2}\n\n### Added\n- something earlier\n\n### Shipped tasks\n- DEMO-001 — Add subtract\n- DEMO-002 — Add lower\n\n## \[1\.2\.0\]/);

    const saved = JSON.parse(fs.readFileSync(path.join(dir, '.sir', 'runs', 'ship', 'ship__both', 'plan.json'), 'utf8'));
    assert.deepEqual(saved.tasks.map((t) => t.id), ['DEMO-001', 'DEMO-002']);
    assert.equal(saved.version, '1.2.1');
    assert.deepEqual(saved.merged, ['sir/demo-001', 'sir/demo-002']);
    const body = fs.readFileSync(path.join(dir, again.json.pr_body_file), 'utf8');
    assert.match(body, /\*\*DEMO-001\*\* — Add subtract/);
    assert.match(body, /\*\*DEMO-002\*\* — Add lower/);
    assert.match(body, /#### Evidence — DEMO-001/);
    assert.match(body, /#### Evidence — DEMO-002/);
    assert.match(again.json.pr_title, /DEMO-001, DEMO-002/);

    assert.equal(cli(dir, ['ship', 'commit', '--json', '{"message": "release 1.2.1: DEMO-001, DEMO-002"}'], undefined, env()).code, 0);
    const v = cli(dir, ['ship', 'verify', '--branch', 'ship/both']).json;
    assert.equal(v.ok, true, JSON.stringify(v.checks.filter((x) => !x.ok)));
    assert.equal(git(dir, 'rev-parse', '--abbrev-ref', 'HEAD'), 'ship/both');
  });
}

test('a saved plan whose prepared work already reached the default branch is a new ship, not a re-run', () => {
  const dir = repo();
  finishTask(dir, 'DEMO-001', 'Add subtract', 'src/math.js', 'exports.subtract = (a, b) => a - b;\n');
  assert.equal(cli(dir, ['ship', 'prepare', '--branch', 'ship/again'], undefined, env()).code, 0);
  assert.equal(cli(dir, ['ship', 'commit', '--json', '{"message": "release 1.2.1: DEMO-001"}'], undefined, env()).code, 0);
  // The PR was merged; later, a new branch of the same name.
  git(dir, 'checkout', '-q', 'main');
  git(dir, 'merge', '-q', '--ff-only', 'ship/again');
  git(dir, 'branch', '-q', '-D', 'ship/again');
  git(dir, 'checkout', '-q', '-b', 'ship/again');
  finishTask(dir, 'DEMO-002', 'Add lower', 'src/str.js', 'exports.low = (s) => s.toLowerCase();\n');
  const p = cli(dir, ['ship', 'plan'], undefined, env()).json;
  assert.equal(p.reprepare, undefined);
  assert.equal(p.versioning.current, '1.2.1');
  assert.equal(p.versioning.next, '1.2.2');
});

test('prepare re-run with --no-bump on the first prepare keeps the held version', () => {
  const dir = repo();
  finishTask(dir, 'DEMO-001', 'Add subtract', 'src/math.js', 'exports.subtract = (a, b) => a - b;\n');
  assert.equal(cli(dir, ['ship', 'prepare', '--branch', 'ship/held', '--no-bump'], undefined, env()).code, 0);
  finishTask(dir, 'DEMO-002', 'Add lower', 'src/str.js', 'exports.low = (s) => s.toLowerCase();\n');
  const again = cli(dir, ['ship', 'prepare'], undefined, env());
  assert.equal(again.code, 0, again.stdout);
  assert.equal(again.json.version, null);
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')).version, '1.2.0');
  const cl = fs.readFileSync(path.join(dir, 'CHANGELOG.md'), 'utf8');
  assert.match(cl, /## \[Unreleased\]\n\n### Added\n- something earlier\n\n### Shipped tasks\n- DEMO-001 — Add subtract\n- DEMO-002 — Add lower\n\n## \[1\.2\.0\]/);
  const saved = JSON.parse(fs.readFileSync(path.join(dir, '.sir', 'runs', 'ship', 'ship__held', 'plan.json'), 'utf8'));
  assert.equal(saved.held_version, '1.2.0');
});
