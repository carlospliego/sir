'use strict';
// G24 (GAPS.md): the gate assumed every `cd` succeeds. `cd /tmp/x; rm -rf src` was judged in /tmp/x, a scratch
// area, but when /tmp/x is missing the cd fails and `rm -rf src` runs in the repository. A segment after a `cd` the
// gate cannot be sure of is now judged in every directory it may run in. A `cd` is sure when the rest of the command
// runs only if it succeeded (`cd x && …`, `cd x || exit`, `set -e`).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const policy = require('../lib/policy');
const { initRepo, git } = require('./helpers');

function repoIn(mode) {
  const dir = initRepo({ 'src/a.js': 'x' });
  fs.writeFileSync(path.join(dir, '.sir/policy.yaml'), `version: 1\nmode: ${mode}\n`);
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'init');
  git(dir, 'checkout', '-q', '-b', 'feat');
  return dir;
}
const REPOS = { warn: repoIn('warn'), enforce: repoIn('enforce') };
const T = path.join(fs.realpathSync(os.tmpdir()), `sir-g24-${process.pid}`);
const decide = (mode, command, extra = {}) => policy.evaluate({ toolName: 'Bash', toolInput: { command }, cwd: REPOS[mode], sessionId: 's', ...extra }).decision;

for (const mode of Object.keys(REPOS)) {
  test(`G24 (${mode}): after a cd that may fail, the next command is judged where it would run then too`, () => {
    for (const c of [
      `cd ${T}; rm -rf src`,
      `cd ${T}\nrm -rf src`,
      `cd ${T} && true; rm -rf src`,
      `(cd ${T} && true); rm -rf src`,
      `cd ${T} || true; rm -rf src`,
      `pushd ${T}; rm -rf src`,
      `cd ${T} && pushd ${REPOS[mode]} && rm -rf src`,
      `cd ${T} && cd - && rm -rf src`,
      `cd ${T} && cd $X && rm -rf src`,
      `cd ${T} && popd && rm -rf src`,
      `cd ${T} && $E ${REPOS[mode]} && rm -rf src`,
    ]) assert.equal(decide(mode, c), 'deny', c);
  });

  test(`G24 (${mode}): a cd the rest of the command depends on is still trusted`, () => {
    for (const c of [
      `cd ${T} && rm -rf src`,
      `cd ${T} && rm -rf src && ls | wc -l`,
      `cd ${T} || exit 1; rm -rf src`,
      `set -e; cd ${T}; rm -rf src`,
      `(cd ${T} && rm -rf src)`,
      `mkdir -p ${T} && cd ${T} && rm -rf src`,
      `cd src; ls`,
      `cd src; npm test`,
    ]) assert.notEqual(decide(mode, c), 'deny', c);
  });

  test(`G24 (${mode}): a read-only agent cannot reach the repository through a cd that fails`, () => {
    const refuter = { agentType: 'sir:ac-refuter' };
    assert.equal(decide(mode, `cd ${T}; echo x > src/a.js`, refuter), 'deny');
    assert.notEqual(decide(mode, `cd ${T} && echo x > src/a.js`, refuter), 'deny');
  });
}

// /security-review, round 1: errexit does not make every cd sure, and a subshell's cd stays in the subshell.
for (const mode of Object.keys(REPOS)) {
  test(`review round 1 (${mode}): set -e, return and subshells`, () => {
    for (const c of [
      `set -e; cd ${T} || true; rm -rf src`,
      `set -e; cd ${T} && :; rm -rf src`,
      `set -e; set +e; cd ${T}; rm -rf src`,
      `set +o errexit; cd ${T}; rm -rf src`,
      `( true; set -e ); cd ${T}; rm -rf src`,
      `set -e; if cd ${T}; then :; fi; rm -rf src`,
      `set -e; ! cd ${T}; rm -rf src`,
      `f() { set -e; }; cd ${T}; rm -rf src`,
      `cd ${T} || return; rm -rf src`,
      `(cd ${T} || exit); rm -rf src`,
      `(cd ${T} && rm -rf x) && rm -rf src`,
      `(cd ${T}) && rm -rf src`,
      `set -e; (cd ${T}); rm -rf src`,
    ]) assert.equal(decide(mode, c), 'deny', c);
    for (const c of [`set -e; cd ${T}; rm -rf src`, `set -euo pipefail; cd ${T}; rm -rf src`, `set -o errexit; cd ${T}; rm -rf src`, `(cd ${T} || exit; rm -rf src)`]) {
      assert.notEqual(decide(mode, c), 'deny', c);
    }
  });
}

// Adversarial round 2 (a regression in this branch): paths were resolved textually, so `..` after a symlink in a
// scratch area that points at the repository looked like scratch. The kernel resolves `..` after following the link.
for (const mode of Object.keys(REPOS)) {
  test(`round 2 (${mode}): a path through a symlink is judged where it really leads`, () => {
    const repoDir = REPOS[mode];
    const base = path.basename(repoDir);
    const L = path.join(fs.realpathSync(os.tmpdir()), `sir-g24-link-${process.pid}-${mode}`);
    try { fs.unlinkSync(L); } catch { /* none yet */ }
    fs.symlinkSync(path.join(repoDir, 'src'), L); // L/.. is the repository
    try {
      for (const c of [
        `cd -P ${L}/.. && rm -rf src`,
        `cd ${L} && rm -rf ../src`,
        `rm -rf ${L}/../src`,
        `cd ${L}/.. && rm -rf ${base}/src`,
      ]) assert.equal(decide(mode, c), 'deny', c);
      assert.equal(decide(mode, `cd -P ${L}/.. && touch src/a.js`, { agentType: 'sir:ac-refuter' }), 'deny');
      assert.equal(decide(mode, `touch ${L}/../src/a.js`, { agentType: 'sir:ac-refuter' }), 'deny');
      // a plain scratch path with `..` stays scratch, and a missing component left by `..` does not stop resolution
      assert.equal(policy.canon(`/sir-g24-nope/../${path.relative('/', fs.realpathSync(os.tmpdir()))}`), fs.realpathSync(os.tmpdir()));
      assert.equal(policy.canon('/sir-g24-nope/../tmp'), fs.realpathSync('/tmp'));
      assert.notEqual(decide(mode, `rm -rf ${T}/a/../b`), 'deny');
    } finally { fs.unlinkSync(L); }
  });
}
