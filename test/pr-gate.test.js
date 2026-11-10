'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { mkRepo, git } = require('./helpers');
const gate = require('../scripts/pr-gate');

const ROOT = path.join(__dirname, '..');
const SCRIPT = path.join(ROOT, 'scripts', 'pr-gate.js');

function hook(cwd, command, env = {}) {
  const input = JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command }, cwd });
  return spawnSync(process.execPath, [SCRIPT, 'hook'], { input, encoding: 'utf8', env: { ...process.env, ...env } });
}

test('pr-gate: recognises gh pr create and gh pr new, not mentions of them', () => {
  for (const c of [
    'gh pr create --fill',
    'gh pr new',
    'git push -u origin x && gh pr create --title t --body "$(cat <<EOF\nbody\nEOF\n)"',
    'cd /tmp/x; GH_TOKEN=1 gh pr create',
    'gh -R o/r pr create',
    'gh --repo o/r pr create',
  ]) assert.ok(gate.opensPr(c), c);
  for (const c of [
    'gh pr view 3',
    'gh pr list',
    'git commit -m "block gh pr create without a stamp"',
    "echo 'gh pr create'",
    'grep -n "gh pr new" README.md',
    'ls',
  ]) assert.ok(!gate.opensPr(c), c);
});

test('pr-gate: a passing live run stamps the working tree; the gate allows a PR only for that tree', () => {
  const repo = mkRepo({ 'a.txt': 'one\n' });
  assert.match(gate.decide(repo).reason, /no passing `npm run pr-check`/);

  gate.writeStamp(repo, { live: true, tree: gate.workingTree(repo) });
  assert.deepEqual(gate.decide(repo), { ok: true, reason: '' });

  // A new commit with different content invalidates the stamp.
  fs.writeFileSync(path.join(repo, 'a.txt'), 'two\n');
  git(repo, 'commit', '-qam', 'change');
  assert.match(gate.decide(repo).reason, /changed since the last passing/);
});

test('pr-gate: checking uncommitted work, then committing exactly it, still counts', () => {
  const repo = mkRepo({ 'a.txt': 'one\n' });
  fs.writeFileSync(path.join(repo, 'a.txt'), 'two\n');
  fs.writeFileSync(path.join(repo, 'new.txt'), 'new\n');
  gate.writeStamp(repo, { live: true, tree: gate.workingTree(repo) });
  assert.equal(gate.decide(repo).ok, false, 'the commit does not hold what was checked yet');
  git(repo, 'add', '-A');
  git(repo, 'commit', '-qm', 'the checked work');
  assert.equal(gate.decide(repo).ok, true);
  assert.equal(git(repo, 'status', '--porcelain'), '', 'computing the tree leaves the index alone');
});

test('pr-gate: a --no-live run does not open a PR; an owner waiver does', () => {
  const repo = mkRepo({ 'a.txt': 'one\n' });
  gate.writeStamp(repo, { live: false, tree: gate.workingTree(repo) });
  assert.match(gate.decide(repo).reason, /--no-live/);
  gate.writeStamp(repo, { live: false, tree: gate.workingTree(repo), waived: 'live cases cost too much today' });
  assert.equal(gate.decide(repo).ok, true);
});

test('pr-gate hook: blocks gh pr create without a stamp (exit 2, reason on stderr) and passes everything else', () => {
  const repo = mkRepo({ 'a.txt': 'one\n' });
  const blocked = hook(repo, 'gh pr create --fill');
  assert.equal(blocked.status, 2);
  assert.match(blocked.stderr, /npm run pr-check/);

  const other = hook(repo, 'gh pr view 1');
  assert.equal(other.status, 0);
  assert.equal(other.stderr, '');

  gate.writeStamp(repo, { live: true, tree: gate.workingTree(repo) });
  assert.equal(hook(repo, 'gh pr create --fill').status, 0);
});

test('pr-gate hook: Claude cannot waive the check for itself', () => {
  const repo = mkRepo({ 'a.txt': 'one\n' });
  const r = hook(repo, 'node scripts/pr-gate.js waive "skip it"');
  assert.equal(r.status, 2);
  assert.match(r.stderr, /only the owner/);
});

test('pr-gate: mentioning the waiver or the stamp is not a bypass; running or forging them is', () => {
  for (const c of [
    'node scripts/pr-gate.js waive "x"',
    'cd /r && node ./scripts/pr-gate.js waive because',
    'echo {} > .git/sir-pr-check.json',
    'cp /tmp/s .git/sir-pr-check.json',
    'tee .git/sir-pr-check.json < /tmp/s',
  ]) assert.ok(gate.bypasses(c), c);
  for (const c of [
    "node - <<'EOF'\nconst s = 'run `node scripts/pr-gate.js waive \"<reason>\"`; stamp is sir-pr-check.json';\nEOF",
    'grep -n "pr-gate.js waive" .claude/CLAUDE.md',
    'cat .git/sir-pr-check.json',
    'node scripts/pr-gate.js status',
  ]) assert.ok(!gate.bypasses(c), c);
});

test('pr-gate hook: fails closed on input it cannot read', () => {
  const r = spawnSync(process.execPath, [SCRIPT, 'hook'], { input: 'not json', encoding: 'utf8' });
  assert.equal(r.status, 2);
});

test('pr-gate: pr-check stamps only a clean, uninterrupted pass', () => {
  const src = fs.readFileSync(path.join(ROOT, 'scripts', 'pr-check.js'), 'utf8');
  assert.match(src, /require\('\.\/pr-gate'\)/);
  assert.match(src, /writeStamp\(/);
});

test('pr-gate: .claude/settings.json registers the hook on Bash', () => {
  const s = JSON.parse(fs.readFileSync(path.join(ROOT, '.claude', 'settings.json'), 'utf8'));
  const entries = (s.hooks && s.hooks.PreToolUse) || [];
  const hit = entries.find((e) => e.matcher === 'Bash' && e.hooks.some((h) => /scripts\/pr-gate\.js"? hook/.test(h.command)));
  assert.ok(hit, 'a PreToolUse Bash hook runs scripts/pr-gate.js hook');
});

// The PR's head, not where the shell starts: the hook's cwd is where Claude's shell is before the command runs.
function twoTrees() {
  const repo = mkRepo({ 'a.txt': 'one\n', '.gitignore': '.claude/worktrees/\n' });
  const wt = path.join(repo, '.claude', 'worktrees', 'feat');
  git(repo, 'worktree', 'add', '-q', '-b', 'feat', wt);
  fs.writeFileSync(path.join(wt, 'a.txt'), 'feature\n');
  git(wt, 'commit', '-qam', 'feature work');
  return { repo, wt };
}

test('pr-gate hook: a PR opened after `cd` into the checked worktree is judged by that worktree', () => {
  const { repo, wt } = twoTrees();
  gate.writeStamp(wt, { live: true, tree: gate.workingTree(wt) });
  assert.equal(hook(repo, `cd ${wt} && git push -u origin feat && gh pr create --fill`).status, 0, 'the checked worktree, reached by cd');
  assert.equal(hook(repo, `cd "${wt}"; gh pr create --fill`).status, 0, 'a quoted path');
  assert.equal(hook(repo, 'cd .claude/worktrees/feat && gh pr create --fill').status, 0, 'a path relative to the cwd');
  assert.equal(hook(repo, 'gh pr create --fill').status, 2, 'the main checkout itself was not checked');
});

test('pr-gate hook: an unchecked head is blocked even when the shell sits in a checked checkout', () => {
  const { repo, wt } = twoTrees();
  gate.writeStamp(repo, { live: true, tree: gate.workingTree(repo) });
  assert.equal(hook(repo, 'gh pr create --fill').status, 0, 'the checked checkout');
  const head = hook(repo, 'gh pr create --head feat --fill');
  assert.equal(head.status, 2, '--head names a branch that was never checked');
  assert.match(head.stderr, /feat/);
  assert.equal(hook(repo, 'gh pr create -H feat --fill').status, 2);
  assert.equal(hook(repo, 'gh pr create --head=feat --fill').status, 2);
  assert.equal(hook(repo, `cd ${wt} && gh pr create --fill`).status, 2, 'cd into an unchecked worktree');
});

test('pr-gate hook: --head on the checked branch passes from anywhere, owner:branch included', () => {
  const { repo, wt } = twoTrees();
  gate.writeStamp(wt, { live: true, tree: gate.workingTree(wt) });
  assert.equal(hook(repo, 'gh pr create --head feat --fill').status, 0);
  assert.equal(hook(repo, 'gh pr create --head someone:feat --fill').status, 0);
  assert.equal(hook(repo, 'gh pr create --base main --head "feat" --title t --body "cd /nowhere && gh pr create"').status, 0, 'text in the body is not a cd');
});

test('pr-gate hook: fails closed when it cannot tell what the PR holds', () => {
  const { repo } = twoTrees();
  gate.writeStamp(repo, { live: true, tree: gate.workingTree(repo) });
  const dyn = hook(repo, 'cd $WT && gh pr create --fill');
  assert.equal(dyn.status, 2, 'a cd target in a variable');
  assert.match(dyn.stderr, /cannot tell/);
  const missing = hook(repo, 'gh pr create --head no-such-branch --fill');
  assert.equal(missing.status, 2);
  assert.match(missing.stderr, /no-such-branch/);
  assert.equal(hook(repo, 'cd /definitely/not/here && gh pr create --fill').status, 2, 'a cd target that does not exist');
});

// GAPS.md G21: on macOS the hook refuses `claude plugin eval` (its sandbox cannot run git), and so does `npm run eval`.
test('pr-gate: refuses claude plugin eval on darwin only', () => {
  const gate = require('../scripts/pr-gate');
  const run = (command, platform) => gate.hook(JSON.stringify({ tool_input: { command }, cwd: process.cwd() }), { platform }).code;
  for (const c of ['claude plugin eval . --runs 1', 'cd x && claude --plugin-dir . plugin eval .', 'npm run eval', 'FOO=1 claude plugin eval evals/']) {
    assert.equal(run(c, 'darwin'), 2, c);
    assert.equal(run(c, 'linux'), 0, c);
  }
  for (const c of ['node scripts/e2e.js catch-x', 'grep "claude plugin eval" README.md', 'npm run eval:build', 'claude plugin validate --strict .']) assert.equal(run(c, 'darwin'), 0, c);
  assert.match(require('../package.json').scripts.eval, /^node scripts\/pr-gate\.js eval-guard && /);
});
