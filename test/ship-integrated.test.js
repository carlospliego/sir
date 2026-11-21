'use strict';
// A task a build already integrated is never merged again by ship prepare (5.26.1). `sir build integrate` picks a
// task's change onto the build branch as a new commit (`integrated_as`), so the task branch itself never becomes part
// of the build branch's history. prepare checked ancestry only: it committed any leftovers in the task's worktree and
// merged the task branch a second time, which conflicted with every fix made after the pick. In project E's
// /sir:yolo run three features stopped at ship on it, and the conductor handed the owner git commands.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { initRepo, cli, git, tmpdir, gitEnv, logReturns } = require('./helpers');

const STUB = path.join(__dirname, 'fixtures', 'gh-stub');
const env = () => ({ ...gitEnv(), PATH: `${STUB}:${process.env.PATH}` });

function integratedTask({ picked }) {
  const dir = initRepo({ 'src/math.js': 'exports.add = (a, b) => a + b;\n' });
  const remote = path.join(tmpdir(), 'origin.git');
  git(path.dirname(remote), 'init', '-q', '--bare', '-b', 'main', remote);
  git(dir, 'remote', 'add', 'origin', remote);
  git(dir, 'push', '-q', '-u', 'origin', 'main');
  cli(dir, ['task', 'add', '--json', JSON.stringify({ title: 'Add subtract', goal: 'Export subtract(a, b) from src/math.js.', acceptance_criteria: ['subtract(5, 3) returns 2'] })]);
  const base = git(dir, 'rev-parse', 'HEAD');
  const wt = path.join(dir, '.claude', 'worktrees', 'demo-001');
  git(dir, 'worktree', 'add', '-q', wt, '-b', 'worktree-demo-001');
  fs.writeFileSync(path.join(wt, 'src/math.js'), 'exports.add = (a, b) => a + b;\nexports.subtract = (a, b) => a - b;\n');
  git(wt, 'add', '-A'); git(wt, 'commit', '-q', '-m', 'DEMO-001: Add subtract');
  const commit = git(wt, 'rev-parse', 'HEAD');
  // The build branch: the task picked as a new commit (or fast-forwarded), then a review fix on the same line.
  git(dir, 'checkout', '-q', '-b', 'build/demo');
  if (picked) git(dir, 'cherry-pick', commit); else git(dir, 'merge', '-q', '--ff-only', commit);
  const head = git(dir, 'rev-parse', 'HEAD');
  fs.writeFileSync(path.join(dir, 'src/math.js'), 'exports.add = (a, b) => a + b;\nexports.subtract = (a, b) => Number(a) - Number(b);\n');
  git(dir, 'add', 'src/math.js'); git(dir, 'commit', '-q', '-m', 'fix: subtract coerces its inputs (F-correctness-1)');
  // Leftovers in the task's worktree after integration: not part of the verified commit.
  fs.writeFileSync(path.join(wt, 'src/math.js'), 'exports.add = (a, b) => a + b;\nexports.subtract = (a, b) => a - b; // leftover\n');
  cli(dir, ['task', 'state', 'DEMO-001', '--json', JSON.stringify({ step: 'done', worktree: wt, branch: 'worktree-demo-001', base_commit: base, commit, ...(picked ? { integrated_as: head } : {}) })]);
  const shipped = { results: [{ index: 1, verdict: 'PASS', method: 'verifier+refuter', refuter: 'confirmed', evidence: 'node -e check' }] };
  logReturns(dir, 'DEMO-001', shipped.results);
  cli(dir, ['verify', 'record', 'DEMO-001', '--json', JSON.stringify(shipped)]);
  cli(dir, ['receipt', 'write', 'DEMO-001']);
  cli(dir, ['task', 'done', 'DEMO-001']);
  return { dir, wt, commit };
}

for (const picked of [true, false]) {
  test(`ship prepare skips a task the build ${picked ? 'cherry-picked' : 'fast-forwarded'}: no worktree commit, no second merge`, () => {
    const { dir, wt, commit } = integratedTask({ picked });
    const p = cli(dir, ['ship', 'plan'], undefined, env()).json;
    assert.equal(p.tasks[0].integrated, true, JSON.stringify(p.tasks[0]));
    const prep = cli(dir, ['ship', 'prepare'], undefined, env());
    assert.equal(prep.code, 0, prep.stdout + prep.stderr);
    assert.deepEqual(prep.json.merged, []);
    assert.ok(prep.json.steps.some((s) => /DEMO-001 already integrated/.test(s)), prep.json.steps.join('\n'));
    assert.equal(git(wt, 'rev-parse', 'HEAD'), commit, 'the worktree\'s leftovers are not committed');
    assert.match(fs.readFileSync(path.join(dir, 'src/math.js'), 'utf8'), /Number\(a\) - Number\(b\)/, 'the fix stays');
  });
}
