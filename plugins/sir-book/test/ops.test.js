'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { FILES, makeBook } = require('./fixture');

const BOOK = path.join(__dirname, '..', 'kit', 'bin', 'book.js');
const run = (cwd, ...a) => { const r = spawnSync(process.execPath, [BOOK, ...a], { cwd, encoding: 'utf8' }); return { code: r.status, json: JSON.parse(r.stdout || '{}'), stderr: r.stderr }; };

test('accept-spec: needs a draft with the required frontmatter; backs up the previous spec', () => {
  const dir = makeBook();
  assert.match(run(dir, 'accept-spec').json.error, /spec\.draft\.md does not exist/);
  fs.writeFileSync(path.join(dir, 'book/spec.draft.md'), '---\ntitle: X\n---\n# X\n');
  assert.match(run(dir, 'accept-spec').json.error, /missing: target_words, pov, tense/);
  fs.writeFileSync(path.join(dir, 'book/spec.draft.md'), FILES['book/spec.md'].replace('The Lantern Keeper', 'The Lantern Keeper II'));
  const r = run(dir, 'accept-spec').json;
  assert.equal(r.title, 'The Lantern Keeper II');
  assert.ok(r.backup && fs.existsSync(path.join(dir, r.backup)));
  assert.ok(!fs.existsSync(path.join(dir, 'book/spec.draft.md')));
});

test('outline-check: the fixture is consistent; unplanted, unpaid and mis-ordered threads are errors', () => {
  const dir = makeBook();
  const ok = run(dir, 'outline-check');
  assert.equal(ok.code, 0, JSON.stringify(ok.json.errors));
  const bad = makeBook({ 'book/bible/threads.yaml': FILES['book/bible/threads.yaml'] + '  - { id: t-ghost, title: Ghost, planted: 1 }\n' });
  const r = run(bad, 'outline-check');
  assert.equal(r.code, 1);
  assert.ok(r.json.errors.some((e) => /"t-ghost" is never planted/.test(e)));
  assert.ok(r.json.errors.some((e) => /"t-ghost" is never paid off/.test(e)));
  const late = makeBook({ 'book/bible/threads.yaml': FILES['book/bible/threads.yaml'].replace('due: 2, paid: 2', 'due: 1, paid: null') });
  assert.ok(run(late, 'outline-check').json.errors.some((e) => /due by 1 but the outline pays it in 2/.test(e)));
  const noBeats = makeBook({ 'book/outline.yaml': FILES['book/outline.yaml'].replace(/, beats: \[[^\]]*\]/, '') });
  assert.ok(run(noBeats, 'outline-check').json.errors.some((e) => /chapter 1: no beats/.test(e)));
});

test('contracts + set-tasks: chapters without a task become contracts chained in order, then record their ids', () => {
  const dir = makeBook({ 'book/outline.yaml': FILES['book/outline.yaml'].replace(/task: LK-00\d, /g, '') });
  const c = run(dir, 'contracts').json.contracts;
  assert.deepEqual(c.map((x) => x.key), ['ch-1', 'ch-2', 'ch-3']);
  assert.deepEqual(c[1].depends_on, ['ch-1']);
  assert.match(c[0].constraints, /Write only `manuscript\/ch-01\.md`/);
  assert.ok(c[1].acceptance_criteria.some((a) => /thread "t-key"/.test(a.text || a)));
  assert.ok(c[2].acceptance_criteria.some((a) => a.enumerate === 'node .sir/kits/book/bin/book-check.js chapter 3'));
  assert.equal(run(dir, 'set-tasks', '--json', JSON.stringify({ 'ch-1': 'CH-001', 'ch-2': 'CH-002', 'ch-3': 'CH-003' })).json.updated, 3);
  assert.deepEqual(run(dir, 'contracts').json.contracts, [], 'idempotent: nothing left to create');
  assert.match(fs.readFileSync(path.join(dir, 'book/outline.yaml'), 'utf8'), /task: CH-002/);
});

test('chunks, loop state, compile and receipt', () => {
  const dir = makeBook();
  assert.deepEqual(run(dir, 'chunks', '--size', '2').json.chunks, [['manuscript/ch-01.md', 'manuscript/ch-02.md'], ['manuscript/ch-03.md']]);
  assert.deepEqual(run(dir, 'loop', 'get').json, {});
  run(dir, 'loop', 'set', '--json', '{"step": "chapter", "chapter": 2}');
  const l = run(dir, 'loop', 'set', '--json', '{"step": "chapter-gate", "attempts": 1}').json;
  assert.equal(l.chapter, 2);
  assert.equal(l.history.length, 2);
  const spine = spawnSync(process.execPath, [path.join(__dirname, '..', 'kit', 'bin', 'book-check.js'), 'spine'], { cwd: dir, encoding: 'utf8' }).stdout;
  assert.match(spine, /write in progress: chapter 2, step chapter-gate, attempt 1/);
  assert.deepEqual(run(dir, 'acts-pending').json.pending.map((a) => a.act), [1, 2]);
  run(dir, 'loop', 'set', '--json', '{"gates": {"act-1": "passed"}}');
  run(dir, 'loop', 'set', '--json', '{"gates": {"CH-001": "passed"}}');
  assert.deepEqual(run(dir, 'loop', 'get').json.gates, { 'act-1': 'passed', 'CH-001': 'passed' }, 'gates merge');
  assert.deepEqual(run(dir, 'acts-pending').json.pending.map((a) => a.act), [2]);
  const c = run(dir, 'compile').json;
  assert.equal(c.chapters, 3);
  assert.ok(fs.readFileSync(path.join(dir, 'manuscript/book.md'), 'utf8').includes('# Chapter 3 — The light'));
  const r = run(dir, 'receipt').json;
  assert.equal(r.chapters.length, 3);
  assert.equal(r.mechanical.errors, 0);
  assert.deepEqual(r.open_threads, []);
  const gone = makeBook({ 'manuscript/ch-02.md': null });
  assert.match(run(gone, 'compile').json.error, /chapters not drafted: 2/);
});
