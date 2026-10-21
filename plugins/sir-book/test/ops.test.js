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
  fs.writeFileSync(path.join(dir, 'books/lantern-keeper/spec.draft.md'), '---\ntitle: X\n---\n# X\n');
  assert.match(run(dir, 'accept-spec').json.error, /missing: target_words, pov, tense/);
  fs.writeFileSync(path.join(dir, 'books/lantern-keeper/spec.draft.md'), FILES['spec.md'].replace('The Lantern Keeper', 'The Lantern Keeper II'));
  const r = run(dir, 'accept-spec').json;
  assert.equal(r.title, 'The Lantern Keeper II');
  assert.ok(r.backup && fs.existsSync(path.join(dir, r.backup)));
  assert.ok(!fs.existsSync(path.join(dir, 'books/lantern-keeper/spec.draft.md')));
});

test('outline-check: the fixture is consistent; unplanted, unpaid and mis-ordered threads are errors', () => {
  const dir = makeBook();
  const ok = run(dir, 'outline-check');
  assert.equal(ok.code, 0, JSON.stringify(ok.json.errors));
  const bad = makeBook({ 'bible/threads.yaml': FILES['bible/threads.yaml'] + '  - { id: t-ghost, title: Ghost, planted: 1 }\n' });
  const r = run(bad, 'outline-check');
  assert.equal(r.code, 1);
  assert.ok(r.json.errors.some((e) => /"t-ghost" is never planted/.test(e)));
  assert.ok(r.json.errors.some((e) => /"t-ghost" is never paid off/.test(e)));
  const late = makeBook({ 'bible/threads.yaml': FILES['bible/threads.yaml'].replace('due: 2, paid: 2', 'due: 1, paid: null') });
  assert.ok(run(late, 'outline-check').json.errors.some((e) => /due by 1 but the outline pays it in 2/.test(e)));
  const noBeats = makeBook({ 'outline.yaml': FILES['outline.yaml'].replace(/, beats: \[[^\]]*\]/, '') });
  assert.ok(run(noBeats, 'outline-check').json.errors.some((e) => /chapter 1: no beats/.test(e)));
});

test('contracts + set-tasks: chapters without a task become contracts chained in order, then record their ids', () => {
  const dir = makeBook({ 'outline.yaml': FILES['outline.yaml'].replace(/task: LK-00\d, /g, '') });
  const c = run(dir, 'contracts').json.contracts;
  assert.deepEqual(c.map((x) => x.key), ['ch-1', 'ch-2', 'ch-3']);
  assert.deepEqual(c[1].depends_on, ['ch-1']);
  assert.match(c[0].constraints, /Write only `books\/lantern-keeper\/manuscript\/ch-01\.md`/);
  assert.ok(c[1].acceptance_criteria.some((a) => /thread "t-key"/.test(a.text || a)));
  assert.ok(c[2].acceptance_criteria.some((a) => a.enumerate === 'node .sir/kits/book/bin/book-check.js chapter 3 --book lantern-keeper'));
  assert.equal(run(dir, 'set-tasks', '--json', JSON.stringify({ 'ch-1': 'CH-001', 'ch-2': 'CH-002', 'ch-3': 'CH-003' })).json.updated, 3);
  assert.deepEqual(run(dir, 'contracts').json.contracts, [], 'idempotent: nothing left to create');
  assert.match(fs.readFileSync(path.join(dir, 'books/lantern-keeper/outline.yaml'), 'utf8'), /task: CH-002/);
});

test('chunks, loop state, compile and receipt', () => {
  const dir = makeBook();
  assert.deepEqual(run(dir, 'chunks', '--size', '2').json.chunks, [['books/lantern-keeper/manuscript/ch-01.md', 'books/lantern-keeper/manuscript/ch-02.md'], ['books/lantern-keeper/manuscript/ch-03.md']]);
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
  assert.ok(fs.readFileSync(path.join(dir, 'books/lantern-keeper/manuscript/book.md'), 'utf8').includes('# Chapter 3 — The light'));
  const r = run(dir, 'receipt').json;
  assert.equal(r.chapters.length, 3);
  assert.equal(r.mechanical.errors, 0);
  assert.deepEqual(r.open_threads, []);
  // The compiled file is checked: every chapter, in order, the same words as the chapters (as the receipt
  // counts them: a run reported 2,475 against the receipt's 2,468), and no leftover markers.
  assert.deepEqual(c.check, { ok: true, errors: [] });
  assert.equal(c.words, r.words, 'compile and receipt count the same words');
  const marked = makeBook({ 'books/lantern-keeper/manuscript/ch-02.md': '# Chapter 2 — The key\n\nShe found the key. TODO: the box scene\nThe year was [[1974?]].\n' });
  const m = run(marked, 'compile').json;
  assert.equal(m.check.ok, false);
  assert.match(m.check.errors.join(' '), /ch-02.*TODO/);
  assert.match(m.check.errors.join(' '), /ch-02.*\[\[ \]\]/);
  // The quality score: the median of the blind judges, informational only, kept with the words it scored.
  const j = (p, extra = {}) => ({ prose: p, character: 6, plot: 7, pacing: 5, continuity: 8, spec_fidelity: 9, reasons: `judge ${p}`, ...extra });
  const q = run(dir, 'quality', 'record', '--json', JSON.stringify([j(7), j(5), j(8)])).json;
  assert.deepEqual(q.median, { prose: 7, character: 6, plot: 7, pacing: 5, continuity: 8, spec_fidelity: 9 });
  assert.equal(q.judges, 3);
  assert.match(run(dir, 'quality', 'record', '--json', JSON.stringify([{ prose: 11 }])).json.error, /1 to 10/);
  const rq = run(dir, 'receipt').json;
  assert.deepEqual(rq.quality.median, q.median);
  assert.equal(rq.quality.stale, false);
  const md = spawnSync(process.execPath, [path.join(__dirname, '..', 'kit', 'bin', 'book.js'), 'receipt', '--md'], { cwd: dir, encoding: 'utf8' }).stdout;
  assert.match(md, /Quality \(informational.*\): prose 7 · character 6 · plot 7 · pacing 5 · continuity 8 · spec fidelity 9/);
  const gone = makeBook({ 'books/lantern-keeper/manuscript/ch-02.md': null });
  assert.match(run(gone, 'compile').json.error, /chapters not drafted: 2/);
});

test('series: the series bible is shared (book entries win), timelines stay per book, and a book cannot start before the previous one ends', () => {
  const book = require('../kit/lib/book');
  const series = {
    'series/tides/bible/characters.yaml': 'characters:\n  - { id: mara, name: Mara Voss, aliases: [Mara], facts: { eyes: grey } }\n  - { id: ennis, name: Ennis Croft }\n',
    'series/tides/bible/world.yaml': 'entries:\n  - { name: Kestrel Bay }\n  - { name: Gull Point }\n',
    'series/tides/bible/timeline.yaml': 'events:\n  - { id: b1-end, book: book-one, chapter: 3, at: 1890-12-01, label: Book one ends }\n',
    'series/tides/bible/glossary.yaml': 'terms:\n  - { term: Gull Point, forbid: [Gul Point] }\nallow: []\n',
    'books/book-one/spec.md': '---\ntitle: One\ntarget_words: 360\npov: third-limited\ntense: past\nseries: tides\nseries_order: 1\n---\n',
  };
  const spec = FILES['spec.md'].replace('tense: past\n', 'tense: past\nseries: tides\nseries_order: 2\n');
  const dir = makeBook({ ...series, 'spec.md': spec });
  const b = book.load(dir, 'lantern-keeper');
  assert.equal(b.series, 'tides');
  assert.equal(b.bible.characters.find((c) => c.id === 'mara').facts.eyes, 'green', 'the book entry wins on the same id');
  assert.ok(b.bible.characters.some((c) => c.id === 'ennis') && b.bible.world.some((e) => e.name === 'Gull Point'), 'series entries are shared');
  assert.ok(b.bible.glossary.terms.some((t) => t.term === 'Gull Point'));
  assert.ok(!b.bible.timeline.some((e) => e.book === 'book-one'), "another book's events stay out of this book's timeline checks");
  assert.deepEqual(book.seriesBooks(b).map((x) => x.slug), ['book-one', 'lantern-keeper']);
  // This book's events (1890-10-..) start before book one ends (1890-12-01) → error unless free.
  const tl = 'events:\n  - { id: b1-end, book: book-one, chapter: 3, at: 1890-12-01, label: Book one ends }\n  - { id: b2-start, book: lantern-keeper, chapter: 1, at: 1890-10-01, label: Mara arrives }\n';
  const early = makeBook({ ...series, 'series/tides/bible/timeline.yaml': tl, 'spec.md': spec });
  assert.match(book.checkSeriesTimeline(book.load(early, 'lantern-keeper'))[0].message, /earlier than "b1-end".*book-one/);
  const free = makeBook({ ...series, 'series/tides/bible/timeline.yaml': tl, 'spec.md': spec.replace('series_order: 2\n', 'series_order: 2\nseries_timeline: free\n') });
  assert.deepEqual(book.checkSeriesTimeline(book.load(free, 'lantern-keeper')), []);
  assert.match(book.checkSeriesTimeline(book.load(makeBook({ ...series, 'spec.md': spec.replace('series_order: 2\n', '') }), 'lantern-keeper'))[0].message, /no series_order/);
});

test('series ledger: the end-of-book continuity ledger is saved and the next book starts from it', () => {
  const series = { 'books/book-one/spec.md': '---\ntitle: One\ntarget_words: 360\npov: third-limited\ntense: past\nseries: tides\nseries_order: 1\n---\n', 'books/book-one/outline.yaml': 'chapters: []\n' };
  const dir = makeBook({ ...series, 'spec.md': FILES['spec.md'].replace('tense: past\n', 'tense: past\nseries: tides\nseries_order: 2\n') });
  assert.match(run(dir, 'series', 'ledger', 'start', '--book', 'lantern-keeper').json.error, /book-one comes before lantern-keeper.*no saved ledger/);
  assert.deepEqual(run(dir, 'series', 'ledger', 'start', '--book', 'book-one').json, { book: 'book-one', from_book: null, ledger: {} });
  // A continuity run over book one, as the core stores it.
  const r = path.join(dir, '.sir/runs/review/continuity/20261017-120000');
  fs.mkdirSync(r, { recursive: true });
  fs.writeFileSync(path.join(r, 'run.json'), JSON.stringify({ scope: { files: ['books/book-one/manuscript/ch-01.md'] } }));
  fs.writeFileSync(path.join(r, 'continuity.handoff.json'), JSON.stringify({ chunks_done: ['books/book-one/manuscript/ch-01.md'], handoff: { characters: { mara: { injuries: [{ what: 'scar on right palm', at: 'books/book-one/manuscript/ch-01.md:5' }] } } } }));
  assert.equal(run(dir, 'series', 'ledger', 'save', '--book', 'book-one').json.saved, 'series/tides/ledger/book-one.json');
  const start = run(dir, 'series', 'ledger', 'start', '--book', 'lantern-keeper').json;
  assert.equal(start.from_book, 'book-one');
  assert.equal(start.ledger.characters.mara.injuries[0].what, 'scar on right palm');
  assert.match(run(dir, 'series', 'ledger', 'save', '--book', 'lantern-keeper').json.error, /no continuity pass with a ledger for lantern-keeper/);
});

test('book new: a standalone book gets its own bible; a series book shares the series bible and keeps its threads and style', () => {
  const dir = makeBook();
  const s = run(dir, 'new', '--title', 'The Second Tide', '--series', 'tides').json;
  assert.equal(s.book, 'the-second-tide');
  for (const f of ['books/the-second-tide/spec.draft.md', 'books/the-second-tide/bible/threads.yaml', 'books/the-second-tide/bible/style.md', 'series/tides/series.md', 'series/tides/bible/characters.yaml', 'series/tides/bible/timeline.yaml']) assert.ok(fs.existsSync(path.join(dir, f)), f);
  assert.ok(!fs.existsSync(path.join(dir, 'books/the-second-tide/bible/characters.yaml')), 'characters come from the series bible');
  assert.match(fs.readFileSync(path.join(dir, 'books/the-second-tide/spec.draft.md'), 'utf8'), /^series: "tides"$/m);
  assert.equal(run(dir, 'books').json.active, 'the-second-tide');
  assert.match(run(dir, 'new', '--title', 'X', '--slug', 'Bad Slug').json.error, /invalid slug/);
  assert.match(run(dir, 'use', 'nope').json.error, /no book "nope"/);
});

test('series exits name their book: someone who left in an earlier book is gone from chapter 1 of the next', () => {
  const book = require('../kit/lib/book');
  const common = {
    'books/book-one/spec.md': '---\ntitle: One\ntarget_words: 360\npov: third-limited\ntense: past\nseries: tides\nseries_order: 1\n---\n',
    'books/book-three/spec.md': '---\ntitle: Three\ntarget_words: 360\npov: third-limited\ntense: past\nseries: tides\nseries_order: 3\n---\n',
    'spec.md': FILES['spec.md'].replace('tense: past\n', 'tense: past\nseries: tides\nseries_order: 2\n'),
    'bible/characters.yaml': 'characters:\n  - { id: mara, name: Mara Voss, aliases: [Mara], facts: { eyes: green } }\n',
  };
  const exitIn = (exit) => book.checkExits(book.load(makeBook({ ...common, 'series/tides/bible/characters.yaml': `characters:\n  - { id: petra, name: Petra, exit: ${exit} }\n` }), 'lantern-keeper'), null);
  const early = exitIn('{ book: book-one, chapter: 2, how: dies }');
  assert.ok(early.some((f) => f.chapter === 1 && /left the story in book-one/.test(f.message)), JSON.stringify(early));
  assert.deepEqual(exitIn('{ book: book-three, chapter: 1, how: leaves }'), [], 'an exit in a later book does not apply');
  assert.ok(exitIn('{ book: lantern-keeper, chapter: 2, how: dies }').every((f) => f.chapter > 2), 'an exit in this book counts from its chapter');
});

test('final status: a resumed final gate continues from what its round recorded instead of re-reading the book', () => {
  // book-e2e-long: each hourly resume started the final gate over — a round whose reviews had nothing
  // blocking and whose revisions were all done was read again in full (30-40 minutes each).
  const dir = makeBook();
  const st = () => run(dir, 'final', 'status').json;
  const rec = (o) => run(dir, 'final', 'record', '--json', JSON.stringify(o)).json;
  assert.deepEqual(st(), { round: 1, next: 'review', missing: ['manuscript', 'continuity'], open_tasks: [] });
  rec({ round: 1 });
  rec({ review: 'manuscript', run: 'm1', blocking: 0 });
  assert.deepEqual(st(), { round: 1, next: 'review', missing: ['continuity'], open_tasks: [] });
  rec({ review: 'continuity', run: 'c1', blocking: 2 });
  assert.equal(st().next, 'create-tasks', 'both reviews in, revision tasks not recorded yet');
  fs.mkdirSync(path.join(dir, 'work', 'tasks'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'work', 'tasks', 'CH-020.md'), '# CH-020 — Revise\n\n## Acceptance Criteria\n- [ ] x\n');
  fs.writeFileSync(path.join(dir, 'work', 'tasks', 'CH-021.md'), '# CH-021 — Revise\n\n## Acceptance Criteria\n- [x] x\n\nAll criteria verified 2026-10-20.\n');
  rec({ tasks: ['CH-020', 'CH-021'] });
  assert.deepEqual(st(), { round: 1, next: 'revise', missing: [], open_tasks: ['CH-020'] });
  fs.writeFileSync(path.join(dir, 'work', 'tasks', 'CH-020.md'), '# CH-020 — Revise\n\n## Acceptance Criteria\n- [x] x\n\nAll criteria verified 2026-10-20.\n');
  assert.equal(st().next, 'next-round', 'a blocking round re-reads after its revisions');
  rec({ round: 2 });
  assert.deepEqual(st(), { round: 2, next: 'review', missing: ['manuscript', 'continuity'], open_tasks: [] }, 'a new round starts clean');
  rec({ review: 'manuscript', run: 'm2', blocking: 0 });
  rec({ review: 'continuity', run: 'c2', blocking: 0 });
  rec({ tasks: [] });
  assert.equal(st().next, 'pass', 'nothing blocked and nothing left to revise: no re-read');
  assert.equal(run(dir, 'loop', 'get').json.final.round, 2, 'kept in the loop state');
  assert.equal(run(dir, 'final', 'record', '--json', '{"review": "panel", "run": "x", "blocking": 0}').code, 1);
});
