'use strict';
// A /sir:yolo stage builds each task in a worktree sir made under .claude/worktrees/, where every uncommitted change
// is the agent's own and nothing else can be lost. Project A's run had its stage sessions denied `git restore` and
// `git checkout --` of a bundle they had just rebuilt in a task worktree, and checker agents denied writes to a
// `$(mktemp -d)` directory the gate could not see was temporary. Inside the box the gate now allows discarding and
// deleting; everything that reaches outside it (the main checkout, history, other branches, the stash every
// worktree shares, unresolved paths) still denies.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { initRepo, git } = require('./helpers');
const policy = require('../lib/policy');

const put = (f, o) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, typeof o === 'string' ? o : JSON.stringify(o)); };
const marker = (dir, session = 's1') => put(path.join(dir, '.sir', 'runs', 'yolo-marker.json'), {
  skill: 'yolo', initiative: 'shop', session_id: session, branch: 'build/cart', set_at: new Date().toISOString(), expires: new Date(Date.now() + 3600e3).toISOString(),
});

function setup() {
  const dir = initRepo({ 'a.js': 'a\n', 'packages/site/dist/x.js': 'x\n' });
  const wt = path.join(dir, '.claude', 'worktrees', 'shop-001');
  git(dir, 'worktree', 'add', '-q', '-b', 'task/shop-001', wt);
  return { dir, wt };
}
const bash = (cwd, command, { session = 's1', agentType = null } = {}) => policy.evaluate({ toolName: 'Bash', toolInput: { command }, cwd, sessionId: session, agentType });

const INSIDE = ['git restore a.js', 'git restore --worktree a.js', 'git checkout -- a.js', 'git checkout -- .', 'git checkout .', 'git reset --hard',
  'git reset --hard HEAD', 'git clean -fd', 'git clean -f', 'rm -rf packages/site/dist', 'rm -rf packages/*/dist', 'rm -r dist.bak',
  'find packages -name "*.map" -delete'];
const OUTSIDE = ['git reset --hard HEAD~1', 'git reset --hard origin/main', 'git clean -fdx', 'git clean -fX', 'git stash drop', 'git stash clear',
  'git branch -D task/shop-001', 'rm -rf .', 'rm -rf ..', 'rm -rf ../shop-002', 'rm -rf .git', 'rm -rf $X/dist', 'rm -rf /Users/nobody/x', 'rm -rf ~/x'];

test('during a yolo run, discarding and deleting inside a task worktree is allowed', () => {
  const { dir, wt } = setup();
  marker(dir);
  for (const c of INSIDE) {
    const d = bash(wt, c);
    assert.notEqual(d.decision, 'deny', `${c}: ${d.reason}`);
  }
  // A builder agent in the run too: it works in the same box (its own confinement still keeps git to itself).
  for (const c of INSIDE.filter((x) => !x.startsWith('git '))) assert.notEqual(bash(wt, c, { agentType: 'sir:implementer' }).decision, 'deny', c);
});

test('during a yolo run, what reaches outside the task worktree still denies', () => {
  const { dir, wt } = setup();
  marker(dir);
  for (const c of OUTSIDE) assert.equal(bash(wt, c).decision, 'deny', c);
  // The main checkout is not the box, even on the run's build branch.
  for (const c of ['git restore a.js', 'git checkout -- a.js', 'rm -rf packages/site/dist']) assert.equal(bash(dir, c).decision, 'deny', c);
  // `cd` out of the worktree first.
  assert.equal(bash(wt, `cd ${dir} && git restore a.js`).decision, 'deny');
});

// In a feature checkout Claude Code does not enter a nested task worktree, so a session works on it by path from
// the checkout: git -C <worktree>, and absolute paths. The box is where the targets are, not where the shell is.
test('during a yolo run, a task worktree worked on by its path from the checkout is the same box', () => {
  const { dir, wt } = setup();
  marker(dir);
  for (const c of [`git -C ${wt} restore a.js`, `git -C ${wt} checkout -- a.js`, `git -C ${wt} clean -fd`, `rm -rf ${wt}/packages/site/dist`, `find ${wt}/packages -name "*.map" -delete`]) {
    const d = bash(dir, c);
    assert.notEqual(d.decision, 'deny', `${c}: ${d.reason}`);
  }
  for (const c of [`rm -rf ${wt}/packages ${dir}/a.js`, `rm -rf ${wt}`, `rm -rf ${wt}/.git`, `git -C ${wt} reset --hard HEAD~1`, `git -C ${wt}/.git restore a.js`, `git -C ${dir} restore a.js`]) assert.equal(bash(dir, c).decision, 'deny', c);
});

test('outside a yolo run, or in another session, or for a checker agent, nothing changes', () => {
  const { dir, wt } = setup();
  for (const c of ['git restore a.js', 'rm -rf packages/site/dist']) assert.equal(bash(wt, c).decision, 'deny', `no run: ${c}`);
  marker(dir, 'conductor');
  for (const c of ['git restore a.js', 'rm -rf packages/site/dist']) assert.equal(bash(wt, c).decision, 'deny', `other session: ${c}`);
  marker(dir);
  for (const c of ['git restore a.js', 'rm -rf packages/site/dist']) assert.equal(bash(wt, c, { agentType: 'sir:ac-verifier' }).decision, 'deny', `verifier: ${c}`);
});

test('a $(mktemp -d) directory is temporary: a checker agent may write there', () => {
  const { wt } = setup();
  const v = { agentType: 'sir:ac-verifier' };
  for (const c of ['T=$(mktemp -d); jq . site.json > $T/c.json', 'D=$(mktemp -d /tmp/probe.XXXX); mkdir -p $D/out', 'T=$(mktemp -d -t probe); echo x > $T/o1',
    'T=$(mktemp -d) && cp -R . $T', 'T=$(mktemp -d); rm -rf $T', 'D=`mktemp -d`; rm -rf $D']) {
    const d = bash(wt, c, v);
    assert.notEqual(d.decision, 'deny', `${c}: ${d.reason}`);
  }
  // A failed mktemp leaves the name empty: a glob or `..` after it could then reach /, so those stay unresolved.
  for (const c of ['T=$(mktemp -d); rm -rf $T/*', 'T=$(mktemp -d); echo x > $T/../../c', 'T=$(mktemp -d probe.XXXX); echo x > $T/c',
    'T=$(mktemp -d -p .); echo x > $T/c', 'T=$(mktemp -d); T=src; echo x > $T/c']) {
    assert.equal(bash(wt, c, v).decision, 'deny', c);
  }
  // A bare `cd $T` after a failed mktemp goes home: what follows is judged there too.
  assert.equal(bash(wt, 'T=$(mktemp -d); cd $T && rm -rf build').decision, 'deny');
  assert.notEqual(bash(wt, 'T=$(mktemp -d); cd $T/out && rm -rf build').decision, 'deny');
  // The main session too: rm -r of the temp directory is not a recursive delete outside scratch.
  assert.notEqual(bash(wt, 'T=$(mktemp -d); rm -rf $T').decision, 'deny');
});
