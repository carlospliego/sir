#!/usr/bin/env node
'use strict';
// Run before opening a pull request. sir has no CI, so this is the only check: lint, unit and e2e tests, plugin
// validation, the eval scaffold check, and the live hands-off cases (they need a Claude session and cost tokens; --no-live skips them and says so). hands-off-auto is
// plan → do; hands-off-build is the whole /sir:build chain to a PR (about $1.40 and 5 minutes). They run
// in parallel, so the check takes about as long as the slower one.
//
//   node scripts/pr-check.js [--no-live]
//
// A pass stamps the tree it checked; scripts/pr-gate.js blocks `gh pr create` without that stamp.
//
// Exit 0 = ready for a PR, 1 = something failed, 3 = the live case was cut short by the usage limit.
const path = require('path');
const { spawnSync } = require('child_process');
const gate = require('./pr-gate');

const ROOT = path.join(__dirname, '..');
const LIVE_CASES = ['hands-off-auto', 'hands-off-build'];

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
function stamp(live, tree) {
  if (gate.workingTree(ROOT) !== tree) {
    console.log('! files changed while pr-check ran, so it was not recorded for the PR gate; re-run it');
    return;
  }
  gate.writeStamp(ROOT, { live, tree });
  if (!live) console.log('! recorded without the live cases: the PR gate still needs a full run (or the owner\'s waiver)');
}

function main(argv) {
  const live = !argv.includes('--no-live');
  const tree = gate.workingTree(ROOT);
  let failed = STEPS.map(([n, c, a]) => run(n, c, a)).some((s) => s !== 0);
  let interrupted = false;
  if (live) {
    const s = run(`live: ${LIVE_CASES.join(', ')}`, process.execPath, liveArgs());
    if (s === 3) interrupted = true;
    else if (s !== 0) failed = true;
  } else {
    console.log('! live hands-off cases skipped (--no-live)');
  }
  if (!failed && !interrupted) stamp(live, tree);
  console.log(failed ? '\nNot ready for a PR.' : interrupted ? '\nLive case cut short by the usage limit; re-run after the reset.' : '\nReady for a PR.');
  return failed ? 1 : interrupted ? 3 : 0;
}

if (require.main === module) process.exit(main(process.argv.slice(2)));
module.exports = { STEPS, LIVE_CASES, liveArgs };
