'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const packs = require('../lib/packs');
const policy = require('../lib/policy');
const { initRepo, cli, git } = require('./helpers');

test('built-in packs validate; pack policy examples behave as declared once installed', () => {
  const ids = packs.builtins().map((p) => p.id);
  assert.deepEqual(ids, ['node-typescript', 'python']);
  const dir = initRepo({ 'a.py': 'x', 'b.ts': 'y' });
  for (const id of ids) cli(dir, ['pack', 'add', id]);
  for (const p of packs.builtins()) {
    for (const r of (p.policy || {}).rules || []) {
      const id = `${p.id}:${r.id}`.replace(/[^a-z0-9-]/g, '-');
      for (const ex of r.examples.match) assert.equal(policy.evaluate({ toolName: 'Bash', toolInput: { command: ex }, cwd: dir }).rule, id, ex);
      for (const ex of r.examples.no_match) assert.notEqual(policy.evaluate({ toolName: 'Bash', toolInput: { command: ex }, cwd: dir }).rule, id, ex);
    }
  }
});

test('pack add/list/suggest/remove; add reports suggested checks and lessons; refuses double install', () => {
  const dir = initRepo({ 'app/main.py': 'x', 'pyproject.toml': '[project]\nname="x"\n' });
  const s = cli(dir, ['pack', 'suggest']).json.map((p) => p.id);
  assert.deepEqual(s, ['python']);
  const a = cli(dir, ['pack', 'add', 'python']).json;
  assert.equal(a.ok, true);
  assert.deepEqual(a.review.code, ['python-idioms']);
  assert.equal(a.suggested_checks.typecheck, 'mypy .');
  assert.ok(a.suggested_lessons.length >= 2);
  assert.ok(fs.existsSync(path.join(dir, '.sir/packs/python/specialists/python-idioms.md')));
  assert.match(cli(dir, ['pack', 'add', 'python']).json.error, /already installed/);
  assert.equal(cli(dir, ['pack', 'add', 'python', '--replace']).json.ok, true);
  assert.deepEqual(cli(dir, ['pack', 'suggest']).json, []);
  assert.deepEqual(cli(dir, ['pack', 'list']).json.installed.map((p) => p.id), ['python']);
  assert.match(cli(dir, ['pack', 'add', 'cobol']).json.error, /no pack/);
  cli(dir, ['pack', 'remove', 'python']);
  assert.deepEqual(cli(dir, ['pack', 'list']).json.installed, []);
});

test('review roster: pack specialists join only when the pack applies; lite keeps only lite pack specialists', () => {
  const dir = initRepo({ 'inv/stock.py': 'def f(x=[]):\n    return x\n', 'web/app.ts': 'export const a = 1;\n' });
  git(dir, 'add', '-A'); git(dir, 'commit', '-q', '-m', 'code');
  cli(dir, ['pack', 'add', 'python']);
  cli(dir, ['pack', 'add', 'node-typescript']);
  const full = cli(dir, ['review', 'init', 'code', '--paths', 'inv', '--full']).json;
  const ids = full.specialists.map((s) => s.id);
  assert.ok(ids.includes('python-idioms'));
  assert.ok(!ids.includes('ts-async-pitfalls'), 'TS pack does not apply to a Python-only scope');
  assert.ok(fs.existsSync(full.specialists.find((s) => s.id === 'python-idioms').brief));
  const sec = cli(dir, ['review', 'init', 'security', '--paths', 'inv', '--full']).json.specialists.map((s) => s.id);
  assert.ok(sec.includes('python-unsafe-apis'));
  const lite = cli(dir, ['review', 'init', 'security', '--paths', 'inv', '--lite']).json;
  assert.ok(!lite.specialists.some((s) => s.id === 'python-unsafe-apis'));
  assert.ok(lite.skipped.some((s) => s.id === 'python-unsafe-apis'));
});

test('pack policy cannot loosen the plugin default', () => {
  const dir = initRepo();
  const src = path.join(dir, 'mypack');
  fs.mkdirSync(src);
  fs.writeFileSync(path.join(src, 'pack.yaml'), 'id: loose\ntitle: Loose pack\nversion: 1\napplies_when: ["**/*"]\npolicy:\n  rules:\n    - { id: git-push-force, class: read, match: "Bash(git push --force*)" }\n');
  cli(dir, ['pack', 'add', 'mypack']);
  assert.equal(policy.evaluate({ toolName: 'Bash', toolInput: { command: 'git push --force' }, cwd: dir }).class, 'destructive');
});
