'use strict';
// 5.26.2: the gate expanded $TMPDIR and $HOME to the session's own directories whatever the command did to them, so a
// read-only agent could write anywhere through a temp path it had pointed elsewhere (`TMPDIR=/etc; echo x >
// $TMPDIR/passwd`), and a single-quoted `'$TMPDIR/f'` (a directory named `$TMPDIR` under the current one) read as the
// temp root. Found while reviewing the gate's 5.26.2 loosening for agent probes in temp copies.
const test = require('node:test');
const assert = require('node:assert/strict');
const policy = require('../lib/policy');
const { initRepo, git } = require('./helpers');

const dir = initRepo({ 'src/a.js': 'x' });
git(dir, 'add', '-A');
git(dir, 'commit', '-q', '-m', 'init');
const run = (command, agentType = 'sir:review-specialist') => policy.evaluate({ toolName: 'Bash', toolInput: { command }, cwd: dir, sessionId: 's', agentType });

test('a $TMPDIR or $HOME the command reassigns is not the session\'s: writes through it deny', () => {
  for (const c of [
    'TMPDIR=/etc; echo x > $TMPDIR/passwd', 'TMPDIR=/etc && echo x > $TMPDIR/passwd', 'export TMPDIR=/etc; echo x > $TMPDIR/passwd',
    'declare TMPDIR=/etc; cp a $TMPDIR/b', 'for TMPDIR in /etc; do echo x > $TMPDIR/passwd; done', ': ${TMPDIR:=/etc}; echo x > $TMPDIR/passwd',
    ': ${TMPDIR=/etc}; echo x > $TMPDIR/passwd', 'read TMPDIR <<< /etc; echo x > $TMPDIR/passwd', 'echo $(TMPDIR=/etc; echo x > $TMPDIR/passwd)',
    "eval 'TMPDIR=/etc'; echo x > $TMPDIR/passwd", 'TMPDIR+=/../../etc; echo x > $TMPDIR/passwd',
    'TMPDIR=/etc; D=$(mktemp -d); echo x > $D/f', 'HOME=/etc; echo x > $HOME/passwd', 'HOME=/etc; echo x > ~/passwd',
  ]) assert.equal(run(c).decision, 'deny', c);
});

test('a child-only prefix (TMPDIR=$D node x) leaves this shell\'s $TMPDIR alone; plain temp writes still pass', () => {
  for (const c of [
    'echo x > $TMPDIR/sir-probe/f', 'echo x > "$TMPDIR/sir-probe/f"', 'echo x > ${TMPDIR}/sir-probe/f',
    'D=$(mktemp -d); TMPDIR=$D node -e 1 > $D/out.txt', 'TMPDIR=$TMPDIR/x node -e 1; echo x > $TMPDIR/sir-probe/f',
    'D=$(mktemp -d); echo x > $D/f', 'echo $HOME; echo x > $TMPDIR/sir-probe/f',
    'rm -rf ${TMPDIR:-/tmp}/sir-probe-x', 'echo x > "${TMPDIR:-/tmp}/sir-probe/f"',
  ]) assert.notEqual(run(c).decision, 'deny', c);
});

test('a single-quoted $TMPDIR is a directory of that name here, not the temp root', () => {
  for (const c of ["echo x > '$TMPDIR/f'", "cp a '$TMPDIR'/f", "cp a '$TMPDIR/f'", "touch '$TMPDIR/f'", "echo x > '${TMPDIR}/f'", 'cp a \\$TMPDIR/f', 'echo x > "\\$TMPDIR/f"', "cp a $'$TMPDIR/f'"]) {
    assert.equal(run(c).decision, 'deny', c);
  }
});

test('a reassigned $HOME still names the real home for the credential rules', () => {
  for (const c of ['HOME=/x; cat ~/.ssh/id_ed25519', 'HOME=/x; cat $HOME/.aws/credentials', 'export HOME=/x; cat ~/.git-credentials']) {
    assert.equal(run(c, null).rule, 'credential-read', c);
  }
});
