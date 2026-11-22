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

// The repo paths a unified diff touches (its --- a/ and +++ b/ lines).
function diffPaths(text) {
  const out = new Set();
  for (const m of text.matchAll(/^(?:---|\+\+\+) (?:[ab]\/)?(\S+)/gm)) if (m[1] !== '/dev/null') out.add(m[1]);
  return out;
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
  // The red-green proof runs project tools here; with no dependencies installed it proves nothing (lib/deps.js).
  if (!dryRun) { try { const dep = require('./deps').ensure(ctx); if (dep.ran) steps.push(`dependencies installed (${dep.command}: ${dep.result})`); } catch { /* the proof reports what is missing */ } }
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
  // A coverage finding (the testing specialist: an untested branch) has no code to fix: its proposal has no diff
  // and names a mutant instead, and its red step is the test failing when the code it covers is broken.
  const coverage = !proposal.diff_path;
  if (coverage && finding.specialist !== 'testing') return fail('proposal', { reason: 'only a testing finding (a coverage gap) may come without a diff: this finding needs a code fix' });
  if (coverage && !(proposal.mutant && proposal.mutant.file && proposal.mutant.find && typeof proposal.mutant.replace === 'string')) return fail('proposal', { reason: 'a proposal without a diff needs a mutant {file, find, replace} that breaks the code the test covers: the red step runs the test on it' });
  const diff = coverage ? null : path.resolve(ctx.root, proposal.diff_path);
  const testSrc = path.resolve(ctx.root, proposal.test_path);
  // Proposals live inside the repo (.sir/runs/fix); a test-like name would be collected by the repo's
  // own test runner during the suite run. Require the neutral .regression name.
  if (/\.(test|spec)\.[cm]?[jt]sx?$|(^|\/)test_[^/]*\.py$|_test\.(go|py|rb)$/.test(proposal.test_path)) return fail('proposal', { reason: 'proposal test file must be named <finding_id>.regression so test runners do not collect it' });
  if ((diff && !fs.existsSync(diff)) || !fs.existsSync(testSrc)) return fail('proposal', { reason: 'diff or test file missing' });
  const target = targetOf(testSrc);
  const targetAbs = path.join(cwd, target);
  if (fs.existsSync(targetAbs)) return fail('proposal', { reason: `test target ${target} already exists; choose a new file` });
  if (diff && diffPaths(fs.readFileSync(diff, 'utf8')).has(target)) return fail('proposal', { reason: `the diff touches ${target}, the regression test's target: the test goes only in the .regression file, and the diff holds only the code fix` });
  if (coverage) return applyCoverage({ cwd, ctx, proposal, finding, target, targetAbs, testSrc, dryRun, branch, steps, fail, mode });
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
    const full = checks.run({ name: 'test', command: ctx.config.checks.test, cwd, logsDir: path.join(ctx.runs, 'logs'), resources: (ctx.config.check_resources || {}).test, locksDir: checks.locksDirOf(ctx.runs) });
    if (full.result !== 'pass') { revert(); return fail('suite', { reason: 'the full test suite fails with the fix', log: full.log, summary: full.summary }); }
    steps.push('full test suite passes');
  }
  // Every path the patch touches, not only the tracked files git diff lists: a file the fix creates is untracked, and
  // left out, the commit imports a file it does not carry (5.26.2: in project E's run a fix committed finish.ts
  // importing a new save-reply.ts it never committed; ship caught it before the push).
  const changed = (gitc(cwd, ['diff', '--name-only']).out || '').split('\n').filter(Boolean);
  const created = [...diffPaths(fs.readFileSync(diff, 'utf8'))].filter((p) => !changed.includes(p) && fs.existsSync(path.join(cwd, p)));
  const files = [...new Set([...changed, ...created, target])];
  const add = gitc(cwd, ['add', '--', ...files]);
  if (add.code !== 0) { revert(); return fail('stage', { reason: add.out }); }
  const msg = `${proposal.commit_message}\n\nFixes-finding: ${finding.id}\nRegression-test: ${target}`;
  const cm = gitc(cwd, ['commit', '-q', '-m', msg]);
  if (cm.code !== 0) { gitc(cwd, ['reset', '-q', '--', ...files]); revert(); return fail('commit', { reason: cm.out }); }
  steps.push(`committed on ${branch}`);
  return { ok: true, finding_id: finding.id, mode, branch, commit: repo.headCommit(cwd), files, test_target: target, steps };
}

// Coverage: red on a mutant copy (lib/mutant.js, under $TMPDIR; the checkout is never touched), green and the
// suite on the code, and only the test is committed.
function applyCoverage({ cwd, ctx, proposal, finding, target, targetAbs, testSrc, dryRun, branch, steps, fail, mode }) {
  const mu = proposal.mutant;
  const made = require('./mutant').make({ src: cwd, file: mu.file, find: mu.find, replace: mu.replace, name: `fix-${finding.id}` });
  if (!made.ok) return fail('red', { reason: `mutant: ${made.reason}` });
  let red;
  try {
    fs.mkdirSync(path.dirname(path.join(made.dir, target)), { recursive: true });
    fs.copyFileSync(testSrc, path.join(made.dir, target));
    red = sh(made.dir, proposal.test_command);
  } finally { fs.rmSync(made.dir, { recursive: true, force: true }); }
  if (red.code === 0) return fail('red', { reason: `the regression test passes on a mutant of ${mu.file} (${JSON.stringify(mu.find)} → ${JSON.stringify(mu.replace)}), so it does not cover the code the finding names`, output: red.out.slice(-1500) });
  steps.push(`regression test fails when ${mu.file} is broken (red, on a mutant)`);
  if (dryRun) return { ok: true, dry_run: true, finding_id: finding.id, mode, branch, test_target: target, steps };
  fs.mkdirSync(path.dirname(targetAbs), { recursive: true });
  fs.copyFileSync(testSrc, targetAbs);
  const revert = () => { try { fs.unlinkSync(targetAbs); } catch { /* gone */ } };
  const green = sh(cwd, proposal.test_command);
  if (green.code !== 0) { revert(); return fail('green', { reason: 'the regression test fails on the code as it is: a coverage test must pass there', output: green.out.slice(-1500) }); }
  steps.push('regression test passes on the code (green)');
  if (ctx.config.checks.test) {
    const full = checks.run({ name: 'test', command: ctx.config.checks.test, cwd, logsDir: path.join(ctx.runs, 'logs'), resources: (ctx.config.check_resources || {}).test, locksDir: checks.locksDirOf(ctx.runs) });
    if (full.result !== 'pass') { revert(); return fail('suite', { reason: 'the full test suite fails with the new test', log: full.log, summary: full.summary }); }
    steps.push('full test suite passes');
  }
  const add = gitc(cwd, ['add', '--', target]);
  if (add.code !== 0) { revert(); return fail('stage', { reason: add.out }); }
  const msg = `${proposal.commit_message}\n\nFixes-finding: ${finding.id}\nRegression-test: ${target}`;
  const cm = gitc(cwd, ['commit', '-q', '-m', msg]);
  if (cm.code !== 0) { gitc(cwd, ['reset', '-q', '--', target]); revert(); return fail('commit', { reason: cm.out }); }
  steps.push(`committed on ${branch}`);
  return { ok: true, finding_id: finding.id, mode, branch, commit: repo.headCommit(cwd), files: [target], test_target: target, steps };
}

module.exports = { apply, targetOf, diffPaths };
