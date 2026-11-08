'use strict';
// The live case evals-live/spec-draft/ (npm run e2e:spec) costs tokens, so it is never run here. Checked
// without a session: its scaffold builds a repo with code (so /sir:spec takes the feature path) and a
// committed draft carrying the three seeded problems, and its graders are the shapes scripts/e2e.js runs.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const fm = require('../lib/frontmatter');
const { ROOT, tmpdir, cli } = require('./helpers');

const CASE = path.join(ROOT, 'evals-live', 'spec-draft');
const graders = () => fs.readdirSync(path.join(CASE, 'graders')).map((f) => [f, fm.split(fs.readFileSync(path.join(CASE, 'graders', f), 'utf8')).data]);

test('spec-draft: the scaffold is a repo with code and a committed draft holding the seeded problems', () => {
  const dir = tmpdir();
  const r = spawnSync('bash', [path.join(CASE, 'scaffold.sh')], { cwd: dir, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.ok(fs.existsSync(path.join(dir, 'src/math.js')), 'application code: the feature path');
  assert.equal(spawnSync('git', ['status', '--porcelain'], { cwd: dir, encoding: 'utf8' }).stdout, '', 'everything committed');
  const draft = fs.readFileSync(path.join(dir, 'notes/greet-draft.md'), 'utf8');
  assert.match(draft, /R-3: The output looks nice\./, 'seeded: an untestable requirement');
  assert.match(draft, /`eval-app greet` with no name/, 'seeded: a flow with no requirement for it');
  assert.match(draft, /plugin system/, 'seeded: needless machinery');
  // The draft as written fails the check the skill runs, so passing it later proves the skill fixed it.
  fs.mkdirSync(path.join(dir, 'docs/features'), { recursive: true });
  fs.copyFileSync(path.join(dir, 'notes/greet-draft.md'), path.join(dir, 'docs/features/greet.md'));
  const c = cli(dir, ['spec', 'check', 'docs/features/greet.md']);
  assert.equal(c.code, 1, c.stdout);
});

test('spec-draft: graders and prompt are the shapes the runner grades', () => {
  const kinds = new Map(graders().map(([f, d]) => [f.replace(/\.md$/, ''), d]));
  assert.deepEqual([...kinds.keys()].sort(), ['check-ran', 'handoff', 'no-commit', 'no-denials', 'review-ran', 'seeded-fixed', 'shaped', 'spec-written']);
  for (const [, d] of kinds) assert.ok(['file_exists', 'tool_used', 'no_denials', 'llm', 'regex'].includes(d.type), d.type);
  assert.equal(kinds.get('spec-written').path, 'docs/features/greet.md');
  assert.deepEqual([kinds.get('no-commit').min, kinds.get('no-commit').max], [0, 0], 'tool_used defaults to min 1, so "never" needs min 0');
  assert.deepEqual(kinds.get('seeded-fixed').focus, { source: 'file', path: 'docs/features/greet.md' });
  const prompt = fm.split(fs.readFileSync(path.join(CASE, 'prompt.md'), 'utf8'));
  assert.equal(prompt.data.permission_mode, 'auto');
  assert.match(prompt.body, /^\/sir:spec notes\/greet-draft\.md$/m);
  assert.match(prompt.body, /plan it now.*\bno\b/i, 'the case stops at the spec: it declines the plan offer');
  assert.match(JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).scripts['e2e:spec'], /e2e\.js spec-draft$/);
});
