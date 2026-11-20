'use strict';
// `sir build sync` (5.26.0): features of a /sir:yolo run build at once, so a feature's branch falls behind the
// default branch when another merges first. Sync carries the default branch in: sir state is merged by sir (records
// from both sides kept), a conflict in code or a check that fails after it is left to the build's next stage, and
// a build a session changed this way goes through review, fix and ship again.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { initRepo, cli, git, tmpdir } = require('./helpers');
const build = require('../lib/build');

function setup() {
  const dir = initRepo({ 'src/a.js': 'exports.a = 1;\n', 'work/notes.md': '# Notes\n- base\n' });
  fs.mkdirSync(path.join(dir, 'work/briefs'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'work/briefs/feat-x.md'), '# Feat X\n');
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'base');
  const origin = path.join(tmpdir(), 'origin.git');
  git(path.dirname(origin), 'init', '-q', '--bare', '-b', 'main', origin);
  git(dir, 'remote', 'add', 'origin', origin);
  git(dir, 'push', '-q', '-u', 'origin', 'main');
  const r = cli(dir, ['build', 'start', 'feat-x', '--brief', 'work/briefs/feat-x.md']);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  // Another clone: what a feature merged first puts on origin's default branch.
  const other = path.join(tmpdir(), 'other');
  git(path.dirname(other), 'clone', '-q', origin, other);
  git(other, 'config', 'user.email', 't@example.com');
  git(other, 'config', 'user.name', 't');
  return { dir, origin, other };
}
const land = (other, files) => {
  for (const [f, text] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(other, f)), { recursive: true }); fs.writeFileSync(path.join(other, f), text); }
  git(other, 'add', '-A');
  git(other, 'commit', '-q', '-m', 'another feature');
  git(other, 'push', '-q', 'origin', 'main');
};
const readyFile = (dir) => path.join(require('../lib/ship').shipDirOf(require('../lib/work').context(dir), 'build/feat-x'), 'ready.json');
const saveReady = (dir) => { const f = readyFile(dir); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify({ exit: 0 })); };
const commit = (dir, files) => {
  for (const [f, text] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), text); }
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'this feature');
};

test('build sync: nothing when the branch holds the default branch; a clean merge otherwise, kept by the checks', () => {
  const s = setup();
  assert.deepEqual(build.sync(s.dir, 'feat-x'), { ok: true, slug: 'feat-x', merged: false });
  assert.equal(build.status(s.dir, 'feat-x').enter_worktree, true, 'the main checkout enters its task worktrees');
  commit(s.dir, { 'src/b.js': 'exports.b = 1;\n' });
  land(s.other, { 'src/c.js': 'exports.c = 1;\n' });
  saveReady(s.dir);
  const r = build.sync(s.dir, 'feat-x');
  assert.ok(fs.existsSync(readyFile(s.dir)), 'a clean merge keeps the ready result: sir yolo merge polls the PR afresh at its new head');
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.merged, true);
  assert.equal(r.pushed, false);
  assert.equal(git(s.dir, 'rev-parse', '--abbrev-ref', 'HEAD'), 'build/feat-x');
  assert.ok(fs.existsSync(path.join(s.dir, 'src/c.js')));
  assert.equal(git(s.dir, 'merge-base', '--is-ancestor', 'origin/main', 'HEAD'), '');
  assert.equal(build.status(s.dir, 'feat-x').next === 'sync', false);
});

test('build sync keeps both sides of a sir record both sides appended to', () => {
  const s = setup();
  commit(s.dir, { 'work/notes.md': '# Notes\n- base\n- from this feature\n' });
  land(s.other, { 'work/notes.md': '# Notes\n- base\n- from another feature\n' });
  const r = build.sync(s.dir, 'feat-x');
  assert.equal(r.ok, true, JSON.stringify(r));
  const text = fs.readFileSync(path.join(s.dir, 'work/notes.md'), 'utf8');
  assert.match(text, /from this feature/);
  assert.match(text, /from another feature/);
  assert.doesNotMatch(text, /^<{7}/m);
});

test('build sync leaves a code conflict to the next stage: next is sync, then --continue sends the build back to review', () => {
  const s = setup();
  commit(s.dir, { 'src/a.js': 'exports.a = 2;\n' });
  land(s.other, { 'src/a.js': 'exports.a = 3;\n' });
  const r = build.sync(s.dir, 'feat-x');
  assert.equal(r.ok, false);
  assert.deepEqual(r.conflicts, ['src/a.js']);
  const st = build.status(s.dir, 'feat-x');
  assert.equal(st.next, 'sync');
  assert.match(String(st.detail), /src\/a\.js/);
  assert.match(build.sync(s.dir, 'feat-x').reason, /waits for a session/, 'a second sync does not start another merge');
  assert.match(build.sync(s.dir, 'feat-x', { cont: true }).reason, /conflict markers are still in src\/a\.js/);
  saveReady(s.dir);
  fs.writeFileSync(path.join(s.dir, 'src/a.js'), 'exports.a = 3;\nexports.a2 = 2;\n');
  const c = cli(s.dir, ['build', 'sync', 'feat-x', '--continue']);
  assert.equal(c.code, 0, c.stdout + c.stderr);
  assert.equal(c.json.next, 'review');
  assert.equal(fs.existsSync(readyFile(s.dir)), false, 'code a session changed is shipped again');
  assert.equal(git(s.dir, 'merge-base', '--is-ancestor', 'origin/main', 'HEAD'), '');
  const state = JSON.parse(fs.readFileSync(path.join(s.dir, '.sir/runs/build/feat-x/state.json'), 'utf8'));
  assert.equal(state.sync, null);
  assert.equal(state.rereview, git(s.dir, 'rev-parse', 'HEAD'), 'the merge is reviewed again');
  assert.notEqual(build.status(s.dir, 'feat-x').next, 'sync');
});
