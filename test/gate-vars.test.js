'use strict';
// B1 (docs/roadmap.md, Phase 2): the gate resolves `NAME=<literal path>` set earlier in the same command. Unresolved
// shell variables were the largest single cause of gate denials in project A (26 of 70) and project B (28 of 104):
// `D=<temp dir>; rm -rf $D` was judged as `rm -rf ./$D`, a path in the repository. A resolved variable must get
// exactly the decision its literal path gets, and anything the gate cannot be sure of stays unresolved, so it
// fails closed as before: reassignment, assignments inside subshells, groups, loops and conditionals, `$(...)`, globs, unset
// variables, builtins that can set a variable, arithmetic, quoting that makes `$` literal, and zsh modifiers.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const policy = require('../lib/policy');
const shell = require('../lib/shell');
const { initRepo, git } = require('./helpers');

const repoDir = initRepo({ 'src/a.js': 'x', '.env': 'SECRET=1' });
git(repoDir, 'add', '-A');
git(repoDir, 'commit', '-q', '-m', 'init');
const T = path.join(fs.realpathSync(os.tmpdir()), `sir-b1-${process.pid}`);

const evaluate = (command, extra = {}) => policy.evaluate({ toolName: 'Bash', toolInput: { command }, cwd: repoDir, sessionId: 's', ...extra });
const rmHit = (command) => evaluate(command).findings.some((f) => (f.hits || []).includes('rm-recursive'));
const refuter = (command) => evaluate(command, { agentType: 'sir:ac-refuter' }).decision;

test('B1: a variable set to a literal temp path gets the decision of that path', () => {
  assert.equal(rmHit(`rm -rf ${T}`), false, 'the literal is allowed');
  for (const c of [
    `D=${T}; rm -rf $D`,
    `D=${T}; rm -rf "$D"`,
    `D=${T}; rm -rf "\${D}"`,
    `D=${T}; rm -rf \${D}`,
    `D=${T} && rm -rf $D/sub`,
    `D="${T}"; rm -rf "$D/sub dir"`,
    `D='${T}'; rm -rf $D`,
    `cd src && D=${T} && rm -rf $D`,
    'D=$TMPDIR/sir-b1-x; rm -rf $D',
    `set -euo pipefail; D=${T}; mkdir -p $D; rm -rf $D`,
    `D=${T}\nmkdir -p $D\nrm -rf $D`,
    `D=${T}; true || echo no; rm -rf $D`,
    `D=${T}; bash -c "rm -rf $D"`,
  ]) assert.equal(rmHit(c), false, c);
});

test('B1: a resolved variable is judged as its path, so a repo path stays denied', () => {
  assert.equal(rmHit('D=src; rm -rf $D'), true);
  assert.equal(rmHit(`D=${T}/../../../../../..; rm -rf $D`), true, "above every scratch root");
  assert.equal(rmHit('D=.; rm -rf $D/src'), true);
  // A read-only agent may write to a temp copy, not to the repository.
  assert.notEqual(refuter(`D=${T}; mkdir -p $D && cp -R src $D/copy && echo x > $D/copy/a.js`), 'deny');
  assert.equal(refuter('D=src; echo x > $D/a.js'), 'deny');
  assert.equal(refuter(`D=${T}; F=-v; N=D; printf $F $N src; echo x > $D/a.js`), 'deny', 'printf -v through expansions');
  assert.equal(refuter(`D=${T} env; touch $D${path.join(repoDir, 'src', 'a.js')}`), 'deny', 'a wrapper keeps D out of this shell');
  assert.equal(refuter(`D=${T}; cd $D && echo x > ${path.join(repoDir, 'src', 'a.js')}`), 'deny');
  // Resolution also sees secrets it used to miss.
  assert.equal(evaluate('F=.env; cat $F').findings.some((f) => (f.hits || []).includes('secret-read')), true);
});

test('B1: anything the gate cannot be sure of stays unresolved and denied', () => {
  for (const c of [
    // unset, reassigned, or assigned only for one command (which expands $D before the assignment)
    'rm -rf $D', `D=${T}; D=src; rm -rf $D`, `D=${T} rm -rf $D`, `env D=${T} rm -rf $D`,
    // subshells, groups, functions, loops, conditionals
    `(D=${T}); rm -rf $D`, `{ D=${T}; }; rm -rf $D`, `f() { D=src; }; D=${T}; f; rm -rf $D`,
    `for D in ${T} src; do rm -rf $D; done`, `if true; then D=${T}; fi; rm -rf $D`, `while false; do D=${T}; done; rm -rf $D`,
    `D=${T}; case x in x) D=src;; esac; rm -rf $D`,
    // the assignment may not have run
    `true || D=${T}; rm -rf $D`, `false && D=${T}; rm -rf $D`, `cd nowhere && D=${T}; rm -rf $D`,
    `true ||\nD=${T}\nrm -rf $D`, `true &&\n  # comment\nD=${T}; rm -rf $D`,
    // pipelines and background jobs run the assignment in a subshell
    `D=${T} | cat; rm -rf $D`, `cat /dev/null | D=${T}; rm -rf $D`, `D=${T} & rm -rf $D`, `D=${T} &\nrm -rf $D`, `D=${T} && sleep 0 & rm -rf $D`,
    // values that are not a literal path
    // ($(mktemp -d) resolves since 5.24.0: test/gate-yolo-box.test.js; as does its backtick form)
    `D=${T}/*; rm -rf $D`, `D="${T} src"; rm -rf $D`, 'D=~/x; rm -rf $D',
    `D='$TMPDIR/x'; rm -rf $D`, `X=${T}; D=$X/y; rm -rf $D`, 'D=; rm -rf $D/src',
    // quoting that makes $ literal
    `D=${T}; rm -rf '$D'`, `D=${T}; rm -rf \\$D`, `D=${T}; rm -rf "\\$D"`, `D=${T}; rm -rf "$"D`, `D=${T}; rm -rf $'D'`,
    // a word that also holds an unresolved expansion
    `D=${T}; rm -rf $D/$X`, `D=${T}; rm -rf $D/$(echo ../..)`, `D=${T}; rm -rf "$D"x`, `D=${T}; rm -rf ~$D`,
    // zsh modifiers and subscripts change what $D expands to
    `D=${T}; rm -rf $D:h`, `D=${T}; rm -rf "$D:h:h"`, `D=${T}; rm -rf $D[1]`,
    // builtins and expansions that can set D
    `D=${T}; unset D; rm -rf $D`, `D=${T}; read D <<< src; rm -rf $D`, `D=${T}; export D=src; rm -rf $D`,
    `D=${T}; declare -n R=D; R=src; rm -rf $D`, `D=${T}; local D=src; rm -rf $D`, `D=${T}; printf -v D src; rm -rf $D`,
    `D=${T}; let D=0; rm -rf $D`, `D=${T}; : $((D=0)); rm -rf $D`, `D=${T}; [[ 1 -eq D=0 ]]; rm -rf $D`, `D=${T}; a[D=0]=1; rm -rf $D`,
    `D=${T}; : "\${D::=src}"; rm -rf $D`, `D=${T}; trap 'D=src' DEBUG; rm -rf $D`, `D=${T}; eval 'D=src'; rm -rf $D`,
    `D=${T}; source ./x.sh; rm -rf $D`, `D=${T}; . ./x.sh; rm -rf $D`, `D=${T}; wait -p D; rm -rf $D`, `D=${T}; getopts a D; rm -rf $D`,
    `D=${T}; mapfile D < /dev/null; rm -rf $D`, `D=${T}; alias rm=echo; rm -rf $D`, `D=${T}; D+=/../../..; rm -rf $D`,
    `D=${T}; cat <<EOF\n$((D=0))\nEOF\nrm -rf $D`, `D=${T}; setopt globsubst; rm -rf $D`, `D=${T}; set -k; rm -rf $D`,
    // variables the shell itself reads or rewrites
    `IFS=/; D=${T}; rm -rf $D`, `PWD=${T}; rm -rf $PWD`, `TMPDIR=src; D=$TMPDIR; rm -rf $D`, `HOME=src; D=$HOME; rm -rf $D`,
    `SECONDS=${T}; rm -rf $SECONDS`, `CDPATH=${T}; D=${T}; rm -rf $D`,
    // a builtin whose option or target name comes from an expansion (security review): printf -v, zsh zformat
    `D=${T}; F=-v; N=D; printf $F $N %s src; rm -rf $D`, `D=${T}; N=D; zformat -f $N src; rm -rf $D`, `D=${T}; N=D; builtin printf -v $N src; rm -rf $D`,
    `D=${T}; F=-p; N=D; wait $F $N; rm -rf $D`, `D=${T}; N=D; getln $N; rm -rf $D`, `D=${T}; X=printf; $X -v D src; rm -rf $D`,
    // adversarial review: a wrapper keeps the assignment out of this shell (F1); an outer shell expands $D first (F2);
    // zsh specials (F3); zsh drops an assignment whose redirection fails (F4); a wrapper's options hide a setter (F5)
    `env D=${T}; rm -rf $D/`, `D=${T} env; rm -rf $D/`, `D=${T} nohup; rm -rf $D/`, `D=${T} command; rm -rf $D/`, `sudo D=${T}; rm -rf $D/`,
    `bash -c "D=${T}; rm -rf $D/"`, `zsh -c "D=${T} && rm -rf $D/Users"`, `bash <<EOF\nD=${T}; rm -rf $D/\nEOF`,
    `KEYBOARD_HACK=${T}; rm -rf $KEYBOARD_HACK/Users`, `USERNAME=${T}; rm -rf $USERNAME`, `histchars=${T}; rm -rf $histchars`,
    `D=${T} </nonexistent; rm -rf $D/`, `D=${T} >/nonexistent/dir/f; rm -rf $D/`, `D=${T} 2>/nonexistent/f; rm -rf $D/`,
    `D=${T}; command -p source /dev/stdin <<< 'D=/Users'; rm -rf $D/`, `D=${T}; time -p source ./x.sh; rm -rf $D/`, `D=${T}; command -p . ./x.sh; rm -rf $D/`,
    `D=${T}; compgen -VD x; rm -rf $D`, `D=${T}; cat <<< D=src; rm -rf $D`,
    // second adversarial pass: zsh's nocorrect and - precommand modifiers hid eval
    `D=${T}; N=D=/Users; nocorrect eval "$N"; rm -rf $D/`, `D=${T}; N=D=/Users; - eval "$N"; rm -rf $D/`, `D=${T}; N=D=; nocorrect eval "$N"; rm -rf $D/`,
  ]) assert.equal(rmHit(c), true, c);
});

// A verifier checking "after npm ci, npm run build exits 0" in a temp copy was denied 10 times (project C): any subshell
// in the command switched variable resolution off, so its `rm -rf $D` read as a path in the repository, and the deny
// told it only to report, so a sound criterion went UNCLEAR.
const verifier = (command) => evaluate(command, { agentType: 'sir:ac-verifier' });
test('B1: a subshell between the assignment and the use keeps the variable resolved; its own assignments never leak', () => {
  const copy = `D=${T}/probe; rm -rf $D; mkdir -p $D; cp -R . $D; `;
  for (const c of [
    copy + 'cd $D && (npm ci && npm run build) > /tmp/ac.txt 2>&1; echo exit=$?',
    copy + '(cd $D && npm ci) > /tmp/ci.txt 2>&1; rm -rf $D',
    `D=${T}; (true); rm -rf $D`,
    `D=${T}; (cd src; ls) && rm -rf $D/sub`,
    // A { } group that assigns nothing changes no variable (test/gate-agent-probes.test.js).
    `D=${T}; { cd $D; }; rm -rf $D`,
  ]) {
    assert.equal(rmHit(c), false, c);
    assert.notEqual(verifier(c).decision, 'deny', c);
  }
  for (const c of [
    `(D=${T}); rm -rf $D`, `(D=${T}; true); rm -rf $D`, `D=src; (D=${T}); rm -rf $D`, `D=${T}; (D=src); rm -rf $D`,
    `D=${T}; (( D = 5 )); rm -rf $D`, `D=${T}; ((D=5)); rm -rf $D`,
    `D=${T}; (cd $D) && rm -rf src`, `D=${T}; { D=src; }; rm -rf $D`, `D=${T}; { cd $D; }; rm -rf src`,
  ]) assert.equal(rmHit(c), true, c);
  assert.equal(verifier(`D=${T}; (cd $D; echo x > ${path.join(repoDir, 'src', 'a.js')})`).decision, 'deny', 'a repo write inside the subshell stays denied');
});

test('B1: a plain for loop with nothing assigned in its body keeps earlier variables resolved; its own never does', () => {
  for (const c of [
    `D=${T}; rm -rf $D; mkdir -p $D; cd $D && npm ci; for p in a b; do echo $p; find $D/$p -name '*.js' | head -3; done`,
    `D=${T}; for p in a b; do ls $D/$p; done; rm -rf $D`,
    `D=${T}; for p in a b; do ls $p; done > /tmp/o.txt; rm -rf $D/sub`,
  ]) {
    assert.equal(rmHit(c), false, c);
    assert.notEqual(verifier(c).decision, 'deny', c);
  }
  for (const c of [
    `D=${T}; for p in a; do D=src; done; rm -rf $D`, `for p in a; do D=${T}; done; rm -rf $D`,
    `D=${T}; for D in src; do :; done; rm -rf $D`, `D=${T}; for p in a; do for q in b; do :; done; done; rm -rf $D`,
    `D=${T}; for p in a; do rm -rf $p; done`, `D=${T}; for p in a; do if true; then D=src; fi; done; rm -rf $D`,
    `D=${T}; while false; do :; done; rm -rf $D`, `D=${T}; for p in a; do read D; done; rm -rf $D`,
    `D=${T}; for p; do :; done; rm -rf $D`,
  ]) assert.equal(rmHit(c), true, c);
  assert.equal(verifier(`cd ${T} && for p in a b; do echo x >> pkg/$p/i.ts; done`).decision, 'deny', 'a write through the loop variable stays unplaced');
});

test('a read-only agent\'s denial names the write it blocked and the forms that pass, not just "report instead"', () => {
  const r = verifier(`cd ${T} && for p in a b; do echo x >> pkg/$p/i.ts; done`);
  assert.equal(r.decision, 'deny');
  assert.match(r.reason, /write: /, 'names the blocked write');
  assert.match(r.reason, /\$TMPDIR or \/tmp/);
  assert.match(r.reason, /not a loop variable, \$\$, \$\(…\)/);
  assert.match(r.reason, /chain with &&/);
  assert.match(r.reason, /sir checks run <name> --cwd <copy>/);
  assert.match(r.reason, /sir verify mutant/);
  assert.doesNotMatch(r.reason, /Report what you found instead/);
});

// G23 reversed this: a command word set once to a literal now resolves, and gets exactly the literal's decision.
test('B1/G23: a variable that is the command resolves to it, as the literal command', () => {
  const a = evaluate(`R=${T}/run.sh; $R`);
  const b = evaluate(`${T}/run.sh`);
  assert.deepEqual([a.decision, a.class], [b.decision, b.class]);
  assert.equal(a.findings.some((f) => (f.hits || []).includes('opaque-shell')), false);
});

test('shell parser: a line break after && || | or & continues the list', () => {
  const seps = (c) => shell.parse(c).map((s) => s.sepBefore);
  assert.deepEqual(seps('a &&\nb'), ['start', '&&']);
  assert.deepEqual(seps('a ||\n  # note\nb'), ['start', '||']);
  assert.deepEqual(seps('a |\nb'), ['start', '|']);
  assert.equal(shell.parse('echo x |\nbash')[1].pipedFrom, true);
  assert.deepEqual(seps('a &\nb'), ['start', '&']);
  assert.deepEqual(seps('a\nb'), ['start', '\n']);
});

test('shell parser: records which $NAME references the shell expands', () => {
  const [s] = shell.parse(`rm -rf $D "$E/x" "\${F}" '$G' \\$H "$"I $'J' $K:h`);
  assert.deepEqual(s.argvParams.map((ps) => ps.map((p) => p.name)), [[], [], ['D'], ['E'], ['F'], [], [], [], [], ['K']]);
});

// Found while building B1: the parser took a leading shell keyword as the command, so every rule missed what
// followed it. `for x in a; do rm -rf src; done` and `if true; then rm -rf src; fi` were allowed.
test('shell keywords no longer hide the command after them', () => {
  for (const c of [
    'for x in a; do rm -rf src; done', 'if true; then rm -rf src; fi', 'if false; then :; else rm -rf src; fi',
    'if false; then :; elif true; then rm -rf src; fi', 'while true; do rm -rf src; done', 'until false; do rm -rf src; done',
    '! rm -rf src', 'if rm -rf src; then :; fi', 'while rm -rf src; do :; done', 'time rm -rf src', 'nocorrect rm -rf src', '- rm -rf src',
  ]) assert.equal(rmHit(c), true, c);
  assert.equal(evaluate('while true; do git push --force; done').decision, 'deny');
  assert.deepEqual(shell.parse('if true; then rm -rf src; fi').map((s) => s.cmd), ['true', 'rm', 'fi']);
});

// B2: verifiers, refuters and review specialists try a change only in a copy under $TMPDIR. The commands their
// instructions give must pass the gate for them, and the same change in the repository must not.
test('B2: the copy commands the read-only agents are told to use pass the gate; the same edit in the repo does not', () => {
  const copy = 'D=$TMPDIR/sir-probe-demo; rm -rf $D; mkdir -p $D; cp -R . $D';
  const mutate = "D=$TMPDIR/sir-probe-demo; sed -i.bak 's/x/y/' $D/src/a.js";
  for (const agentType of ['sir:ac-verifier', 'sir:ac-refuter', 'sir:review-specialist']) {
    for (const c of [copy, mutate]) assert.notEqual(evaluate(c, { agentType }).decision, 'deny', `${agentType}: ${c}`);
    assert.equal(evaluate("sed -i.bak 's/x/y/' src/a.js", { agentType }).decision, 'deny', `${agentType}: in the repo`);
    assert.equal(evaluate("D=src; sed -i.bak 's/x/y/' $D/a.js", { agentType }).decision, 'deny', `${agentType}: a variable naming the repo`);
  }
  for (const f of ['ac-verifier', 'ac-refuter', 'review-specialist']) {
    const text = fs.readFileSync(path.join(__dirname, '..', 'agents', `${f}.md`), 'utf8');
    assert.ok(text.includes(copy.replace('demo', '<id>')), `${f} gives the copy command`);
  }
});
