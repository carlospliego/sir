'use strict';
// The live case evals-live/hands-off-build-parallel/ (npm run e2e:build-parallel) costs tokens, so it is never
// run here and is not part of pr-check. What is checked without a session: the scaffold makes a repo with
// build.parallel 3 and a brief whose plan has three independent tasks, and the graders match what a finished
// parallel build leaves behind.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const fm = require('../lib/frontmatter');
const { ROOT, tmpdir, cli, gitEnv } = require('./helpers');
const { LIVE_CASES } = require('../scripts/pr-check');

const CASE = path.join(ROOT, 'evals-live', 'hands-off-build-parallel');
const grader = (name) => fm.split(fs.readFileSync(path.join(CASE, 'graders', `${name}.md`), 'utf8')).data;
const matches = (g, text) => new RegExp(g.pattern, `${g.flags || ''}g`).test(text);
// A tool result as the trace holds it: the CLI's pretty JSON, escaped once more inside the stream-json line.
const inTrace = (obj) => JSON.stringify({ type: 'user', message: { content: [{ type: 'tool_result', content: JSON.stringify(obj, null, 2) }] } });

test('live case hands-off-build-parallel: prompt, npm script, not part of pr-check, same gh stub and no-denials', () => {
  const p = fm.split(fs.readFileSync(path.join(CASE, 'prompt.md'), 'utf8'));
  assert.equal(p.data.permission_mode, 'auto');
  assert.match(p.body, /^\/sir:build work\/briefs\/calc\.md$/m);
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  assert.match(pkg.scripts['e2e:build-parallel'], /e2e\.js hands-off-build-parallel$/);
  assert.ok(!LIVE_CASES.includes('hands-off-build-parallel'), 'costs tokens; run on demand');
  const stub = (c) => fs.readFileSync(path.join(ROOT, 'evals-live', c, 'bin', 'gh'), 'utf8');
  assert.equal(stub('hands-off-build-parallel'), stub('hands-off-build'));
  assert.deepEqual(grader('no-denials'), fm.split(fs.readFileSync(path.join(ROOT, 'evals-live', 'hands-off-build', 'graders', 'no-denials.md'), 'utf8')).data);
});

test('live case hands-off-build-parallel: the scaffold sets build.parallel 3 and commits the brief', () => {
  const cwd = tmpdir('sir-live-par-');
  const s = spawnSync('bash', [path.join(CASE, 'scaffold.sh')], { cwd, encoding: 'utf8', env: gitEnv() });
  assert.equal(s.status, 0, s.stderr);
  assert.equal(cli(cwd, ['config', 'validate']).code, 0);
  assert.equal(cli(cwd, ['config', 'get', 'build.parallel']).json.value, 3);
  const brief = fs.readFileSync(path.join(cwd, 'work/briefs/calc.md'), 'utf8');
  for (const f of ['add', 'mul', 'neg', 'dot']) assert.match(brief, new RegExp(`\`src/${f}\\.js\``));
});

test('live case hands-off-build-parallel: the graders match a parallel build and miss a sequential one', () => {
  const t = (id, files, deps = []) => ({ id, files, depends_on: deps });
  const status = (batch) => ({ ok: true, slug: 'calc', next: 'do', detail: batch[0].id, parallel: 3, batch, plan: { next: 'done' }, tasks: batch.map((b) => ({ ...b, step: null })) });
  const three = status([t('EVAL-001', ['src/add.js', 'test/add.test.js']), t('EVAL-002', ['src/mul.js']), t('EVAL-003', [])]);
  assert.ok(matches(grader('batch-of-three'), inTrace(three)));
  assert.ok(!matches(grader('batch-of-three'), inTrace(status([t('EVAL-001', ['src/add.js'])]))), 'a batch of one');
  assert.ok(!matches(grader('batch-of-three'), inTrace(status([t('EVAL-001', []), t('EVAL-002', [])]))), 'a batch of two');
  const commits = 'EVAL-001: Add add\nEVAL-002: Add mul\nEVAL-003: Add neg\nEVAL-004: Add dot\n';
  assert.ok(matches(grader('every-task-committed'), commits));
  assert.ok(!matches(grader('every-task-committed'), 'EVAL-001: Add add\nEVAL-002: Add mul\nEVAL-003: Add neg\n'));
  assert.ok(matches(grader('build-done'), inTrace({ next: 'done' })));
  assert.equal(grader('implementers-ran').input_match, '"subagent_type":"sir:implementer"');
});
