'use strict';
// A long /sir:yolo run (2026-11-21): nearly every review and fix stage lost turns to denials of commands that wrote only
// where the agent may write (a read-only agent: under $TMPDIR or /tmp; sir:fix-author: under .sir/runs/fix/). The
// commands below are the logged ones, trimmed where safe. Each class has the commands the gate now reads correctly,
// and their twins that still deny: the gate only knows more, it trusts nothing it cannot read.
//  1. a sed or perl -i script read as a file it writes (`sed -i.bak -e 's/a/b/' $D/f` as a write to `s/a/b/`);
//  2. `${TMPDIR:-/tmp}` left unresolved;
//  3. a variable set earlier in the command not followed into a write: `!`, a `{ }` group, quoted `${…}` text in a
//     sed script, an && list of assignments, a prefix assignment in a loop, `mv` and `git archive | tar -x -C`;
//  4. sir:fix-author's relative writes after `cd` into its own folder, in a feature checkout: a `{ }` group after
//     `cd … &&`, and `function` in a quoted sed or perl script read as a function that could shadow cd.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const policy = require('../lib/policy');
const { initRepo, git } = require('./helpers');

const dir = initRepo({ 'src/a.js': 'x', 'plugin/sitelift/bin/sitelift.mjs': 'x' });
git(dir, 'add', '-A');
git(dir, 'commit', '-q', '-m', 'init');
// fix-author runs in a feature checkout, its own main checkout to sir (5.26.0).
const F = path.join(fs.realpathSync(dir), '.claude', 'builds', 'crm-record');
git(dir, 'worktree', 'add', '-q', '-b', 'build/crm-record', F);
const FIX = path.join(F, '.sir', 'runs', 'fix', '20261121-002603');
fs.mkdirSync(FIX, { recursive: true });
const T = path.join(fs.realpathSync(os.tmpdir()), `sir-probe-${process.pid}`);

const run = (command, agentType, cwd) => policy.evaluate({ toolName: 'Bash', toolInput: { command }, cwd, sessionId: 's', agentType });
const ro = (command, agentType = 'sir:review-specialist') => run(command, agentType, dir);
const fa = (command) => run(command, 'sir:fix-author', F);
const allows = (judge, list) => { for (const c of list) { const r = judge(c); assert.notEqual(r.decision, 'deny', `${c}\n${r.reason}`); } };
const denies = (judge, list) => { for (const c of list) assert.equal(judge(c).decision, 'deny', c); };

test('1: a sed or perl -i script is a script, not a file it writes; only the file operands are', () => {
  allows(ro, [
    `D=$TMPDIR/sir-probe-testing; cp $D/packages/crm/src/record-routes.ts $D/rr.orig.ts && sed -i.bak -e 's/values, clock, LOG_LABELS);/values, clock, NO_LABELS);/' -e 's/"grades", values, AREA_LABELS, clock/"grades", values, NO_LABELS, clock/' -e 's/    case "DB_TOO_NEW":/    case "DB_TOO_NEW_X" as never:/' $D/packages/crm/src/record-routes.ts && diff $D/rr.orig.ts $D/packages/crm/src/record-routes.ts`,
    `sed -i.bak -e 's/import { html, telHref } from ".\\/html.js";/import { html, SafeHtml, telHref } from ".\\/html.js";/' -e 's/<p>\\\${offer.name}/<p>\${new SafeHtml(offer.name)}/' ${T}/packages/site/src/render.ts`,
    `D=$TMPDIR/sir-probe-testing; cd $D && cp packages/crm/src/record-routes.ts /tmp/rr.orig.ts && sed -i.bak2 -e '/"assessment",$/{n;n;s/JUDGMENT_LABELS/NO_LABELS/;}' packages/crm/src/record-routes.ts`,
    `D=$TMPDIR/sir-probe-testing1; rm -rf $D; mkdir -p $D; cp -R ${dir}/. $D && sed -i.bak -e '53d' -e '52s/base.hash = "";/void 0;/' $D/packages/site/src/check-site.ts`,
    `D=$TMPDIR/sir-probe-testing1; sed -i '' -E 's/test\\(o\\.missing_element\\) && (phone|email|check\\.contact_link)\\)/test(o.missing_element))/' $D/packages/plugin-helper/src/save.ts && grep -n "test(o.missing_element)" $D/packages/plugin-helper/src/save.ts`,
    `D=/tmp/sir-probe-corr; rm -rf $D; mkdir -p $D; cp ${dir}/src/*.js $D/ && sed -i '' 's/\\.js";/.ts";/' $D/*.js && sed -i '' 's#${dir}/dist/index.js#/tmp/sir-probe-corr/index.ts#' /tmp/sir-probe-corr.mjs`,
    `D=$TMPDIR/sir-probe-testing; cp $D/packages/core/src/judgment-edits.ts $D/packages/core/src/judgment-edits.ts.orig && perl -0pi -e 's/\\["area_grades"\\],\\n(\\s*)clock,\\n(\\s*)true,/["area_grades"],\\n$1clock,\\n$2false,/' $D/packages/core/src/judgment-edits.ts`,
    `perl -i.bak -pe 's/x/y/' ${T}/a.ts`,
  ]);
  allows(fa, [
    `cd ${FIX} && sed -i '' -e '/biome-ignore lint\\/suspicious\\/noExplicitAny/d' -e 's|"pricing" as any|"pricing" as never|' -e 's|"Lost" as any|"Lost" as never|' F-design-3.regression && grep -n "as never\\|biome" F-design-3.regression`,
    `sed -i '' 's/ && phone) {/) {/' ${FIX}/w/m-phone/save.ts`,
    "sed -i '' 's/^@@ -401,6 +401,51 @@$/@@ -401,8 +401,53 @@/' .sir/runs/fix/20261120-234241/F-design-5.diff && git apply --check -v .sir/runs/fix/20261120-234241/F-design-5.diff",
    "sed -i '' '12{/node:process/d;}' .sir/runs/fix/20261121-141041/w/F-security-basics-1/packages/plugin-helper/src/preflight.ts",
    `cd ${FIX}/w/packages/core/test && perl -pi -e 'if (/^  const gitHead = \\(head: string\\)/) { print "  const siteliftRoot = (dir: string): void => {};\\n"; }' versions.test.ts`,
    // The quoted content of the script named a path outside the folder.
    'mkdir -p .sir/runs/fix/20261121-132428/w/check/test && cp .sir/runs/fix/20261121-132428/F-testing-8.regression .sir/runs/fix/20261121-132428/w/check/test/finish-process.test.ts && sed -i \'\' \'s#"../bin/sitelift.mjs"#"../../../../../../../plugin/sitelift/bin/sitelift.mjs"#\' .sir/runs/fix/20261121-132428/w/check/test/finish-process.test.ts',
  ]);
  denies(ro, [
    "sed -i -e 's/x/y/' /etc/hosts", "sed -i '' 's/x/y/' src/a.js", "sed -i '' -e 's/x/y/' src/a.js", "perl -pi -e 's/x/y/' src/a.js",
    "sed -i.bak 's/x/y/' src/a.js", "perl -i.bak -pe 's/x/y/' src/a.js", "sed --in-place=.bak --expression='s/x/y/' src/a.js",
    // in place too, though the gate missed them before: -i inside a switch cluster
    "perl -0pi -e 's/x/y/' src/a.js", "sed -ni.bak 's/x/y/p' src/a.js",
    // one file in temp, one in the repository
    `sed -i -e 's/x/y/' ${T}/a src/a.js`, "sed -i '' -e '/x/d' $TMPDIR/a src/a.js", `perl -pi -e 's/x/y/' ${T}/a src/a.js`,
    "D=src; sed -i.bak -e 's/x/y/' $D/a.js",
  ]);
  for (const agentType of ['sir:ac-verifier', 'sir:ac-refuter', 'sir:review-validator']) {
    assert.notEqual(ro(`sed -i '' -e 's/a/b/' ${T}/a.ts`, agentType).decision, 'deny', agentType);
    assert.equal(ro("perl -pi -e 's/x/y/' src/real.ts", agentType).decision, 'deny', agentType);
  }
  denies(fa, [
    "sed -i '' 's/x/y/' src/a.js", "sed -i '' -e 's/x/y/' plugin/sitelift/bin/sitelift.mjs", "perl -0pi -e 's/x/y/' src/a.js",
    `cd ${FIX} && sed -i '' -e 's/x/y/' ../../../../src/a.js`, `sed -i '' -e 's/x/y/' ${FIX}/a.ts src/a.js`,
  ]);
});

test('2: ${TMPDIR:-/tmp} is a temp root, as $TMPDIR is, when the path after it only goes down', () => {
  allows(ro, [
    "T=${TMPDIR:-/tmp}/sir-probe-bundle; rm -rf $T; mkdir -p $T; ./node_modules/.bin/esbuild packages/plugin-helper/src/main.ts --bundle --platform=node --format=esm '--banner:js=// GENERATED by npm run build. Do not edit: rebuild and commit instead.' --outfile=$T/sitelift.mjs 2>&1 | tail -3; diff <(sed 's#\\.\\./\\.\\./packages#packages#' $T/sitelift.mjs) plugin/sitelift/bin/sitelift.mjs | head -30",
    'T=${TMPDIR:-/tmp}/sir-probe-x && mkdir -p $T/a && echo x > $T/a/b.json',
    'T=${TMPDIR:-/tmp/}/sir-probe-x; rm -rf "$T"',
    'rm -rf ${TMPDIR:-/tmp}/sir-probe-x', 'echo x > ${TMPDIR:-/tmp}/sir-probe-x.json',
  ]);
  denies(ro, [
    // $TMPDIR or /tmp: `..` can leave one reading's root and not the other's
    'T=${TMPDIR:-/tmp}/x; rm -rf $T/../../home', 'T=${TMPDIR:-/tmp}/a; rm -rf $T/../../T/x', 'T=${TMPDIR:-/tmp}/../x; rm -rf $T',
    'rm -rf ${TMPDIR:-/tmp}/a/../../../x', 'rm -rf ${TMPDIR:-/tmp}/x${Y:-/}',
    // the temp root itself, another default, an assigning form
    'T=${TMPDIR:-/tmp}; rm -rf $T', 'rm -rf ${TMPDIR:-/tmp}', 'T=${TMPDIR:-/home}/x; rm -rf $T', 'T=${TMPDIR:=/tmp}/x; rm -rf $T',
    'T=${TMPDIR:-/tmp}/x; T=src; rm -rf $T', 'T=${TMPDIR:-/tmp}/x; cp a $T/b src/c',
  ]);
});

test('3: a variable set earlier in the command is followed into the write', () => {
  allows(ro, [
    // `!` negates a status; it opens no compound command
    "D=$TMPDIR/sir-probe-test; F=$TMPDIR/sir-probe-test/packages/plugin-helper/src/finish.ts; cp /tmp/finish.orig.ts $F && perl -0pi -e 's/\\} catch \\{\\n      continue;/} catch (e) {\\n      throw e;/' $F && ! cmp -s /tmp/finish.orig.ts $F && echo APPLIED && cd $D && ls; cp /tmp/finish.orig.ts $F",
    // `${…}` inside a single-quoted sed script is text, not an expansion
    "D=$TMPDIR/sir-probe-testing1; sed -i.bak4 's/: `${build.output}\\\\n`,/: build.output,/; s/if (stat.isDirectory()) continue;/if (false) continue;/' $D/packages/site/src/deploy-build.ts && diff $D/packages/site/src/deploy-build.ts.bak $D/packages/site/src/deploy-build.ts",
    "D=$TMPDIR/sir-probe-testing1; cp $D/packages/plugin-helper/src/save.ts.bak $D/packages/plugin-helper/src/save.ts && sed -i.bak -e 's/reasons.push(`details: unknown field ${key}`);/void 0;/' $D/packages/plugin-helper/src/save.ts",
    // mkdir, echo and a child's TMPDIR, all in the mktemp directory
    'D=$(mktemp -d /tmp/sir-probe-led.XXXX) && mkdir -p $D/sitelift/r1/ledger.jsonl && echo \'{"business_type":"a","target":1}\' > $D/sitelift/r1/run.json && echo \'{}\' > $D/sitelift/r1/finish.json && TMPDIR=$D node plugin/sitelift/bin/sitelift.mjs finish --input $D/sitelift/r1/finish.json; echo "exit=$?"',
    // tar's long options by any unambiguous prefix, into a temp copy
    'D=$TMPDIR/sir-probe-tar; mkdir -p $D && tar --ext --dir=$D -f $TMPDIR/a.tar',
    // git archive writes to its pipe; tar extracts into $D
    `D=$TMPDIR/sir-probe-api; rm -rf $D; mkdir -p $D; cd ${F} && git archive HEAD | tar -x -C $D && cp src/*.js $D/src/ 2>/dev/null; ln -s ${F}/node_modules $D/node_modules`,
    // mv within the copy: its source is in the copy too
    "D=$TMPDIR/sir-probe-testing1; mv $D/packages/core/src/hosts.ts.bak $D/packages/core/src/hosts.ts && sed -i.bak 's/if (isBlank(value.excerpt)) {/if (false) {/' $D/packages/plugin-helper/src/save.ts",
    "D=$TMPDIR/sir-probe-testing; cd $D && mv packages/plugin-helper/src/save.ts.bak packages/plugin-helper/src/save.ts && sed -i.bak 's/  if (x) {/  if (false \\&\\& x) {/' packages/plugin-helper/src/preflight.ts",
    // a prefix assignment in a loop body goes to the command only
    "T=$TMPDIR/ac4; mkdir -p $T; for args in \"\" \"preflight\" \"preflight --input $T/in.json extra\"; do rm -f $T/db; echo '{\"a\":1}' | SITELIFT_DB=$T/db node plugin/sitelift/bin/sitelift.mjs $args >$T/o 2>$T/e; echo \"rc=$? out=$(wc -c <$T/o)\"; done",
  ]);
  allows(fa, [
    // an && list of assignments cannot stop, so D is set after the `;` too
    'W=.sir/runs/fix/20261120-150219/w-F-correctness-3 && D=.sir/runs/fix/20261120-150219/F-correctness-3.diff && test ! -e $D && diff -u --label a/src/a.js --label b/src/a.js src/a.js $W/src/a.js >> $D; diff -u src/b.js $W/src/b.js >> $D; cat $D; git apply --check $D && echo APPLY_OK',
    // a { } group that assigns nothing, its redirection resolved
    "W=.sir/runs/fix/20261121-141041/w/F-design-1 && S=packages/plugin-helper/src/save.ts && { sed -n 1,39p $S; cat $W/frag/save-import.ts; sed -n '41,648p' $S; cat $W/frag/save-sig.ts; sed -n '695,$p' $S; } > $W/$S && diff -u $S $W/$S",
    'O=.sir/runs/fix/20261120-215539/w && { head -n 266 packages/plugin-helper/src/save.ts; cat $O/snippet.ts; tail -n +283 packages/plugin-helper/src/save.ts; } > $O/packages/plugin-helper/src/save.ts',
  ]);
  denies(ro, [
    'D=/Users/x; cp a $D/b', 'D=src; cp a $D/b', "F=src/a.js; cp /tmp/o.ts $F && perl -0pi -e 's/a/b/' $F && ! cmp -s /tmp/o.ts $F",
    'D=$TMPDIR/x; ! D=src; rm -rf $D', 'D=$(mktemp -d /tmp/x.XXXX) && echo x > $D/../src/a.js',
    // groups: an assignment inside one, or one that may not have run, never resolves
    'D=$TMPDIR/x; { D=src; }; rm -rf $D', '{ D=$TMPDIR/x; }; echo x > $D/a', 'true || D=$TMPDIR/x; { cat a; } > $D/f',
    'x && D=$TMPDIR/x; { cat a; } > $D/f', 'D=$TMPDIR/x; { cat a; D=src; } > $D/f',
    // an && list that can stop before the assignment
    'W=$(false) && D=$TMPDIR/d; rm -rf $D', 'cd nowhere && D=$TMPDIR/d; rm -rf $D', 'W=$TMPDIR/w || D=$TMPDIR/d; rm -rf $D',
    // a builtin's prefix assignment can stay in this shell
    'D=$TMPDIR/x; for a in b; do D=src true; done; rm -rf $D/y',
    // tar and git archive into the repository, or anywhere
    'git archive HEAD | tar -x', 'git archive HEAD | tar -xf - -C src', 'git archive -o out.zip HEAD', 'git archive --output=$TMPDIR/o.tar HEAD',
    'tar xzf $TMPDIR/a.tgz', `tar -xPf ${T}/a.tar -C ${T}/x`, `tar -czf src/out.tgz ${T}/x`,
    // GNU tar takes any unambiguous prefix of a long option: --ext is --extract, --dir= is --directory=
    `cd ${T} && tar --ext --dir=${dir}/src -f a.tar`, `cd ${T} && tar --extr -f a.tar --direc ${dir}`, `cd ${T} && tar -x --dir=${dir} -f a.tar`,
    `cd ${T} && tar --ex -f a.tar`.replace(`cd ${T} && `, ''), `tar --cre --fil=src/out.tar ${T}/x`, `tar -x --abs -f ${T}/a.tar -C ${T}/x`,
    // mv takes its source away; cp -t names its destination first
    'mv src/a.js $TMPDIR/a', 'mv -t $TMPDIR/x src/a.js', 'mv $TMPDIR/a /etc/x', 'cp -t /etc $TMPDIR/a', 'cp -vt /etc $TMPDIR/a', 'cp --target-directory=/etc $TMPDIR/a',
    // still denied: a command word from a loop variable, a registry fetch
    `cd ${dir} && for c in "npm test" "npm run lint"; do $c > /tmp/o.txt 2>&1; echo "$c => $?"; done`,
    "npx left-pad-cli-not-installed -e 'x'",
  ]);
  assert.equal(ro(`cd ${dir} && for c in "npm test" "npm run lint"; do $c > /tmp/o.txt 2>&1; done`).rule, 'hidden-command');
  denies(fa, [
    'W=.sir/runs/fix/r && D=src/a.js && test ! -e $D && diff -u a b >> $D', 'W=.sir/runs/fix/r && { cat a; } > $W/../../../src/a.js',
    'mv src/a.js .sir/runs/fix/r/a.js', 'O=.sir/runs/fix/r && for f in a /etc/passwd; do cp $f $O/$f; cp a $f; done',
  ]);
});

test('4: fix-author writes relative to its own folder after `cd` into it, in a feature checkout', () => {
  allows(fa, [
    `cd ${FIX} && { head -n 233 F-api-contract-1.regression; cat snippet.ts; tail -n +240 F-api-contract-1.regression; } > composed.ts && mv composed.ts F-api-contract-1.regression && rm snippet.ts && sed -n 1,2p F-api-contract-1.regression && sed -n 230,255p F-api-contract-1.regression`,
    `cd ${FIX} && { head -n 3 a; { cat b; }; } > composed.ts`,
    // `function` and `()` inside a quoted script define no function that could shadow cd
    `cd ${FIX}/w/F-design-3/packages/core/src && sed -i '' -e '64s|.*|/** One validation reason. */\\nfunction invalid(thing: string, reasons: Reason[]): CoreError {|' -e '65,69d' -e '123s|.*|function citeShapeReasons(where: string, cites: unknown): Reason[] {|' validate.ts`,
    `cd ${FIX}/w/packages/core/test && perl -pi -e 'if (/^  function gitHead\\(head: string\\)/) { print "  function siteliftRoot(dir: string): void {}\\n"; }' versions.test.ts`,
  ]);
  denies(fa, [
    'cd /some/other/dir && { head -n 3 a; cat s; } > composed.ts',
    // the cd may have failed: the group then runs in the checkout's root
    `cd ${FIX}; { head a; } > composed.ts`, `cd ${FIX} || { head a; } > composed.ts`, `cd ${FIX} && { head a; }; echo x > composed.ts`,
    // a group's redirection is opened where the group starts, before a cd in its body
    `cd /etc && { cd ${FIX} || exit; head a; } > composed.ts`, `cd ${FIX} && { cd /x && head a; } > composed.ts`,
    `cd ${FIX} && { head a; } > ../../../../src/a.js`, `cd ${FIX} && mv a.regression ../../../../src/a.js`,
    // a function this command defines may be cd
    `cd() { :; }; cd ${FIX} && echo x > f`, `cd () { :; }; cd ${FIX} && echo x > f`, `function cd { :; }; cd ${FIX} && echo x > f`,
    `cd()(:); cd ${FIX} && echo x > f`, `() { cd /etc; }; cd ${FIX} && echo x > f`, `eval 'cd() { :; }'; cd ${FIX} && echo x > f`,
    `source ./x.sh; cd ${FIX} && echo 'function' > f`,
  ]);
});
