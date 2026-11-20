#!/usr/bin/env node
'use strict';
// Run before opening a pull request. sir has no CI, so this is the only check: lint, unit and e2e tests, plugin
// validation, the eval scaffold check, and the live hands-off cases. hands-off-auto is plan → do;
// hands-off-build is the whole /sir:build chain to a PR (about $1.40 and 5 minutes). They run in parallel, so
// the check takes about as long as the slower one.
//
// The live cases need a Claude session and cost tokens, and they only test what Claude does with sir's prose
// and code. So they run only when the checked tree, compared with where the branch left `main`, touches one of
// LIVE_PATHS; a docs, test or repo-tooling change gets the deterministic checks alone, and the record says so.
// With no `main` to compare with they run.
//
//   node scripts/pr-check.js [--live | --no-live]   force them on, or skip them (a skip does not open a PR)
//
// A pass stamps the tree it checked; scripts/pr-gate.js blocks `gh pr create` without that stamp.
//
// Exit 0 = ready for a PR, 1 = something failed, 3 = the live case was cut short by the usage limit.
const path = require('path');
const { spawnSync } = require('child_process');
const gate = require('./pr-gate');

const ROOT = path.join(__dirname, '..');
// hands-off-yolo (about $3 and 9 minutes) found two real bugs in its first week; it runs with the other two.
// hands-off-yolo-sandboxed (about $5 and 11 minutes) is the only case with the OS sandbox on from the first task: a
// real run in that shape stopped five times before its scaffold had code, and nothing else exercised it.
const LIVE_CASES = ['hands-off-auto', 'hands-off-build', 'hands-off-yolo', 'hands-off-yolo-sandboxed'];

// What a live case can catch a change in: everything that ships with the plugin, and the live harness itself.
const LIVE_PATHS = [
  'skills/', 'agents/', 'hooks/', 'lib/', 'bin/', 'policy/', 'schemas/', 'templates/', 'review/', 'packs/',
  '.claude-plugin/', 'evals-live/', 'scripts/e2e.js', 'scripts/e2e-steps.js', 'scripts/build-eval-scaffolds.js',
  'scripts/eval-scaffolds/',
];

// '' when no file needs the live cases; otherwise says which do.
function liveReason(files) {
  const hits = files.filter((f) => LIVE_PATHS.some((p) => (p.endsWith('/') ? f.startsWith(p) : f === p)));
  if (!hits.length) return '';
  return `changes to ${hits.slice(0, 5).join(', ')}${hits.length > 5 ? ` and ${hits.length - 5} more` : ''}`;
}

// Files that differ between the checked tree and where HEAD left main (renames as both paths); null without main.
// main is origin/main when the local one is behind it (scripts/base-ref.js).
function changedFiles(cwd, tree) {
  const g = (args) => spawnSync('git', args, { cwd, encoding: 'utf8' });
  const ref = require('./base-ref').baseRef(cwd);
  if (!ref) return null;
  const base = g(['merge-base', 'HEAD', ref]);
  if (base.status !== 0) return null;
  const d = g(['diff', '--name-only', '--no-renames', base.stdout.trim(), tree]);
  if (d.status !== 0) return null;
  return d.stdout.split('\n').filter(Boolean);
}

// Whether to run the live cases: { run, reason, notNeeded? }. notNeeded is what the record carries.
function liveMode(argv, files) {
  if (argv.includes('--live')) return { run: true, reason: 'forced (--live)' };
  if (argv.includes('--no-live')) return { run: false, reason: 'skipped (--no-live)' };
  if (files === null) return { run: true, reason: 'no `main` to compare with' };
  const why = liveReason(files);
  if (why) return { run: true, reason: why };
  return { run: false, reason: 'not needed', notNeeded: `no change to ${LIVE_PATHS.join(', ')}` };
}

// scripts/e2e.js arguments: every live case, one runner each.
function liveArgs() {
  return [path.join(ROOT, 'scripts', 'e2e.js'), ...LIVE_CASES, '--parallel', String(LIVE_CASES.length)];
}

const STEPS = [
  ['lint', 'npm', ['run', 'lint']],
  ['unit + e2e tests', 'npm', ['test']],
  ['plugin validation', 'npm', ['run', 'validate']],
  ['eval scaffolds up to date', 'sh', ['-c', 'node scripts/build-eval-scaffolds.js >/dev/null && git diff --exit-code --stat -- evals evals-live']],
];

function run(name, cmd, args) {
  const r = spawnSync(cmd, args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  const ok = r.status === 0;
  const tail = `${r.stdout || ''}${r.stderr || ''}`.trim().split('\n').slice(-6).join(' / ');
  console.log(`${ok ? '✓' : '✗'} ${name}${ok ? '' : `: ${tail}`}`);
  return r.status;
}

// Record the pass for the PR gate, but only if the files did not change while the checks ran.
function stamp(live, tree, notNeeded) {
  if (gate.workingTree(ROOT) !== tree) {
    console.log('! files changed while pr-check ran, so it was not recorded for the PR gate; re-run it');
    return;
  }
  gate.writeStamp(ROOT, { live, tree, notNeeded });
  if (!live && !notNeeded) console.log('! recorded without the live cases: the PR gate still needs a full run (or the owner\'s waiver)');
}

// The catch suite (scripts/catch-suite.js): a branch touching verification or review runs the cases that
// guard them, judged by evals/thresholds.json. It costs tokens, so --no-live skips it as it skips the live
// cases, and a skipped run is not a full pass.
function catchMode(argv, files) {
  const tags = require('./catch-suite').select(files);
  if (!tags.length) return { run: false, tags };
  return { run: !argv.includes('--no-live'), tags };
}

function main(argv) {
  const tree = gate.workingTree(ROOT);
  const files = changedFiles(ROOT, tree);
  const mode = liveMode(argv, files);
  const cm = catchMode(argv, files);
  let live = mode.run;
  let failed = STEPS.map(([n, c, a]) => run(n, c, a)).some((s) => s !== 0);
  let interrupted = false;
  if (live) {
    console.log(`- live hands-off cases run: ${mode.reason}`);
    const s = run(`live: ${LIVE_CASES.join(', ')}`, process.execPath, liveArgs());
    if (s === 3) interrupted = true;
    else if (s !== 0) failed = true;
  } else {
    console.log(mode.notNeeded
      ? `- live hands-off cases not needed: ${mode.notNeeded} since main`
      : '! live hands-off cases skipped (--no-live)');
  }
  if (cm.run && !failed) {
    console.log(`- catch suite runs: this branch touches its paths (${cm.tags.join(', ')})`);
    if (run('catch suite', process.execPath, [path.join(ROOT, 'scripts', 'catch-suite.js'), 'gate']) !== 0) failed = true;
  } else if (cm.tags.length && !cm.run) {
    console.log('! catch suite skipped (--no-live)');
    live = false;
  }
  if (!failed && !interrupted) stamp(live, tree, cm.tags.length && !cm.run ? null : mode.notNeeded);
  console.log(failed ? '\nNot ready for a PR.' : interrupted ? '\nLive case cut short by the usage limit; re-run after the reset.' : '\nReady for a PR.');
  return failed ? 1 : interrupted ? 3 : 0;
}

if (require.main === module) process.exit(main(process.argv.slice(2)));
module.exports = { catchMode, STEPS, LIVE_CASES, LIVE_PATHS, liveArgs, liveReason, changedFiles, liveMode };
