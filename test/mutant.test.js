'use strict';
// `sir verify mutant`: one mutated copy and one check, as one literal command. In project A (2026-11-09) the shell
// loops and variables that refuters built mutants with were 3 of the 4 gate denials. Pinned: the copy is the
// only thing changed, the edit applies exactly once, killed reflects the check, and the gate allows it from
// read-only agents.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { initRepo, git, cli } = require('./helpers');

const ROOT = path.join(__dirname, '..');
const CHECK = 'node -e "process.exit(require(\'./src/a.js\').ge(2, 2) ? 0 : 1)"';
function setup() {
  const dir = initRepo({ 'src/a.js': 'exports.ge = (a, b) => a >= b;\nexports.lt = (a, b) => a < b;\n' });
  const cfg = path.join(dir, '.sir', 'config.yaml');
  fs.writeFileSync(cfg, fs.readFileSync(cfg, 'utf8').replace('  test: null\n', `  test: ${JSON.stringify(CHECK)}\n`));
  fs.mkdirSync(path.join(dir, 'node_modules', 'dep'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'node_modules', 'dep', 'index.js'), 'module.exports = 1;\n');
  fs.writeFileSync(path.join(dir, '.gitignore'), 'node_modules/\n');
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'init');
  return dir;
}

test('verify mutant: a mutant the check catches is killed; the source is untouched', () => {
  const dir = setup();
  const before = fs.readFileSync(path.join(dir, 'src/a.js'), 'utf8');
  const r = cli(dir, ['verify', 'mutant', '--file', 'src/a.js', '--find', 'a >= b', '--replace', 'a > b', '--check', 'test', '--name', 'ge-strict']);
  assert.equal(r.code, 0, r.stdout);
  assert.equal(r.json.ok, true);
  assert.equal(r.json.killed, true);
  assert.equal(r.json.check.result, 'fail');
  assert.equal(r.json.line, 1);
  assert.match(fs.readFileSync(path.join(r.json.dir, 'src/a.js'), 'utf8'), /a > b/);
  assert.equal(fs.readFileSync(path.join(dir, 'src/a.js'), 'utf8'), before, 'the source is never touched');
  assert.equal(git(dir, 'status', '--porcelain').toString().trim(), '');
  assert.ok(fs.lstatSync(path.join(r.json.dir, 'node_modules')).isSymbolicLink(), 'dependencies are linked, not copied');
  assert.ok(!r.json.dir.startsWith(fs.realpathSync(dir)), 'the copy is outside the repository');
});

test('verify mutant: a mutant the check misses survives (killed false)', () => {
  const dir = setup();
  const r = cli(dir, ['verify', 'mutant', '--json', JSON.stringify({ file: 'src/a.js', find: 'a < b', replace: 'a <= b', check: 'test' })]);
  assert.equal(r.json.killed, false);
  assert.equal(r.json.check.result, 'pass');
});

test('verify mutant: refuses an edit that is not exactly one place in one repo file', () => {
  const dir = setup();
  for (const [args, why] of [
    [['--file', 'src/a.js', '--find', '(a, b)', '--replace', 'x'], /more than once/],
    [['--file', 'src/a.js', '--find', 'nothing here', '--replace', 'x'], /does not occur/],
    [['--file', '../outside.js', '--find', 'a', '--replace', 'b'], /inside the work directory/],
    [['--file', 'src/none.js', '--find', 'a', '--replace', 'b'], /not found/],
    [['--file', 'src/a.js', '--find', 'a >= b', '--replace', 'a > b', '--check', 'lint'], /checks\.lint is not configured/],
  ]) {
    const r = cli(dir, ['verify', 'mutant', ...args]);
    assert.equal(r.code, 1, args.join(' '));
    assert.equal(r.json.ok, false);
    assert.match(r.json.reason, why);
  }
});

test('verify mutant: the gate allows it from read-only agents, as one literal command', () => {
  const dir = setup();
  const policy = require('../lib/policy');
  const command = `node "${path.join(ROOT, 'bin', 'sir.js')}" verify mutant --cwd ${dir} --file src/a.js --find 'a >= b' --replace 'a > b' --check test`;
  for (const agentType of ['sir:ac-refuter', 'sir:ac-verifier']) {
    const r = policy.evaluate({ toolName: 'Bash', toolInput: { command }, cwd: dir, sessionId: 's', agentType });
    assert.notEqual(r.decision, 'deny', `${agentType}: ${r.reason}`);
  }
});

test('verify mutant: the verifier and refuter are told to use it, one mutant per command', () => {
  for (const f of ['agents/ac-refuter.md', 'agents/ac-verifier.md']) {
    const s = fs.readFileSync(path.join(ROOT, f), 'utf8');
    assert.match(s, /verify mutant --cwd <work dir> --file <path> --find/, f);
    assert.match(s, /one mutant per command, with no loop or shell variable/, f);
  }
});
