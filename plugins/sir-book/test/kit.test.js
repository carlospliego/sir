'use strict';
// Kit contract: the book kit, vendored into a repo, drives the real sir core (init, policy, scope,
// checks). Uses the core from this monorepo — at runtime the two plugins never read each other's files.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const CORE = path.join(__dirname, '..', '..', 'sir');
const { mkRepo, cli, git } = require(path.join(CORE, 'test', 'helpers'));
const policy = require(path.join(CORE, 'lib', 'policy'));
const KIT = path.join(__dirname, '..', 'kit');

function bookRepo() {
  const dir = mkRepo({ 'README.md': '# My novel\n' }, { name: 'salt-road' });
  assert.equal(cli(dir, ['kit', 'add', KIT]).json.added, 'book');
  const r = cli(dir, ['init', 'apply', '--kit', 'book', '--json', '{}']);
  assert.equal(r.code, 0, r.stdout);
  return dir;
}

test('init with the book kit: config, prefix, checks, scaffold, lessons, env.json', () => {
  const dir = bookRepo();
  const cfg = cli(dir, ['config', 'show']).json.config;
  assert.equal(cfg.kit, 'book');
  assert.equal(cfg.project.prefix, 'CH');
  assert.match(cfg.checks.chapter, /book-check\.js chapter \{task\}/);
  for (const f of ['book/spec.md', 'book/outline.yaml', 'book/bible/characters.yaml', 'book/bible/threads.yaml', 'book/bible/style.md', 'book/summaries/.gitkeep', 'manuscript/.gitkeep', 'CLAUDE.md', 'work/todo.md']) {
    assert.ok(fs.existsSync(path.join(dir, f)), f);
  }
  assert.match(fs.readFileSync(path.join(dir, 'CLAUDE.md'), 'utf8'), /^# salt-road/);
  assert.match(fs.readFileSync(path.join(dir, '.sir/lessons.md'), 'utf8'), /## manuscript\/\*\*/);
  assert.ok(fs.existsSync(path.join(dir, '.sir/runs/env.json')));
  assert.equal(cli(dir, ['init', 'verify']).code, 0);
  assert.deepEqual(cli(dir, ['review', 'profiles']).json.profiles, ['act', 'chapter', 'continuity', 'manuscript', 'outline', 'spec']);
  const spine = cli(dir, ['spine']).stdout;
  assert.match(spine, /kit book/);
  assert.match(spine, /\/sir-book:write/);
  // Re-running init keeps everything (never overwrites).
  fs.writeFileSync(path.join(dir, 'book/spec.md'), '# mine\n');
  cli(dir, ['init', 'apply', '--kit', 'book', '--json', '{}']);
  assert.equal(fs.readFileSync(path.join(dir, 'book/spec.md'), 'utf8'), '# mine\n');
});

test('policy: the spec is the author\'s; the drafter writes only its own chapter; continuity reader is read-only', () => {
  const dir = bookRepo();
  const ev = (toolName, rel, agentType) => policy.evaluate({ toolName, toolInput: { file_path: path.join(dir, rel) }, cwd: dir, agentType });
  assert.equal(ev('Edit', 'book/spec.md').decision, 'deny');
  assert.equal(ev('Write', 'book/spec.md', 'sir-book:drafter').decision, 'deny');
  assert.equal(ev('Read', 'book/spec.md', 'sir-book:drafter').decision, 'none', 'everyone may read the spec');
  assert.equal(ev('Write', 'book/spec.draft.md').decision, 'none', 'the spec skill drafts beside it');
  // Outline with two chapters → two contracts; the drafter is scoped to the active one.
  fs.writeFileSync(path.join(dir, 'book/outline.yaml'), 'title: T\nchapters:\n  - { n: 1, task: CH-001, title: One, words: [100, 200], beats: [a] }\n  - { n: 2, task: CH-002, title: Two, words: [100, 200], beats: [b] }\n');
  for (const t of ['Chapter 1: One', 'Chapter 2: Two']) cli(dir, ['task', 'add', '--title', t]);
  cli(dir, ['task', 'active', 'CH-002']);
  assert.deepEqual(cli(dir, ['kit', 'scope', 'CH-002']).json.writes, ['manuscript/ch-02.md']);
  assert.equal(ev('Write', 'manuscript/ch-02.md', 'sir-book:drafter').decision, 'none');
  const other = ev('Write', 'manuscript/ch-01.md', 'sir-book:drafter');
  assert.equal(other.decision, 'deny');
  assert.match(other.reason, /may only write manuscript\/ch-02\.md/);
  assert.equal(ev('Write', 'book/bible/characters.yaml', 'sir-book:drafter').decision, 'deny');
  assert.equal(ev('Edit', 'book/bible/characters.yaml', 'sir-book:bible-keeper').decision, 'none');
  assert.equal(ev('Edit', 'manuscript/ch-02.md', 'sir-book:bible-keeper').decision, 'deny');
  assert.equal(ev('Write', 'book/summaries/ch-02.md', 'sir-book:summarizer').decision, 'none');
  assert.equal(ev('Write', 'book/summaries/ch-02.md', 'sir-book:continuity-reader').decision, 'deny');
});

test('checks run the kit\'s chapter check with the task id; verify judges by quote; branch isolation + checkpoint', () => {
  const dir = bookRepo();
  fs.writeFileSync(path.join(dir, 'book/outline.yaml'), 'title: T\nchapters:\n  - { n: 1, task: CH-001, title: One, words: [3, 50], beats: [a] }\n');
  cli(dir, ['task', 'add', '--title', 'Chapter 1: One']);
  fs.writeFileSync(path.join(dir, 'manuscript/ch-01.md'), '# Chapter 1\n\nThe tide came in over the salt road at dusk.\n');
  const r = cli(dir, ['checks', 'run', 'all', '--task', 'CH-001']).json;
  assert.deepEqual(r.results.map((x) => [x.name, x.result]), [['chapter', 'pass']]);
  assert.equal(cli(dir, ['kit', 'gate', 'final']).json.review.join(','), 'manuscript,continuity');
  assert.equal(cli(dir, ['kit', 'show']).json.verify.judge, 'quote');
  assert.equal(cli(dir, ['git', 'work-branch']).json.branch, 'book/draft');
  assert.equal(cli(dir, ['git', 'checkpoint', 'CH-001', '--message', 'Chapter 1 drafted']).json.committed, true);
  assert.match(git(dir, 'log', '-1', '--format=%s'), /^checkpoint\(CH-001\): Chapter 1 drafted$/);
});

test('task import + book contracts: every chapter becomes a lint-clean contract chained to the previous one', () => {
  const dir = bookRepo();
  const { FILES } = require('./fixture');
  for (const [rel, body] of Object.entries(FILES)) { if (rel.startsWith('book/')) { fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true }); fs.writeFileSync(path.join(dir, rel), body.replace(/task: LK-00\d, /g, '')); } }
  const { spawnSync } = require('child_process');
  const book = (...a) => JSON.parse(spawnSync(process.execPath, [path.join(dir, '.sir/kits/book/bin/book.js'), ...a], { cwd: dir, encoding: 'utf8' }).stdout);
  const { contracts } = book('contracts');
  const imp = cli(dir, ['task', 'import', '--json', JSON.stringify({ tasks: contracts })]).json;
  assert.equal(imp.ok, true, JSON.stringify(imp));
  assert.deepEqual(imp.map, { 'ch-1': 'CH-001', 'ch-2': 'CH-002', 'ch-3': 'CH-003' });
  for (const id of ['CH-001', 'CH-002', 'CH-003']) assert.deepEqual(cli(dir, ['task', 'validate', id]).json.errors, [], id);
  assert.deepEqual(cli(dir, ['task', 'show', 'CH-002']).json.parsed.depends_on, ['CH-001']);
  const c3 = fs.readFileSync(path.join(dir, 'work/tasks/CH-003.md'), 'utf8');
  assert.match(c3, /- enumerate: `node \.sir\/kits\/book\/bin\/book-check\.js chapter 3`/);
  book('set-tasks', '--json', JSON.stringify(imp.map));
  assert.equal(cli(dir, ['task', 'import', '--json', JSON.stringify({ tasks: contracts })]).json.existing.length, 3, 'idempotent by title');
  assert.deepEqual(book('contracts').contracts, []);
  // Chapter 2 is blocked until chapter 1 is done.
  const next = cli(dir, ['task', 'next', '3']).json;
  assert.deepEqual(next.pick, ['CH-001']);
  assert.deepEqual(next.blocked.map((b) => b.id), ['CH-002', 'CH-003']);
});
