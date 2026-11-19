'use strict';
// sir fix and coverage findings. In project A (review 20261111-163022, F-testing-1: "untested branch") there was
// no code to fix: fix-author put the new test in the diff as well as in the .regression file, and `sir fix
// apply` failed at apply, after its red step had already written the test where the diff then tried to create
// it. A coverage test also passes on the current code, so the red step could never hold for it anyway.
// Now: a diff that touches the test target is refused before anything is written, and a testing finding may
// come with no diff and a mutant instead; its red step is the test failing when the code it covers is broken.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { initRepo, git, cli } = require('./helpers');

function setup(specialist = 'testing') {
  const dir = initRepo({
    'package.json': JSON.stringify({ name: 'x', version: '1.0.0', scripts: { test: 'node --test' } }),
    'src/clamp.js': 'exports.clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));\n',
  });
  git(dir, 'add', '-A'); git(dir, 'commit', '-q', '-m', 'init');
  const m = cli(dir, ['review', 'init', 'code', '--all', '--full']).json;
  cli(dir, ['review', 'add', 'code', m.run_id, '--json', JSON.stringify({ specialist, findings: [{ severity: 'medium', confidence: 'likely', category: specialist === 'testing' ? 'untested-branch' : 'logic-error', root_issue: 'clamp-upper-untested', title: 'clamp upper bound has no test', file: 'src/clamp.js', line_range: [1, 1], evidence: 'Math.min(hi' }], coverage: [] })]);
  const c = cli(dir, ['review', 'consolidate', 'code', m.run_id]).json;
  const fid = c.to_validate[0].id;
  for (let i = 0; i < 3; i++) cli(dir, ['review', 'validate', 'code', m.run_id, '--json', JSON.stringify([{ finding_id: fid, upheld: true, proof: 'no test calls clamp with v > hi' }])]);
  cli(dir, ['review', 'report', 'code', m.run_id]);
  const prep = cli(dir, ['fix', 'prepare', 'code', m.run_id, fid]).json;
  const out = path.join(dir, prep.out_dir);
  const testSrc = `// sir-target: test/clamp.test.js\nconst test = require('node:test');\nconst assert = require('node:assert');\nconst { clamp } = require('../src/clamp');\ntest('clamp upper', () => assert.equal(clamp(9, 0, 5), 5));\n`;
  fs.writeFileSync(path.join(out, `${fid}.regression`), testSrc);
  const proposal = { finding_id: fid, status: 'ready', diff_path: null, test_path: `${prep.out_dir}/${fid}.regression`, test_command: 'node --test test/clamp.test.js', commit_message: 'test(clamp): cover the upper bound', reason: null, mutant: { file: 'src/clamp.js', find: 'Math.min(hi, Math.max(lo, v))', replace: 'Math.max(lo, v)' } };
  return { dir, m, fid, proposal, out, prep, testSrc };
}
const apply = (s, p = s.proposal) => cli(s.dir, ['fix', 'apply', 'code', s.m.run_id, '--json', JSON.stringify(p)]);

test('a coverage finding: the test fails on the mutant (red), passes on the code (green), and only the test is committed', () => {
  const s = setup();
  const r = apply(s);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.ok(r.json.steps.includes('regression test fails when src/clamp.js is broken (red, on a mutant)'), r.json.steps.join('\n'));
  assert.ok(r.json.steps.includes('regression test passes on the code (green)'));
  assert.deepEqual(git(s.dir, 'show', '--name-only', '--format=', 'HEAD').split('\n').filter(Boolean), ['test/clamp.test.js']);
  assert.match(fs.readFileSync(path.join(s.dir, 'src/clamp.js'), 'utf8'), /Math\.min\(hi/, 'code untouched');
});

test('a coverage test that still passes on the mutant does not cover the finding', () => {
  const s = setup();
  const r = apply(s, { ...s.proposal, mutant: { file: 'src/clamp.js', find: 'Math.max(lo, v)', replace: 'Math.max(v, lo)' } });
  assert.equal(r.code, 1);
  assert.equal(r.json.failed_at, 'red');
  assert.ok(!fs.existsSync(path.join(s.dir, 'test/clamp.test.js')), 'leaves no trace');
});

test('no diff needs a testing finding and a mutant', () => {
  const s = setup();
  const noMutant = apply(s, { ...s.proposal, mutant: undefined });
  assert.equal(noMutant.json.failed_at, 'proposal');
  assert.match(noMutant.json.reason, /mutant/);
  const b = setup('correctness');
  const bug = apply(b);
  assert.equal(bug.json.failed_at, 'proposal');
  assert.match(bug.json.reason, /only a testing finding/);
});

test('a diff that also creates or changes the test target is refused before anything is written', () => {
  const s = setup('correctness');
  const body = s.testSrc.split('\n').slice(1).filter(Boolean);
  fs.writeFileSync(path.join(s.out, `${s.fid}.diff`), ['diff --git a/test/clamp.test.js b/test/clamp.test.js', 'new file mode 100644', '--- /dev/null', '+++ b/test/clamp.test.js', `@@ -0,0 +1,${body.length} @@`, ...body.map((l) => `+${l}`), ''].join('\n'));
  const r = apply(s, { ...s.proposal, diff_path: `${s.prep.out_dir}/${s.fid}.diff`, mutant: undefined });
  assert.equal(r.code, 1);
  assert.equal(r.json.failed_at, 'proposal');
  assert.match(r.json.reason, /the diff touches test\/clamp\.test\.js, the regression test's target/);
  assert.ok(!fs.existsSync(path.join(s.dir, 'test/clamp.test.js')));
});

test('the fix-author return schema takes a mutant', () => {
  const s = setup();
  const r = cli(s.dir, ['return', 'check', 'fix-author', '--json', JSON.stringify(s.proposal)]);
  assert.equal(r.code, 0, r.stdout + r.stderr);
});

test('fix-author.md says how to return a coverage proposal', () => {
  const doc = fs.readFileSync(path.join(__dirname, '..', 'agents', 'fix-author.md'), 'utf8');
  assert.match(doc, /\*\*A coverage finding\*\*/);
  assert.match(doc, /"diff_path": null/);
  assert.match(doc, /"mutant": \{"file"/);
  assert.match(doc, /must never touch the test's target file/);
});
