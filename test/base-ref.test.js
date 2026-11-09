'use strict';
// 2026-11-09: the 5.5.0 release's pr-check reran the catch suite ($9.01) for files it had already passed. Two causes:
// pr-check and the catch suite diffed against the LOCAL main, one merge behind origin/main, so the merged G6
// files counted as this branch's changes; and the catch suite's pass record lived in each worktree's own .sir/,
// so a new worktree never saw the earlier pass. These pin both fixes.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { mkRepo, git } = require('./helpers');
const { baseRef, passesFile } = require('../scripts/base-ref');
const { changedFiles } = require('../scripts/pr-check');
const gate = require('../scripts/pr-gate');

const sha = (repo, ref) => git(repo, 'rev-parse', ref).toString().trim();

function behindOrigin() {
  const repo = mkRepo({ 'README.md': 'a\n' }, { name: 'base-ref-behind' });
  git(repo, 'checkout', '-qb', 'feat');
  fs.mkdirSync(path.join(repo, 'lib'), { recursive: true });
  fs.writeFileSync(path.join(repo, 'lib/x.js'), 'x\n');
  git(repo, 'add', '-A');
  git(repo, 'commit', '-qm', 'feature');
  // The feature merged on the remote; local main was not pulled.
  git(repo, 'update-ref', 'refs/remotes/origin/main', sha(repo, 'feat'));
  git(repo, 'checkout', '-qb', 'release', 'origin/main');
  fs.writeFileSync(path.join(repo, 'VERSION'), '2\n');
  git(repo, 'add', '-A');
  git(repo, 'commit', '-qm', 'release');
  return repo;
}

test('base ref: origin/main when local main is behind it, so merged work is not counted as this branch\'s', () => {
  const repo = behindOrigin();
  assert.equal(baseRef(repo), 'origin/main');
  assert.deepEqual(changedFiles(repo, gate.workingTree(repo)), ['VERSION']);
});

test('base ref: local main when it is ahead of origin/main or there is no remote', () => {
  const repo = mkRepo({ 'README.md': 'a\n' }, { name: 'base-ref-ahead' });
  assert.equal(baseRef(repo), 'main', 'no remote');
  git(repo, 'update-ref', 'refs/remotes/origin/main', sha(repo, 'main'));
  fs.writeFileSync(path.join(repo, 'README.md'), 'b\n');
  git(repo, 'commit', '-qam', 'unpushed');
  assert.equal(baseRef(repo), 'main', 'main holds commits origin/main lacks');
  const trunk = mkRepo({ 'README.md': 'a\n' }, { name: 'base-ref-trunk', branch: 'trunk' });
  assert.equal(baseRef(trunk), null);
});

test('catch passes: one record in the main checkout, shared by every worktree', () => {
  const repo = mkRepo({ 'README.md': 'a\n' }, { name: 'base-ref-wt' });
  const wt = path.join(repo, '.claude', 'worktrees', 'x');
  git(repo, 'worktree', 'add', '-q', wt, '-b', 'x');
  const want = path.join(fs.realpathSync(repo), '.sir', 'runs', 'catch-passes.json');
  assert.equal(passesFile(repo), want);
  assert.equal(passesFile(wt), want);
});
