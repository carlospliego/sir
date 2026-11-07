'use strict';
// Apply one fix proposal safely: the regression test must fail before the fix and pass after.
// Commits only on a non-default branch; reverts everything it created on failure.
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const repo = require('./repo');
const gitinfo = require('./gitinfo');
const checks = require('./checks');
const { cleanEnv } = checks;

function sh(cwd, command, timeoutSec = 600) {
  const r = spawnSync('sh', ['-c', command], { cwd, encoding: 'utf8', timeout: timeoutSec * 1000, maxBuffer: 64 * 1024 * 1024, env: cleanEnv({ CI: '1', NO_COLOR: '1' }) });
  return { code: r.status, out: `${r.stdout || ''}${r.stderr || ''}`, error: r.error ? r.error.message : null };
}

function gitc(cwd, args) {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8' });
  return { code: r.status, out: `${r.stdout || ''}${r.stderr || ''}`.trim() };
}

function targetOf(testFile) {
  const first = fs.readFileSync(testFile, 'utf8').split('\n').slice(0, 3).join('\n');
  const m = /sir-target:\s*(\S+)/.exec(first);
  if (!m) throw new Error(`${testFile} has no "sir-target: <repo path>" comment on its first lines`);
  if (m[1].startsWith('/') || m[1].includes('..')) throw new Error(`unsafe sir-target path ${m[1]}`);
  return m[1];
}

// here: commit on the current (non-default) branch, e.g. review findings on an unshipped feature branch
// whose own PR carries the fixes; never creates or switches branches, and refuses on the default branch.
function apply({ cwd, ctx, proposal, finding, dryRun = false, here = false }) {
  const steps = [];
  const mode = here ? 'here' : 'branch';
  const fail = (why, extra = {}) => ({ ok: false, finding_id: finding.id, mode, failed_at: why, steps, ...extra });
  const def = ctx.config.project.default_branch;
  let branch = repo.currentBranch(cwd);
  if (here && (!branch || branch === 'HEAD')) return fail('branch', { reason: '--here needs a checked-out branch (HEAD is detached)' });
  if (here && branch === def) return fail('branch', { reason: `--here commits on the current branch, and ${def} is the default branch: switch to the feature branch the findings belong to, or drop --here` });
  const pre = gitinfo.preflight(cwd, { work: ctx.config.paths.work, fetch: false });
  if (pre.dirty_outside_sir.length) return fail('preflight', { reason: `working tree has changes outside sir state: ${pre.dirty_outside_sir.slice(0, 5).join(', ')}` });
  if (fs.existsSync(path.join(cwd, '.git', 'rebase-merge')) || fs.existsSync(path.join(cwd, '.git', 'rebase-apply'))) return fail('preflight', { reason: 'a rebase is in progress' });
  if (here) steps.push(`committing on the current branch ${branch}`);
  else if (branch === def) {
    const name = `fix/${finding.id.toLowerCase()}`;
    if (!dryRun) {
      const r = gitc(cwd, ['checkout', '-q', '-b', name]);
      if (r.code !== 0) return fail('branch', { reason: r.out });
    }
    steps.push(`created branch ${name}`);
    branch = name;
  }
  const diff = path.resolve(ctx.root, proposal.diff_path);
  const testSrc = path.resolve(ctx.root, proposal.test_path);
  // Proposals live inside the repo (.sir/runs/fix); a test-like name would be collected by the repo's
  // own test runner during the suite run. Require the neutral .regression name.
  if (/\.(test|spec)\.[cm]?[jt]sx?$|(^|\/)test_[^/]*\.py$|_test\.(go|py|rb)$/.test(proposal.test_path)) return fail('proposal', { reason: 'proposal test file must be named <finding_id>.regression so test runners do not collect it' });
  if (!fs.existsSync(diff) || !fs.existsSync(testSrc)) return fail('proposal', { reason: 'diff or test file missing' });
  const target = targetOf(testSrc);
  const targetAbs = path.join(cwd, target);
  if (fs.existsSync(targetAbs)) return fail('proposal', { reason: `test target ${target} already exists; choose a new file` });
  const check = gitc(cwd, ['apply', '--check', diff]);
  if (check.code !== 0) return fail('apply-check', { reason: check.out });
  steps.push('patch applies cleanly');
  if (dryRun) return { ok: true, dry_run: true, finding_id: finding.id, mode, branch, test_target: target, steps };

  fs.mkdirSync(path.dirname(targetAbs), { recursive: true });
  fs.copyFileSync(testSrc, targetAbs);
  const before = sh(cwd, proposal.test_command);
  if (before.code === 0) {
    fs.unlinkSync(targetAbs);
    return fail('red', { reason: 'the regression test passes on the unfixed code, so it does not reproduce the finding', output: before.out.slice(-1500) });
  }
  steps.push('regression test fails on current code (red)');
  const ap = gitc(cwd, ['apply', diff]);
  if (ap.code !== 0) { fs.unlinkSync(targetAbs); return fail('apply', { reason: ap.out }); }
  const after = sh(cwd, proposal.test_command);
  const revert = () => { gitc(cwd, ['apply', '-R', diff]); try { fs.unlinkSync(targetAbs); } catch { /* gone */ } };
  if (after.code !== 0) { revert(); return fail('green', { reason: 'the regression test still fails after the fix', output: after.out.slice(-1500) }); }
  steps.push('regression test passes with the fix (green)');
  if (ctx.config.checks.test) {
    const full = checks.run({ name: 'test', command: ctx.config.checks.test, cwd, logsDir: path.join(ctx.runs, 'logs') });
    if (full.result !== 'pass') { revert(); return fail('suite', { reason: 'the full test suite fails with the fix', log: full.log, summary: full.summary }); }
    steps.push('full test suite passes');
  }
  const changed = (gitc(cwd, ['diff', '--name-only']).out || '').split('\n').filter(Boolean);
  const files = [...new Set([...changed, target])];
  const add = gitc(cwd, ['add', '--', ...files]);
  if (add.code !== 0) { revert(); return fail('stage', { reason: add.out }); }
  const msg = `${proposal.commit_message}\n\nFixes-finding: ${finding.id}\nRegression-test: ${target}`;
  const cm = gitc(cwd, ['commit', '-q', '-m', msg]);
  if (cm.code !== 0) { gitc(cwd, ['reset', '-q', '--', ...files]); revert(); return fail('commit', { reason: cm.out }); }
  steps.push(`committed on ${branch}`);
  return { ok: true, finding_id: finding.id, mode, branch, commit: repo.headCommit(cwd), files, test_target: target, steps };
}

module.exports = { apply, targetOf };
