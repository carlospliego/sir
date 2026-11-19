'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { mkRepo, cli } = require('./helpers');
const yaml = require('../lib/yaml');

const pkg = JSON.stringify({ version: '1.0.0', scripts: { test: 'node --test' } });

test('init apply scaffolds every artifact and verify passes', () => {
  const dir = mkRepo({ 'package.json': pkg });
  const r = cli(dir, ['init', 'apply', '--json', '{"prefix":"DEMO"}']);
  assert.equal(r.code, 0, r.stdout);
  for (const f of ['.sir/config.yaml', '.sir/policy.yaml', '.sir/lessons.md', 'work/todo.md', 'CLAUDE.md', '.gitignore']) {
    assert.ok(fs.existsSync(path.join(dir, f)), f);
  }
  const cfg = yaml.parse(fs.readFileSync(path.join(dir, '.sir/config.yaml'), 'utf8'));
  assert.equal(cfg.project.prefix, 'DEMO');
  assert.equal(cfg.checks.test, 'npm test');
  assert.match(fs.readFileSync(path.join(dir, '.gitignore'), 'utf8'), /^\.sir\/runs\/$/m);
  assert.ok(fs.readFileSync(path.join(dir, 'CLAUDE.md'), 'utf8').split('\n').length < 100);
  const v = cli(dir, ['init', 'verify']);
  assert.equal(v.code, 0, v.stdout);
  assert.ok(v.json.results.every((x) => x.ok));
});

test('init is idempotent and never overwrites existing files', () => {
  const dir = mkRepo({ 'package.json': pkg, 'CLAUDE.md': '# mine\n', '.gitignore': 'node_modules\n' });
  cli(dir, ['init', 'apply', '--json', '{"prefix":"DEMO"}']);
  fs.appendFileSync(path.join(dir, 'work/todo.md'), '- [ ] `DEMO-001` — keep me\n');
  const cfgPath = path.join(dir, '.sir/config.yaml');
  fs.writeFileSync(cfgPath, fs.readFileSync(cfgPath, 'utf8').replace('test: npm test', 'test: npm run test:unit'));
  const r = cli(dir, ['init', 'apply', '--json', '{"prefix":"OTHER"}']);
  assert.equal(r.code, 0, r.stdout);
  assert.equal(fs.readFileSync(path.join(dir, 'CLAUDE.md'), 'utf8'), '# mine\n');
  assert.match(fs.readFileSync(path.join(dir, 'work/todo.md'), 'utf8'), /keep me/);
  const cfg = yaml.parse(fs.readFileSync(cfgPath, 'utf8'));
  assert.equal(cfg.project.prefix, 'DEMO', 'existing prefix kept');
  assert.equal(cfg.checks.test, 'npm run test:unit', 'user edit kept');
  const gi = fs.readFileSync(path.join(dir, '.gitignore'), 'utf8');
  assert.equal((gi.match(/\.sir\/runs\//g) || []).length, 1);
});

test('init verify reports missing artifacts and exits 1', () => {
  const dir = mkRepo({ 'package.json': pkg });
  cli(dir, ['init', 'apply', '--json', '{"prefix":"DEMO"}']);
  fs.rmSync(path.join(dir, 'work/todo.md'));
  const v = cli(dir, ['init', 'verify']);
  assert.equal(v.code, 1);
  assert.ok(v.json.results.find((x) => x.name.includes('todo.md') && !x.ok));
});

test('init rejects an invalid prefix', () => {
  const dir = mkRepo({});
  const r = cli(dir, ['init', 'apply', '--json', '{"prefix":"bad prefix"}']);
  assert.equal(r.code, 1);
  assert.match(r.json.error, /prefix/);
});

// PDLC Step 3: after a scaffold merges, re-running init picks up the checks it added. A check left
// unset (null) is a gap to fill; a check the user set is kept.
test('init re-run fills checks that were unset when a scaffold adds them', () => {
  const dir = mkRepo({ 'README.md': '# empty\n' });
  cli(dir, ['init', 'apply', '--json', '{"prefix":"DEMO"}']);
  const cfgPath = path.join(dir, '.sir/config.yaml');
  assert.equal(yaml.parse(fs.readFileSync(cfgPath, 'utf8')).checks.test, null);
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ version: '0.1.0', scripts: { test: 'node --test', lint: 'eslint .' } }));
  const r = cli(dir, ['init', 'apply', '--json', '{}']);
  assert.equal(r.code, 0, r.stdout);
  assert.ok(r.json.updated.includes('.sir/config.yaml'), r.stdout);
  const cfg = yaml.parse(fs.readFileSync(cfgPath, 'utf8'));
  assert.equal(cfg.checks.test, 'npm test');
  assert.equal(cfg.checks.lint, 'npm run lint');
  assert.equal(cfg.project.prefix, 'DEMO', 'existing values kept');
});

// After the scaffold, init filled the checks in the config but CLAUDE.md still said none were configured.
test('an init re-run rewrites only its own lines in an existing CLAUDE.md', () => {
  const fs = require('fs');
  const path = require('path');
  const { initRepo } = require('./helpers');
  const init = require('../lib/init');
  const detect = require('../lib/detect');
  const dir = initRepo();
  fs.rmSync(path.join(dir, 'CLAUDE.md'), { force: true });
  fs.rmSync(path.join(dir, '.sir'), { recursive: true, force: true });
  fs.rmSync(path.join(dir, 'package.json'), { force: true });
  init.apply(dir, detect.detect(dir), {});
  const name = require('../lib/config').load(dir, { strict: false }).config.project.name;
  const md = path.join(dir, 'CLAUDE.md');
  assert.match(fs.readFileSync(md, 'utf8'), /No checks configured yet/);
  fs.appendFileSync(md, '\n## Owner notes\nKeep this.\n');
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: 'x', scripts: { test: 'node --test' } }));
  const r = init.apply(dir, detect.detect(dir), { about: `${name}: see work/initiatives/x/project.md.` });
  assert.ok(r.updated.includes('CLAUDE.md'));
  const text = fs.readFileSync(md, 'utf8');
  assert.doesNotMatch(text, /No checks configured yet/);
  assert.match(text, /- test: `npm test`/);
  assert.match(text, /see work\/initiatives\/x\/project\.md\./);
  assert.doesNotMatch(text, /one or two sentences/);
  assert.match(text, /Keep this\./);
  assert.ok(init.apply(dir, detect.detect(dir), {}).kept.includes('CLAUDE.md'), 'a second re-run changes nothing');
});

test('init offers Opus as a checker model alongside Sonnet, Haiku and skip', () => {
  const skill = fs.readFileSync(path.join(__dirname, '..', 'skills', 'init', 'SKILL.md'), 'utf8');
  const step = skill.split('\n').find((l) => l.includes('**Model routing**'));
  assert.ok(step, 'Step 5 has a model routing extra');
  for (const alias of ['sonnet', 'opus', 'haiku', 'inherit']) assert.match(step, new RegExp('`check: ' + alias + '`'), `offers check: ${alias}`);
  assert.match(step, /Sonnet checks \(Recommended\)/, 'Sonnet stays the recommended default');
});
