'use strict';
// Untracked files outside sir state (the owner's scratch notes.md) are not changes sir would stage, so
// they never block: git preflight lists them apart, ship plan warns, ship verify names them.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { initRepo, cli, git, tmpdir, gitEnv, ROOT } = require('./helpers');

const STUB = path.join(__dirname, 'fixtures', 'gh-stub');
const env = () => ({ ...gitEnv(), PATH: `${STUB}:${process.env.PATH}` });

function repo() {
  const dir = initRepo({
    'package.json': JSON.stringify({ name: 'x', version: '1.0.0' }, null, 2) + '\n',
    'CHANGELOG.md': '# Changelog\n\n## [Unreleased]\n',
    'src/math.js': 'exports.add = (a, b) => a + b;\n',
  });
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'sir init');
  const remote = path.join(tmpdir(), 'origin.git');
  git(path.dirname(remote), 'init', '-q', '--bare', '-b', 'main', remote);
  git(dir, 'remote', 'add', 'origin', remote);
  git(dir, 'push', '-q', '-u', 'origin', 'main');
  return { dir, remote };
}

test('git preflight: untracked files outside sir state are listed in untracked_outside_sir, not dirty_outside_sir', () => {
  const { dir, remote } = repo();
  fs.writeFileSync(path.join(dir, 'notes.md'), 'scratch\n');
  fs.mkdirSync(path.join(dir, 'scratch'));
  fs.writeFileSync(path.join(dir, 'scratch', 'idea.txt'), 'x\n');
  let p = cli(dir, ['git', 'preflight', '--no-fetch']).json;
  assert.deepEqual(p.dirty_outside_sir, []);
  assert.deepEqual(p.untracked_outside_sir.sort(), ['notes.md', 'scratch/idea.txt']);
  // Behind its upstream with only untracked files: still a fast-forward.
  const other = path.join(tmpdir(), 'clone');
  git(path.dirname(other), 'clone', '-q', remote, other);
  fs.writeFileSync(path.join(other, 'x.txt'), 'x');
  git(other, 'add', '-A'); git(other, 'commit', '-q', '-m', 'remote change'); git(other, 'push', '-q');
  p = cli(dir, ['git', 'preflight']).json;
  assert.equal(p.state, 'behind');
  assert.equal(p.can_fast_forward, true);
  // A tracked change is still dirty, and an untracked file under sir state is in neither list.
  fs.writeFileSync(path.join(dir, 'src/math.js'), '// local edit\n');
  fs.writeFileSync(path.join(dir, 'work', 'scratch.md'), 'x\n');
  p = cli(dir, ['git', 'preflight', '--no-fetch']).json;
  assert.deepEqual(p.dirty_outside_sir, ['src/math.js']);
  assert.deepEqual(p.untracked_outside_sir.sort(), ['notes.md', 'scratch/idea.txt']);
  assert.equal(p.can_fast_forward, false);
});

test('ship: an untracked file outside sir state is a plan warning, never staged, and named by verify without failing it', () => {
  const { dir } = repo();
  cli(dir, ['task', 'add', '--json', JSON.stringify({ title: 'Add subtract', goal: 'Export subtract(a, b) from src/math.js.', acceptance_criteria: ['subtract(5, 3) returns 2'] })]);
  const base = git(dir, 'rev-parse', 'HEAD');
  const wt = path.join(dir, '.claude', 'worktrees', 'demo-001');
  git(dir, 'worktree', 'add', '-q', wt, '-b', 'sir/demo-001');
  fs.writeFileSync(path.join(wt, 'src/math.js'), 'exports.subtract = (a, b) => a - b;\n');
  cli(dir, ['task', 'state', 'DEMO-001', '--json', JSON.stringify({ step: 'done', worktree: wt, branch: 'sir/demo-001', base_commit: base })]);
  cli(dir, ['verify', 'record', 'DEMO-001', '--json', JSON.stringify({ results: [{ index: 1, verdict: 'PASS', method: 'verifier+refuter', refuter: 'confirmed', evidence: 'checked' }] })]);
  cli(dir, ['receipt', 'write', 'DEMO-001']);
  cli(dir, ['task', 'done', 'DEMO-001']);
  fs.writeFileSync(path.join(dir, 'notes.md'), 'scratch\n');

  const p = cli(dir, ['ship', 'plan'], undefined, env()).json;
  assert.equal(p.ok, true, JSON.stringify(p.blockers));
  assert.ok(p.warnings.some((w) => /untracked/.test(w) && w.includes('notes.md')), JSON.stringify(p.warnings));
  const prep = cli(dir, ['ship', 'prepare'], undefined, env());
  assert.equal(prep.code, 0, prep.stdout);
  assert.ok(!prep.json.staged.includes('notes.md'));
  assert.equal(cli(dir, ['ship', 'commit', '--json', '{"message": "release 1.0.1: DEMO-001"}'], undefined, env()).code, 0);
  assert.ok(!git(dir, 'show', '--name-only', '--format=', 'HEAD').split('\n').includes('notes.md'));
  const v = cli(dir, ['ship', 'verify', '--branch', 'task/demo-001']).json;
  assert.equal(v.ok, true, JSON.stringify(v.checks.filter((x) => !x.ok)));
  const clean = v.checks.find((c) => /working tree clean/.test(c.name));
  assert.equal(clean.ok, true);
  assert.match(clean.detail, /untracked.*notes\.md/);
  // A tracked change still fails the clean-tree check.
  fs.writeFileSync(path.join(dir, 'src/math.js'), '// local edit\n');
  const dirty = cli(dir, ['ship', 'verify', '--branch', 'task/demo-001']).json.checks.find((c) => /working tree clean/.test(c.name));
  assert.equal(dirty.ok, false);
  assert.match(dirty.detail, /src\/math\.js/);
});

test('skills/do Step 4: untracked files outside the task are left alone without asking', () => {
  const skill = fs.readFileSync(path.join(ROOT, 'skills', 'do', 'SKILL.md'), 'utf8');
  const item1 = /## Step 4[\s\S]*?\n1\. ([^\n]*)/.exec(skill)[1];
  assert.match(item1, /`dirty_outside_sir` non-empty → ask/);
  assert.match(item1, /[Uu]ntracked files outside the task \(`untracked_outside_sir`\) are left alone without asking/);
});
