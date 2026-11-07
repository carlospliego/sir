'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { initRepo, git, cli } = require('./helpers');

function setup() {
  const dir = initRepo({
    'package.json': JSON.stringify({ name: 'x', version: '1.0.0', scripts: { test: 'node --test' } }),
    'src/clamp.js': 'exports.clamp = (v, lo, hi) => Math.max(lo, v);\n',
  });
  git(dir, 'add', '-A'); git(dir, 'commit', '-q', '-m', 'init');
  // A validated finding, as /sir:review would leave it.
  const m = cli(dir, ['review', 'init', 'code', '--all', '--full']).json;
  cli(dir, ['review', 'add', 'code', m.run_id, '--json', JSON.stringify({ specialist: 'correctness', findings: [{ severity: 'high', confidence: 'certain', category: 'logic-error', root_issue: 'clamp-ignores-upper-bound', title: 'clamp ignores hi', file: 'src/clamp.js', line_range: [1, 1], evidence: 'Math.max(lo, v)' }], coverage: [] })]);
  const c = cli(dir, ['review', 'consolidate', 'code', m.run_id]).json;
  const fid = c.to_validate[0].id;
  for (let i = 0; i < 3; i++) cli(dir, ['review', 'validate', 'code', m.run_id, '--json', JSON.stringify([{ finding_id: fid, upheld: true, proof: 'clamp(9,0,5) returns 9' }])]);
  cli(dir, ['review', 'report', 'code', m.run_id]);
  const prep = cli(dir, ['fix', 'prepare', 'code', m.run_id, fid]).json;
  const out = path.join(dir, prep.out_dir);
  fs.writeFileSync(path.join(out, `${fid}.regression`), `// sir-target: test/clamp.test.js\nconst test = require('node:test');\nconst assert = require('node:assert');\nconst { clamp } = require('../src/clamp');\ntest('clamp upper', () => assert.equal(clamp(9, 0, 5), 5));\n`);
  fs.writeFileSync(path.join(out, `${fid}.diff`), [
    'diff --git a/src/clamp.js b/src/clamp.js', '--- a/src/clamp.js', '+++ b/src/clamp.js', '@@ -1 +1 @@',
    '-exports.clamp = (v, lo, hi) => Math.max(lo, v);', '+exports.clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));', '',
  ].join('\n'));
  const proposal = { finding_id: fid, status: 'ready', diff_path: `${prep.out_dir}/${fid}.diff`, test_path: `${prep.out_dir}/${fid}.regression`, test_command: 'node --test test/clamp.test.js', commit_message: 'fix(clamp): respect upper bound', reason: null };
  return { dir, m, fid, proposal, out };
}

test('fix apply: red → green → suite → commit on a fix branch, never on main', () => {
  const { dir, m, fid, proposal } = setup();
  const r = cli(dir, ['fix', 'apply', 'code', m.run_id, '--json', JSON.stringify(proposal)]);
  assert.equal(r.code, 0, r.stdout);
  assert.equal(r.json.branch, `fix/${fid.toLowerCase()}`);
  assert.deepEqual(r.json.steps.slice(-4), ['regression test fails on current code (red)', 'regression test passes with the fix (green)', 'full test suite passes', `committed on fix/${fid.toLowerCase()}`]);
  assert.match(git(dir, 'log', '-1', '--format=%B'), new RegExp(`Fixes-finding: ${fid}`));
  assert.equal(git(dir, 'rev-parse', '--abbrev-ref', 'HEAD'), `fix/${fid.toLowerCase()}`);
  assert.equal(git(dir, 'log', 'main', '-1', '--format=%s'), 'init', 'main untouched');
});

test('fix apply: an untracked file outside sir state does not block it and is never committed', () => {
  const { dir, m, proposal } = setup();
  fs.writeFileSync(path.join(dir, 'notes.md'), 'scratch\n');
  const r = cli(dir, ['fix', 'apply', 'code', m.run_id, '--json', JSON.stringify(proposal)]);
  assert.equal(r.code, 0, r.stdout);
  assert.ok(!git(dir, 'show', '--name-only', '--format=', 'HEAD').split('\n').includes('notes.md'));
  assert.equal(fs.readFileSync(path.join(dir, 'notes.md'), 'utf8'), 'scratch\n');
});

test('fix apply: rejects a test that does not reproduce the finding, and leaves no trace', () => {
  const { dir, m, proposal, out, fid } = setup();
  fs.writeFileSync(path.join(out, `${fid}.regression`), `// sir-target: test/clamp.test.js\nrequire('node:test')('noop', () => {});\n`);
  const r = cli(dir, ['fix', 'apply', 'code', m.run_id, '--json', JSON.stringify(proposal)]);
  assert.equal(r.code, 1);
  assert.equal(r.json.failed_at, 'red');
  assert.ok(!fs.existsSync(path.join(dir, 'test/clamp.test.js')));
  assert.match(fs.readFileSync(path.join(dir, 'src/clamp.js'), 'utf8'), /Math\.max\(lo, v\);/);
});

test('fix apply: reverts when the fix does not make the test pass', () => {
  const { dir, m, proposal, out, fid } = setup();
  fs.writeFileSync(path.join(out, `${fid}.diff`), ['diff --git a/src/clamp.js b/src/clamp.js', '--- a/src/clamp.js', '+++ b/src/clamp.js', '@@ -1 +1 @@', '-exports.clamp = (v, lo, hi) => Math.max(lo, v);', '+exports.clamp = (v, lo, hi) => Math.max(lo, v) + 0;', ''].join('\n'));
  const r = cli(dir, ['fix', 'apply', 'code', m.run_id, '--json', JSON.stringify(proposal)]);
  assert.equal(r.json.failed_at, 'green');
  assert.match(fs.readFileSync(path.join(dir, 'src/clamp.js'), 'utf8'), /Math\.max\(lo, v\);/, 'patch reverted');
  assert.ok(!fs.existsSync(path.join(dir, 'test/clamp.test.js')));
});

test('fix apply: refuses a dirty tree and unvalidated findings', () => {
  const { dir, m, proposal } = setup();
  fs.writeFileSync(path.join(dir, 'src/clamp.js'), '// local edit\n');
  assert.equal(cli(dir, ['fix', 'apply', 'code', m.run_id, '--json', JSON.stringify(proposal)]).json.failed_at, 'preflight');
  const r = cli(dir, ['fix', 'apply', 'code', m.run_id, '--json', JSON.stringify({ ...proposal, finding_id: 'F-made-up-1' })]);
  assert.match(r.json.error, /not a validated finding/);
});

test('regression (found in CI): proposals with test-like names are refused, so the repo test runner never collects them', () => {
  const { dir, m, proposal, out, fid } = setup();
  fs.copyFileSync(path.join(out, `${fid}.regression`), path.join(out, `${fid}.test.js`));
  fs.unlinkSync(path.join(out, `${fid}.test.js`));
  const r = cli(dir, ['fix', 'apply', 'code', m.run_id, '--json', JSON.stringify({ ...proposal, test_path: proposal.test_path.replace('.regression', '.test.js') })]);
  assert.equal(r.json.failed_at, 'proposal');
  assert.match(r.json.reason, /\.regression/);
});
