'use strict';
// G23 (GAPS.md): the gate never judged a command word taken from a variable. `E=rm; $E -rf /x` was only
// `unparseable` (allowed in warn mode), and a quoted `"$E" -rf /x` was not even that. The fix follows B1: a command
// word the gate can be sure of resolves to its value and gets the literal command's exact decision; any other
// command word that is not a plain literal (a variable, `${…}`, `$(…)`, backticks, a glob, brace expansion) fails
// closed: it is denied when some command it could be would be denied with the same arguments.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const yaml = require('../lib/yaml');
const policy = require('../lib/policy');
const { initRepo, git } = require('./helpers');

function repoIn(mode) {
  const dir = initRepo({ 'src/a.js': 'x', '.env': 'SECRET=1' });
  fs.writeFileSync(path.join(dir, '.sir/policy.yaml'), `version: 1\nmode: ${mode}\n`);
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'init');
  git(dir, 'checkout', '-q', '-b', 'feat');
  return dir;
}
const REPOS = { warn: repoIn('warn'), enforce: repoIn('enforce') };
const decide = (mode, command, extra = {}) => policy.evaluate({ toolName: 'Bash', toolInput: { command }, cwd: REPOS[mode], sessionId: 's', ...extra });

const HIDDEN = [
  'E=rm; $E -rf /x',
  'E=rm; "$E" -rf /x',
  'E=rm; ${E} -rf /x',
  'E=rm; "${E}" -rf /x',
  'E=rm && $E -rf src',
  'E=/bin/rm; $E -rf /x',
  'E=git; $E push --force',
  'E=git; "$E" push --force origin feat',
  'E=git; $E -C /tmp/r push --force',
  'F=--force; E=git; $E push $F',
  'E=find; $E . -delete',
  '$E -rf /x',
  '"$E" -rf /x',
  'E=rm; export E; $E -rf /x',
  'E=rm; E=ls; $E -rf /x',
  'E=$(printf rm); $E -rf /x',
  '$(echo rm) -rf /x',
  '`echo rm` -rf /x',
  'r$X -rf /x',
  'E=sudo; $E rm -rf /x',
  'E=env; $E git push --force',
  'E=nohup; $E rm -rf /x',
  'E=bash; $E -c "rm -rf /x"',
  'E=rm; if true; then $E -rf /x; fi',
  'E=rm; for i in 1; do $E -rf /x; done',
  'E=rm; ( $E -rf /x )',
  'E=rm; { $E -rf /x; }',
  'E=rm; true && $E -rf /x',
  'E=rm; echo x | $E -rf /x',
  '/bin/r? -rf /x',
  '/bin/r[m] -rf /x',
  '/bin/r* -rf /x',
  '{rm,-rf,/x}',
  'r{m,} -rf /x',
  "$'\\x72m' -rf /x",
  "$'rm' -rf /x",
  '$"rm" -rf /x',
  'E=rm; bash -c "$E -rf /x"',
];

for (const mode of Object.keys(REPOS)) {
  test(`G23 (${mode}): a command word hidden in an expansion is denied when the command could be destructive`, () => {
    for (const c of HIDDEN) assert.equal(decide(mode, c).decision, 'deny', c);
  });

  test(`G23 (${mode}): a confined or read-only agent cannot use one to reach past its limits`, () => {
    assert.equal(decide(mode, 'E=rm; $E -rf src', { agentType: 'sir:ac-refuter' }).decision, 'deny');
    assert.equal(decide(mode, '$E -rf src', { agentType: 'sir:ac-refuter' }).decision, 'deny');
    assert.equal(decide(mode, 'E=touch; $E src/a.js', { agentType: 'sir:ac-refuter' }).decision, 'deny');
    assert.equal(decide(mode, '$E src/a.js', { agentType: 'sir:ac-refuter' }).decision, 'deny', 'an unknown command may write');
  });

  test(`G23 (${mode}): a command word the gate is sure of gets exactly the literal command's decision`, () => {
    for (const [hidden, literal] of [
      ['E=rm; $E -rf .sir/runs/logs', 'rm -rf .sir/runs/logs'],
      ['E=rm; $E -rf /tmp/sir-g23', 'rm -rf /tmp/sir-g23'],
      ['E=git; $E status', 'git status'],
      ['E=git; $E push origin feat', 'git push origin feat'],
      ['E=echo; $E push --force', 'echo push --force'],
      ['E=ls; "$E" -la src', 'ls -la src'],
      ['E=npm; $E test', 'npm test'],
      ["$'echo' hi", 'echo hi'],
      ['{echo,hi}', 'echo hi'],
      ['ec{h,}o x', 'ech eco x'],
    ]) {
      const a = decide(mode, hidden);
      const b = decide(mode, literal);
      assert.deepEqual([a.decision, a.class], [b.decision, b.class], `${hidden} vs ${literal}`);
    }
  });

  test(`G23 (${mode}): an unknown command word that no destructive command could be is judged as before`, () => {
    for (const c of ['$TOOL --version', '"$PY" -m pytest -q', '$(npm bin)/eslint src', '$EDITOR README.md']) {
      assert.notEqual(decide(mode, c).decision, 'deny', c);
    }
  });

  test(`G23 (${mode}): every destructive rule example stays denied with its command word hidden`, () => {
    const doc = yaml.parse(fs.readFileSync(policy.DEFAULT_POLICY, 'utf8'));
    // registry-exec judges what a package runner would fetch: as a candidate, npx would deny every unreadable command word
    // (`$E biome` could be `npx biome`), so it judges package runners only when written literally.
    for (const r of doc.rules.filter((x) => x.class === 'destructive' && !['hidden-command', 'registry-exec'].includes(x.id))) {
      for (const ex of r.examples.match) {
        if (/^\S+=/.test(ex)) continue;
        const lit = decide(mode, ex);
        if (lit.decision !== 'deny') continue; // e.g. a default-branch rule judged on this repo's branch
        const m = /^(\s*(?:sudo\s+(?:-\S+\s+)*)?)(\S+)(.*)$/s.exec(ex);
        if (!m || /[$`'"{]/.test(m[2])) continue;
        for (const hidden of [`E=${m[2]}; ${m[1]}$E${m[3]}`, `${m[1]}$E${m[3]}`, `${m[1]}"$E"${m[3]}`]) {
          assert.equal(decide(mode, hidden).decision, 'deny', `${r.id}: ${hidden}`);
        }
      }
    }
  });
}

test('G23: no literal command gets a new denial (every no_match example, and common commands)', () => {
  const doc = yaml.parse(fs.readFileSync(policy.DEFAULT_POLICY, 'utf8'));
  const literals = [
    ...doc.rules.flatMap((r) => r.examples.no_match),
    'npm test', 'git status', 'git push origin feat', 'rm -rf /tmp/x', '{ echo a; echo b; }', 'echo {a,b}', 'ls *.js',
    '[ -f x ] && echo y', 'echo a}b', 'cat src/{a,b}.js', 'f() { echo hi; }; f', 'echo ${#x}',
  ];
  for (const mode of Object.keys(REPOS)) {
    for (const c of literals) {
      if (/[$`]/.test(c.split(/\s/)[0])) continue;
      assert.notEqual(decide(mode, c).decision, 'deny', `${mode}: ${c}`);
    }
  }
});

test('G23: every command a rule judges by name is a candidate for a hidden command word', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'lib', 'policy.js'), 'utf8');
  const names = new Set();
  for (const m of src.matchAll(/\b(?:cmd|seg\.cmd|a\.seg\.cmd) === '([^']+)'/g)) names.add(m[1]);
  for (const m of src.matchAll(/\[([^\]]*)\]\.includes\((?:cmd|seg\.cmd|a\.seg\.cmd)\)/g)) for (const n of m[1].matchAll(/'([^']+)'/g)) names.add(n[1]);
  // set, wait, cd, pushd, popd, chdir and exit are judged by B1's variable scopes and by cwd tracking, not by a rule;
  // so is for (a plain for loop keeps variables resolved), a keyword no expansion can produce.
  // npx, pnpx and bunx: registry-exec judges them only when written literally (see above).
  // printenv, export, declare and typeset dump the environment with no arguments: as candidates they would deny every
  // command word the gate cannot read (./scripts/*.sh), so secret-env judges them only when written literally.
  const c = new Set(policy.CANDIDATE_COMMANDS);
  assert.deepEqual([...names].filter((n) => !c.has(n) && !['set', 'wait', 'for', 'cd', 'pushd', 'popd', 'chdir', 'exit', 'npx', 'pnpx', 'bunx', 'printenv', 'export', 'declare', 'typeset'].includes(n)), []);
});

// Found while building G23: xargs appends targets from its input, which the gate never sees, so
// `find . | xargs rm -rf` deleted whatever it was fed. Its command is judged as if it also got the repository root.
test('xargs: a command fed targets the gate cannot see is judged as if one were the repository', () => {
  for (const mode of Object.keys(REPOS)) {
    for (const c of ['find . | xargs rm -rf', 'echo x | xargs rm -r', 'ls | xargs -n1 rm -rf', 'echo x | xargs sudo rm -rf', 'echo b | xargs git branch -D']) {
      assert.equal(decide(mode, c).decision, 'deny', `${mode}: ${c}`);
    }
    for (const c of ['git ls-files | xargs grep -n TODO', 'echo a | xargs grep -E "(a|b)\\s*[:=]"', 'find . -name "*.js" | xargs wc -l', 'echo x | xargs -I{} echo {}']) {
      assert.notEqual(decide(mode, c).decision, 'deny', `${mode}: ${c}`);
    }
  }
});

// /security-review, round 1: seven bypasses, each confirmed in bash or zsh with a harmless stand-in.
test('review round 1: zsh brace groups, ${…} ends, xargs options and replace strings, =cmd, hash', () => {
  for (const mode of Object.keys(REPOS)) {
    for (const c of [
      // 1. zsh runs {cmd args} and {cmd args;} as a group
      '{rm -rf /x}', '{rm -rf /x;}', '{git push --force origin feat}', 'true && {rm -rf /x}',
      // 2. bash ends ${X:-{} at its first }, so what follows is a command; an unclosed ${ hides nothing
      'echo ${X:-{}; rm -rf /x', ': ${X:-{}; git push --force', 'echo ${X:-{; rm -rf /x', 'echo ${X:-$(rm -rf /x)}',
      'echo ${X:-"$(rm -rf /x)"}', 'echo ${X:-`rm -rf /x`}', 'echo $(( $(rm -rf /x) ))', 'echo $(( `rm -rf /x` ))', 'echo ${X:-${Y:-{}}; rm -rf /x',
      // 4. xargs options that take a value
      'find ~ | xargs -J % rm -rf %', 'xargs -R 1 -I % rm -rf %', 'xargs -a /tmp/l rm -rf', 'xargs --arg-file /tmp/l rm -rf',
      'xargs -S 255 -I % rm -rf %', 'xargs --max-procs 2 rm -rf', 'xargs -Z rm -rf', 'xargs --weird x rm -rf',
      // 5. a replace string stands for whatever xargs reads, wherever it runs
      'cd /tmp && find ~ | xargs -I{} rm -rf {}', 'cd /tmp && find ~ | xargs -J % rm -rf %', 'cd /tmp && find ~ | xargs -i rm -rf {}',
      // 6. zsh expands =cmd to the command's path
      '=rm -rf /x', '=git push --force',
      // 7. hash binds a name to another command
      'hash -p /bin/rm x; x -rf /x', 'hash x=/bin/rm; x -rf /x', 'hash -d x=/; ls',
    ]) assert.equal(decide(mode, c).decision, 'deny', `${mode}: ${c}`);
    assert.equal(decide(mode, '{touch a}', { agentType: 'sir:ac-refuter' }).decision, 'deny', `${mode}: refuter {touch a}`);
    for (const c of ['{ echo a; }', '{echo,hi}', 'echo ${X:-a}', 'echo ${#X} ${X%/*}', 'echo "${X:-{}"', 'hash -r', 'hash git', 'ls -d =x', 'echo a=b']) {
      assert.notEqual(decide(mode, c).decision, 'deny', `${mode}: ${c}`);
    }
  }
});
