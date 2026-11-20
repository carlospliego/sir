'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { STEPS, LIVE_CASES, liveArgs, liveReason, changedFiles, liveMode } = require('../scripts/pr-check');
const { mkRepo, git } = require('./helpers');
const gate = require('../scripts/pr-gate');

test('pr-check: the live cases run only when a change can alter what Claude does', () => {
  for (const f of [
    'skills/build/SKILL.md', 'agents/implementer.md', 'hooks/hooks.json', 'lib/task.js', 'bin/sir.js',
    'policy/default.yaml', 'schemas/x.json', 'templates/brief.md', 'review/profiles.yaml', 'packs/node.yaml',
    '.claude-plugin/plugin.json', 'evals-live/hands-off-build/prompt.md', 'scripts/e2e.js', 'scripts/e2e-steps.js',
    'scripts/build-eval-scaffolds.js', 'scripts/eval-scaffolds/x.js',
  ]) assert.match(liveReason([f, 'README.md']), new RegExp(f.replace(/[.]/g, '\\.')), f);
  for (const files of [
    ['README.md', 'CHANGELOG.md', 'docs/x.md', 'test/a.test.js', 'scripts/pr-gate.js', '.claude/settings.json', 'work/briefs/x.md', 'GAPS.md'],
    [],
  ]) assert.equal(liveReason(files), '', files.join(','));
});

test('pr-check: changed files are the checked tree against where the branch left main, renames as both paths', () => {
  const repo = mkRepo({ 'README.md': 'a\n', 'lib/old.js': 'x\n' });
  git(repo, 'checkout', '-qb', 'feat');
  fs.writeFileSync(path.join(repo, 'README.md'), 'b\n');
  git(repo, 'commit', '-qam', 'docs');
  git(repo, 'mv', 'lib/old.js', 'lib/new.js');
  fs.writeFileSync(path.join(repo, 'notes.txt'), 'untracked\n');
  assert.deepEqual(changedFiles(repo, gate.workingTree(repo)).sort(), ['README.md', 'lib/new.js', 'lib/old.js', 'notes.txt']);
});

test('pr-check: without a main branch to compare with, it runs the live cases', () => {
  const repo = mkRepo({ 'README.md': 'a\n' }, { branch: 'trunk' });
  assert.equal(changedFiles(repo, gate.workingTree(repo)), null);
  assert.match(liveMode([], null).reason, /no `main`/);
  assert.equal(liveMode([], null).run, true);
});

test('pr-check: --live forces the live cases, --no-live skips them, otherwise the diff decides', () => {
  assert.equal(liveMode(['--live'], ['README.md']).run, true);
  assert.equal(liveMode(['--no-live'], ['skills/x/SKILL.md']).run, false);
  assert.equal(liveMode(['--no-live'], ['skills/x/SKILL.md']).notNeeded, undefined, '--no-live is a skip, not a pass');
  assert.equal(liveMode([], ['skills/x/SKILL.md']).run, true);
  const docs = liveMode([], ['README.md']);
  assert.equal(docs.run, false);
  assert.match(docs.notNeeded, /no change to/);
});

test('pr-gate: a record that says the live cases were not needed opens a PR; a --no-live one does not', () => {
  const repo = mkRepo({ 'a.txt': 'one\n' });
  gate.writeStamp(repo, { live: false, tree: gate.workingTree(repo), notNeeded: 'no change to skills/' });
  assert.equal(gate.decide(repo).ok, true);
  gate.writeStamp(repo, { live: false, tree: gate.workingTree(repo) });
  assert.equal(gate.decide(repo).ok, false);
});

// There is no CI (removed 2026-11-08; the owner keeps checks local): pr-check is the only gate before a PR,
// so it runs every check itself.
test('pr-check: runs lint, the tests, plugin validation and the eval scaffold check, and its live cases exist', () => {
  for (const want of ['run lint', 'test', 'run validate', 'build-eval-scaffolds']) {
    assert.ok(STEPS.some(([, c, a]) => `${c} ${a.join(' ')}`.includes(want)), `pr-check runs ${want}`);
  }
  for (const c of LIVE_CASES) assert.ok(fs.existsSync(path.join(__dirname, '..', 'evals-live', c, 'prompt.md')), c);
});

test('no CI workflow: checks run locally through pr-check', () => {
  const dir = path.join(__dirname, '..', '.github', 'workflows');
  assert.deepEqual(fs.existsSync(dir) ? fs.readdirSync(dir) : [], []);
});

test('pr-check: runs hands-off-auto and hands-off-build, in parallel', () => {
  assert.deepEqual([...LIVE_CASES].sort(), ['hands-off-auto', 'hands-off-build', 'hands-off-yolo', 'hands-off-yolo-sandboxed']);
  const a = liveArgs();
  for (const c of LIVE_CASES) assert.ok(a.includes(c), c);
  assert.equal(a[a.indexOf('--parallel') + 1], String(LIVE_CASES.length), 'one runner per live case');
});

test('pr-check: a branch touching verification or review runs the catch suite; --no-live skips it and the pass is not full', () => {
  const { catchMode } = require('../scripts/pr-check');
  assert.deepEqual(catchMode([], ['agents/ac-verifier.md']), { run: true, tags: ['catch'] });
  assert.deepEqual(catchMode([], ['skills/review/SKILL.md']), { run: true, tags: ['catch-review'] });
  assert.deepEqual(catchMode(['--no-live'], ['lib/verify.js']), { run: false, tags: ['catch'] });
  assert.deepEqual(catchMode([], ['README.md', 'lib/pricing.js']), { run: false, tags: [] });
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'scripts', 'pr-check.js'), 'utf8');
  assert.match(src, /cm\.tags\.length && !cm\.run \? null : mode\.notNeeded/, 'a skipped catch suite leaves the stamp short of a full pass');
});
