'use strict';
// The sir vs plain benchmark (scripts/bench.js, bench/<case>/): every case is passable from its brief alone,
// grading reads only the commit a run leaves, and both arms start from the same code.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const bench = require('../scripts/bench.js');
const { tmpdir } = require('./helpers');

const ROOT = path.join(__dirname, '..');
const git = (cwd, ...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...a], { cwd, encoding: 'utf8' }).trim();

test('there are at least three cases, each with a brief, hidden tests and a reference that passes them all', () => {
  const cases = bench.cases();
  assert.ok(cases.length >= 3, cases.join(', '));
  for (const c of cases) {
    const hidden = fs.readdirSync(path.join(ROOT, 'bench', c, 'hidden')).filter((f) => f.endsWith('.test.js'));
    assert.ok(hidden.length, `${c}: hidden tests`);
    assert.ok(bench.referenceTotal(c) >= 10, `${c}: at least 10 hidden tests pass on the reference`);
  }
});

test('hidden tests load only the module the brief names', () => {
  for (const c of bench.cases()) {
    const brief = fs.readFileSync(path.join(ROOT, 'bench', c, 'brief.md'), 'utf8');
    for (const f of fs.readdirSync(path.join(ROOT, 'bench', c, 'hidden'))) {
      const body = fs.readFileSync(path.join(ROOT, 'bench', c, 'hidden', f), 'utf8');
      const mods = [...body.matchAll(/require\('\.\.\/\.\.\/src\/([\w-]+)'\)/g)].map((m) => m[1]);
      assert.ok(mods.length, `${c}/${f} requires a src module`);
      for (const m of mods) assert.match(brief, new RegExp(`\`src/${m}\\.js\``), `${c}: the brief names src/${m}.js`);
      assert.doesNotMatch(body.replace(/require\('\.\.\/\.\.\/src\/[\w-]+'\)/g, ''), /require\('\.\.?\//, `${c}/${f} loads nothing else from the repo`);
    }
  }
});

test('both arms start from the same code and brief; only the sir arm gets sir init and an origin', () => {
  const c = 'inventory';
  const plain = tmpdir('bench-plain-');
  const sir = tmpdir('bench-sir-');
  bench.scaffold(c, 'plain', plain);
  bench.scaffold(c, 'sir', sir);
  for (const d of [plain, sir]) {
    assert.equal(fs.readFileSync(path.join(d, 'work/briefs', `${c}.md`), 'utf8'), fs.readFileSync(path.join(ROOT, 'bench', c, 'brief.md'), 'utf8'));
    assert.equal(git(d, 'status', '--porcelain'), '', 'everything is committed');
    assert.equal(fs.readFileSync(path.join(d, 'src/store.js'), 'utf8'), fs.readFileSync(path.join(ROOT, 'bench', c, 'repo/src/store.js'), 'utf8'), 'the existing app is laid over the scaffold');
  }
  assert.ok(!fs.existsSync(path.join(plain, '.sir')), 'plain has no sir state');
  assert.ok(fs.existsSync(path.join(sir, '.sir/config.yaml')), 'sir arm is initialized');
  assert.match(git(sir, 'remote', 'get-url', 'origin'), /origin\.git$/);
});

test('grading runs the hidden tests on the given commit: none pass before the work, all pass with the reference', () => {
  const c = 'lru';
  const dir = tmpdir('bench-grade-');
  bench.scaffold(c, 'plain', dir);
  const before = bench.grade(c, { repo: dir, commit: git(dir, 'rev-parse', 'HEAD') });
  assert.equal(before.pass, 0);
  fs.cpSync(path.join(ROOT, 'bench', c, 'reference', 'src'), path.join(dir, 'src'), { recursive: true });
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'reference');
  const after = bench.grade(c, { repo: dir, commit: git(dir, 'rev-parse', 'HEAD') });
  assert.equal(after.fail, 0);
  assert.equal(after.pass, bench.referenceTotal(c));
  assert.equal(git(dir, 'worktree', 'list').split('\n').length, 1, 'the grading worktree is removed');
  assert.ok(!fs.existsSync(path.join(dir, 'test/hidden')), 'hidden tests never land in the run\'s repo');
});

test('a change to existing code: the base passes its own tests and only part of the hidden ones', () => {
  for (const c of bench.cases().filter((x) => fs.existsSync(path.join(ROOT, 'bench', x, 'repo')))) {
    const dir = tmpdir('bench-base-');
    bench.scaffold(c, 'plain', dir);
    const own = fs.readdirSync(path.join(dir, 'test')).filter((f) => f.endsWith('.test.js')).map((f) => path.join('test', f));
    const env = { ...process.env }; delete env.NODE_TEST_CONTEXT;
    execFileSync(process.execPath, ['--test', ...own], { cwd: dir, env, stdio: 'pipe' });
    const base = bench.grade(c, { repo: dir, commit: git(dir, 'rev-parse', 'HEAD') });
    assert.ok(base.pass > 0, `${c}: some regression tests pass on the base`);
    assert.ok(base.pass <= bench.referenceTotal(c) / 2, `${c}: the base passes at most half (${base.pass})`);
  }
});

test('the sir arm runs /sir:build on the brief; the plain arm gets no sir and commits on feature/<case>', () => {
  assert.match(bench.promptFor('sir', 'invoice'), /^\/sir:build work\/briefs\/invoice\.md/);
  const plain = bench.promptFor('plain', 'invoice');
  assert.match(plain, /work\/briefs\/invoice\.md/);
  assert.match(plain, /feature\/invoice/);
  assert.doesNotMatch(plain, /sir/i);
  for (const arm of ['sir', 'plain']) assert.match(bench.promptFor(arm, 'invoice'), /nobody will answer/i);
});

test('parseNodeTest reads the summary; summarize averages per case and arm', () => {
  assert.deepEqual(bench.parseNodeTest('ℹ tests 3\nℹ pass 2\nℹ fail 1\n'), { pass: 2, fail: 1 });
  assert.deepEqual(bench.parseNodeTest('garbage'), { pass: 0, fail: 0 });
  const s = bench.summarize([
    { case: 'a', arm: 'sir', score: 1, committed: true, cost_usd: 2, seconds: 10 },
    { case: 'a', arm: 'sir', score: 0.5, committed: false, cost_usd: 4, seconds: 20 },
  ]);
  assert.deepEqual(s, [{ case: 'a', arm: 'sir', runs: 2, mean_score: 0.75, committed: 1, mean_cost_usd: 3, mean_seconds: 15 }]);
});
