'use strict';
// Parallel features (5.26.0): a /sir:yolo run builds each feature in its own linked worktree, a feature checkout at
// <main>/.claude/builds/<slug>. To sir it is a main checkout of its own, so a build runs there as it runs in the
// main checkout; what the whole repository shares (the run, resource locks, the parallel-unsafe mark, task ids)
// stays in the main checkout.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { initRepo, git, cli } = require('./helpers');
const repo = require('../lib/repo');

const real = (p) => fs.realpathSync(p);

function setup() {
  const dir = initRepo({ 'src/a.js': 'a\n' });
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'sir init');
  const F = path.join(dir, '.claude', 'builds', 'cart');
  git(dir, 'worktree', 'add', '-q', '-b', 'build/cart', F);
  const T = path.join(F, '.claude', 'worktrees', 'shop-001');
  git(F, 'worktree', 'add', '-q', '-b', 'worktree-shop-001', T);
  const MT = path.join(dir, '.claude', 'worktrees', 'shop-002');
  git(dir, 'worktree', 'add', '-q', '-b', 'worktree-shop-002', MT);
  return { dir: real(dir), F: real(F), T: real(T), MT: real(MT) };
}

test('a feature checkout is its own sir root; a task worktree under it belongs to it; the repository main stays the main', () => {
  const { dir, F, T, MT } = setup();
  assert.equal(repo.mainRoot(dir), dir);
  assert.equal(repo.mainRoot(F), F);
  assert.equal(repo.mainRoot(path.join(F, 'src')), F);
  assert.equal(repo.mainRoot(T), F, 'a task worktree cut in the feature checkout is that checkout\'s');
  assert.equal(repo.mainRoot(MT), dir, 'a task worktree of the main checkout is the main checkout\'s');
  for (const c of [dir, F, T, MT]) assert.equal(repo.repoMain(c), dir, c);
  assert.equal(repo.runsDir(F), path.join(F, '.sir', 'runs'));
  assert.equal(repo.runsDir(T), path.join(F, '.sir', 'runs'));
  const ctx = require('../lib/work').context(F);
  assert.equal(real(ctx.root), F);
  assert.equal(real(ctx.workDir), path.join(F, 'work'));
  // A directory under .claude/builds that is not a worktree is nothing special.
  fs.mkdirSync(path.join(dir, '.claude', 'builds', 'stray', 'x'), { recursive: true });
  assert.equal(repo.mainRoot(path.join(dir, '.claude', 'builds', 'stray', 'x')), dir);
});

test('resource locks, the checks-active registry and the parallel-unsafe mark are the repository\'s, not a checkout\'s', () => {
  const { dir, F } = setup();
  const checks = require('../lib/checks');
  assert.equal(checks.locksDirOf(path.join(F, '.sir', 'runs')), path.join(dir, '.sir', 'runs', 'locks'));
  assert.equal(checks.locksDirOf(path.join(dir, '.sir', 'runs')), path.join(dir, '.sir', 'runs', 'locks'));
  assert.equal(checks.sharedRuns(path.join(F, '.sir', 'runs')), path.join(dir, '.sir', 'runs'));
  fs.mkdirSync(path.join(dir, '.sir', 'runs', 'parallel'), { recursive: true });
  fs.writeFileSync(path.join(dir, '.sir', 'runs', 'parallel', 'unsafe.json'), JSON.stringify({ check: 'test', at: 'x' }));
  assert.ok(checks.parallelUnsafe(path.join(F, '.sir', 'runs')), 'a feature checkout sees the repository\'s parallel-unsafe mark');
});

test('task ids are unique across checkouts: a feature checkout never reuses an id another checkout gave out', () => {
  const { dir, F } = setup();
  const a = cli(dir, ['task', 'add', '--title', 'one in main', '--no-file']);
  assert.equal(a.code, 0, a.stdout + a.stderr);
  const b = cli(F, ['task', 'add', '--title', 'one in the feature', '--no-file']);
  assert.equal(b.code, 0, b.stdout + b.stderr);
  assert.notEqual(a.json.id, b.json.id);
  const c = cli(dir, ['task', 'add', '--title', 'two in main', '--no-file']);
  assert.ok(![a.json.id, b.json.id].includes(c.json.id), JSON.stringify([a.json.id, b.json.id, c.json.id]));
});

test('.claude/builds/ is sir-owned: never in git status as untracked, never committed', () => {
  const { dir } = setup();
  assert.doesNotMatch(git(dir, 'status', '--porcelain'), /\.claude\/builds/);
  assert.equal(require('../lib/gitinfo').SIR_OWNED('.claude/builds/cart/src/a.js', 'work'), true);
});
