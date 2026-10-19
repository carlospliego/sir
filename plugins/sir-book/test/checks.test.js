'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { spawnSync } = require('child_process');
const book = require('../kit/lib/book');
const { FILES, makeBook } = require('./fixture');

const CLI = path.join(__dirname, '..', 'kit', 'bin', 'book-check.js');
const errorsOf = (fs_) => fs_.filter((f) => f.severity === 'error');
const chapter = (dir, n, only) => book.runChapter(book.load(dir), n, only);
const edit = (rel, from, to) => { const k = rel.replace(/^books\/[^/]+\//, ''); assert.ok(FILES[k].includes(from), `fixture lacks "${from}"`); return { [k]: FILES[k].replace(from, to) }; };

test('the clean fixture passes every chapter gate and the final pass', () => {
  const dir = makeBook();
  for (const n of [1, 2, 3]) assert.deepEqual(errorsOf(chapter(dir, n)), [], `chapter ${n}`);
  assert.deepEqual(errorsOf(book.runFinal(book.load(dir))), []);
});

test('wordcount: too short and missing chapters are errors', () => {
  const dir = makeBook({ 'books/lantern-keeper/manuscript/ch-02.md': '# Chapter 2\n\nToo short.\n' });
  assert.match(errorsOf(chapter(dir, 2, ['wordcount']))[0].message, /below the minimum 80/);
  const gone = makeBook({ 'books/lantern-keeper/manuscript/ch-03.md': null });
  assert.match(errorsOf(chapter(gone, 3, ['wordcount']))[0].message, /does not exist/);
});

test('names: a misspelled character name and a forbidden variant are caught with the line', () => {
  const dir = makeBook(edit('books/lantern-keeper/manuscript/ch-02.md', 'stood beside Mara at', 'stood beside Marra at'));
  const e = errorsOf(chapter(dir, 2, ['names']));
  assert.equal(e.length, 1);
  assert.match(e[0].message, /"Marra" looks like a misspelling of "Mara"/);
  assert.equal(e[0].line, 3);
  const v = makeBook(edit('books/lantern-keeper/manuscript/ch-03.md', 'beam across Kestrel Bay', 'beam across Kestral Bay'));
  assert.ok(errorsOf(chapter(v, 3, ['names'])).some((f) => /forbidden variant/.test(f.message)));
});

test('names: ordinary capitalised words and allowed names are not flagged', () => {
  const dir = makeBook(edit('books/lantern-keeper/manuscript/ch-01.md', 'Old Petra watched', 'Have you seen Maria? Petra watched'));
  assert.ok(errorsOf(chapter(dir, 1, ['names'])).some((f) => /Maria/.test(f.message)));
  const ok = makeBook({ ...edit('books/lantern-keeper/manuscript/ch-01.md', 'Old Petra watched', 'Have you seen Maria? Petra watched'), 'bible/glossary.yaml': 'terms: []\nallow: [Maria]\n' });
  assert.deepEqual(errorsOf(chapter(ok, 1, ['names'])), []);
});

test('banned phrases from the style guide are errors, case-insensitive', () => {
  const dir = makeBook(edit('books/lantern-keeper/manuscript/ch-03.md', 'When the wick caught', 'Suddenly the wick caught'));
  assert.match(errorsOf(chapter(dir, 3, ['banned']))[0].message, /banned phrase "suddenly"/);
});

test('facts: a contradicted eye colour is caught; the bible value passes', () => {
  const dir = makeBook(edit('books/lantern-keeper/manuscript/ch-01.md', "Mara's green eyes", "Mara's blue eyes"));
  const e = errorsOf(chapter(dir, 1, ['facts']));
  assert.equal(e.length, 1);
  assert.match(e[0].message, /eyes are "green" in the bible, but this sentence says "blue"/);
});

test('threads: a thread due in this chapter but unpaid blocks the chapter; final requires every thread closed', () => {
  const unpaid = makeBook({ 'bible/threads.yaml': 'threads:\n  - { id: t-key, title: The brass key, planted: 1, due: 2, paid: null }\n' });
  assert.equal(errorsOf(chapter(unpaid, 1, ['threads'])).length, 0, 'not due yet in ch 1');
  assert.deepEqual(errorsOf(chapter(unpaid, 2, ['threads'])), [], 'before the bible sync, a thread due in this chapter is judged on the page');
  assert.match(errorsOf(book.runChapter(book.load(unpaid), 2, ['threads'], { synced: true }))[0].message, /due by chapter 2 and is still open/);
  assert.match(errorsOf(chapter(unpaid, 3, ['threads']))[0].message, /due by chapter 2 and is still open/, 'overdue from an earlier chapter is always an error');
  const never = makeBook({ 'bible/threads.yaml': 'threads:\n  - { id: t-ghost, title: The ghost ship, planted: 1, due: null, paid: null }\n' });
  assert.deepEqual(errorsOf(chapter(never, 3, ['threads'])), []);
  assert.ok(errorsOf(book.runFinal(book.load(never))).some((f) => /opened but never paid off/.test(f.message)));
  const early = makeBook({ 'bible/threads.yaml': 'threads:\n  - { id: t-x, planted: 3, due: 3, paid: 2 }\n' });
  assert.ok(errorsOf(book.runFinal(book.load(early))).some((f) => /paid in chapter 2 before it is planted in chapter 3/.test(f.message)));
});

test('timeline: an out-of-order event is an error unless marked flashback', () => {
  const bad = 'events:\n  - { id: a, chapter: 1, at: 1890-10-05 }\n  - { id: b, chapter: 2, at: 1890-10-01 }\n';
  assert.match(errorsOf(chapter(makeBook({ 'bible/timeline.yaml': bad }), 2, ['timeline']))[0].message, /"b".*earlier than "a"/);
  const fb = bad.replace('at: 1890-10-01 }', 'at: 1890-10-01, flashback: true }');
  assert.deepEqual(errorsOf(chapter(makeBook({ 'bible/timeline.yaml': fb }), 2, ['timeline'])), []);
});

test('repetition: a distinctive phrase reused across chapters is a warning on the later chapter', () => {
  const dir = makeBook(edit('books/lantern-keeper/manuscript/ch-03.md', 'Down on the quay', 'Through the window, Lantern Rock stood black against the evening. Down on the quay'));
  const w = chapter(dir, 3, ['repetition']).filter((f) => f.check === 'repetition');
  assert.ok(w.length >= 1 && w.every((f) => f.severity === 'warn'));
  assert.match(w[0].message, /also appears in chapter 1/);
});

test('exits: a character named in narration after their exit is a final-pass warning', () => {
  const dir = makeBook(edit('books/lantern-keeper/manuscript/ch-03.md', 'Tobin raised his arm', 'Petra raised her arm'));
  const f = book.runFinal(book.load(dir)).filter((x) => x.check === 'exits');
  assert.equal(f.length, 1);
  assert.equal(f[0].chapter, 3);
});

test('voice: present-tense narration in a past-tense book is a warning', () => {
  const present = Array.from({ length: 30 }, () => 'She walks to the window and looks out. He says nothing and turns away.').join(' ');
  const dir = makeBook({ 'books/lantern-keeper/manuscript/ch-02.md': `# Chapter 2\n\n${present}\n` });
  assert.ok(chapter(dir, 2, ['voice']).some((f) => f.check === 'tense'));
});

test('final pass: a manuscript more than 15% short of the target is an error', () => {
  const dir = makeBook({ 'spec.md': FILES['spec.md'].replace('target_words: 360', 'target_words: 2000') });
  assert.ok(errorsOf(book.runFinal(book.load(dir))).some((f) => /target is 2000/.test(f.message)));
});

test('length: running long is a warning, never an error (the story matters more than the count)', () => {
  const long = Array.from({ length: 400 }, () => 'The tide came in.').join(' ');
  const dir = makeBook(edit('books/lantern-keeper/manuscript/ch-02.md', 'stood beside Mara at', `${long} stood beside Mara at`));
  const c = chapter(dir, 2, ['wordcount']);
  assert.deepEqual(errorsOf(c), []);
  assert.ok(c.some((x) => x.severity === 'warning' && /above the maximum/.test(x.message)));
  const over = makeBook({ 'spec.md': FILES['spec.md'].replace('target_words: 360', 'target_words: 100') });
  const fin = book.runFinal(book.load(over));
  assert.ok(!errorsOf(fin).some((x) => x.check === 'wordcount'));
  assert.ok(fin.some((x) => x.severity === 'warning' && /target is 100/.test(x.message)));
});

test('bible: malformed entries are errors before anything else is checked', () => {
  const dir = makeBook({ 'bible/characters.yaml': 'characters:\n  - { name: No Id }\n  - { id: a, name: A, aliases: x }\n  - { id: a, name: B }\n', 'bible/threads.yaml': 'threads:\n  - { id: t, planted: one }\n' });
  const e = errorsOf(chapter(dir, 1, ['bible'])).map((f) => f.message);
  assert.ok(e.some((m) => /entry 1 needs id and name/.test(m)));
  assert.ok(e.some((m) => /aliases must be a list/.test(m)));
  assert.ok(e.some((m) => /duplicate id "a"/.test(m)));
  assert.ok(e.some((m) => /planted must be a chapter number/.test(m)));
});

test('CLI: exit codes, human output, json and spine', () => {
  const clean = makeBook();
  const ok = spawnSync(process.execPath, [CLI, 'chapter', '2'], { cwd: clean, encoding: 'utf8' });
  assert.equal(ok.status, 0, ok.stdout + ok.stderr);
  assert.match(ok.stdout, /chapter 2: 0 error/);
  const byTask = spawnSync(process.execPath, [CLI, 'chapter', 'LK-002', '--json'], { cwd: clean, encoding: 'utf8' });
  assert.equal(JSON.parse(byTask.stdout).ok, true);
  const bad = makeBook(edit('books/lantern-keeper/manuscript/ch-02.md', 'stood beside Mara at', 'stood beside Marra at'));
  const r = spawnSync(process.execPath, [CLI, 'chapter', '2'], { cwd: bad, encoding: 'utf8' });
  assert.equal(r.status, 1);
  assert.match(r.stdout, /^error \[names\] ch 2:3/m);
  const spine = spawnSync(process.execPath, [CLI, 'spine'], { cwd: clean, encoding: 'utf8' });
  assert.match(spine.stdout, /The Lantern Keeper · 3\/3 chapters drafted · \d+\/360 words/);
  const scope = spawnSync(process.execPath, [CLI, 'scope', 'LK-003'], { cwd: clean, encoding: 'utf8' });
  assert.deepEqual(JSON.parse(scope.stdout).writes, ['books/lantern-keeper/manuscript/ch-03.md']);
  // A revision task resolves to the chapters its contract names.
  require('fs').mkdirSync(path.join(clean, 'work', 'tasks'), { recursive: true });
  require('fs').writeFileSync(path.join(clean, 'work', 'tasks', 'LK-009.md'), '# LK-009 — Revise: seam\n\n## Constraints\n- Write only `books/lantern-keeper/manuscript/ch-02.md` and `books/lantern-keeper/manuscript/ch-03.md`.\n\n## Acceptance Criteria\n- [ ] x\n');
  assert.deepEqual(JSON.parse(spawnSync(process.execPath, [CLI, 'scope', 'LK-009'], { cwd: clean, encoding: 'utf8' }).stdout).writes, ['books/lantern-keeper/manuscript/ch-02.md', 'books/lantern-keeper/manuscript/ch-03.md']);
  assert.match(spawnSync(process.execPath, [CLI, 'chapter', 'LK-009'], { cwd: clean, encoding: 'utf8' }).stdout, /chapters 2, 3: 0 error/);
  const usage = spawnSync(process.execPath, [CLI, 'chapter', '9'], { cwd: clean, encoding: 'utf8' });
  assert.equal(usage.status, 2);
});

test('the vendored YAML parser is identical to the core copy', () => {
  const fs = require('fs');
  const core = path.join(__dirname, '..', '..', 'sir', 'lib', 'yaml.js');
  assert.equal(fs.readFileSync(path.join(__dirname, '..', 'kit', 'lib', 'yaml.js'), 'utf8'), fs.readFileSync(core, 'utf8'));
});
