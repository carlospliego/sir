#!/usr/bin/env node
'use strict';
// Book operations the sir-book skills call (deterministic; JSON on stdout, {"error"} + exit 1 on failure).
// The repo is the author's; books live in books/<slug>/. Commands act on --book <slug>, else the
// active book (book.js use), else the only book.
//   book.js new --title T [--slug S] [--series S]   create books/<slug>/ from the templates; make it active
//   book.js use <slug> | books                       set the active book | list the books
//   book.js author-show | author-check [--live] | accept-author   the author context (author/), drafted under .sir/runs/book/author-draft/
//   book.js panel roster                the reader panel for the book, as review specialists (the panel profile's roster_command)
//   book.js panel plan                  after a panel review: which notes to revise automatically, which go to the author
//   book.js panel report [--json '{"<note id>": "<task id>"}']   write books/<slug>/feedback/panel-<date>.md
//   book.js series ledger save|start    keep the end-of-book continuity ledger | the previous series book's ledger, to start from
//   book.js review-findings <profile>   validated findings of the latest review run of a profile
//   book.js accept-spec                 move the approved spec.draft.md into the book's spec.md
//                                       (refused while the latest spec review has an open feasibility finding)
//   book.js outline-check               structural check of the outline against the bible and spec
//   book.js contracts                   chapter contracts for `sir task import` (chapters without a task id)
//   book.js set-tasks --json '{...}'    record {key: task id} from `sir task import` in the outline
//   book.js chunks [--size N]           manuscript files in reading order, in chunks
//   book.js loop get | loop set --json '{...}'   /sir-book:write loop state (.sir/runs/book/loop.json)
//   book.js final record --json '{...}' | final status   the final gate's round as it goes, and what a resumed
//                                       final gate does next (review | create-tasks | revise | next-round | pass)
//   book.js acts-pending                acts fully drafted whose act gate has not passed yet
//   book.js compile                     manuscript/book.md (+ epub/docx when pandoc is available)
//   book.js receipt [--md]              book receipt: words, chapters, gates, open threads, quality
//   book.js quality record --json '[{prose, character, plot, pacing, continuity, spec_fidelity, reasons}, …]'
//                                       the blind judges' scores of the compiled book (median kept; informational)
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const yaml = require('../lib/yaml');
const book = require('../lib/book');
const author = require('../lib/author');

const args = process.argv.slice(2);
const flag = (n) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : null; };
const root = path.resolve(flag('root') || process.cwd());
const out = (v) => process.stdout.write(JSON.stringify(v, null, 2) + '\n');
const rel = (...p) => path.join(root, ...p);
const json = () => { const v = flag('json'); if (v == null) throw new Error('--json is required'); return JSON.parse(v === '-' ? fs.readFileSync(0, 'utf8') : v); };

const KIT = path.join(__dirname, '..');
const slugOf = () => book.resolveSlug(root, { book: flag('book') });
const loadBook = () => book.load(root, slugOf());

function copyTemplate(from, to, fill = {}) {
  const dst = rel(to);
  if (fs.existsSync(dst)) return false;
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  let t = fs.readFileSync(path.join(KIT, 'templates', from), 'utf8');
  for (const [k, v] of Object.entries(fill)) t = t.replace(new RegExp(`^${k}: null$`, 'm'), `${k}: ${JSON.stringify(v)}`);
  fs.writeFileSync(dst, t);
  return true;
}

function newBook() {
  const title = flag('title');
  if (!title) throw new Error('--title is required');
  const slug = flag('slug') || book.slugify(title);
  if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(slug)) throw new Error(`invalid slug "${slug}" (lower-case letters, digits and dashes)`);
  if (fs.existsSync(rel('books', slug))) throw new Error(`books/${slug} already exists`);
  const series = flag('series');
  if (series && !/^[a-z0-9][a-z0-9-]{0,63}$/.test(series)) throw new Error(`invalid series slug "${series}"`);
  const dir = `books/${slug}`;
  const created = [];
  const put = (from, to, fill) => { if (copyTemplate(from, to, fill)) created.push(to); };
  put('book/spec.md', `${dir}/spec.draft.md`, { title, ...(series ? { series } : {}) });
  put('book/outline.yaml', `${dir}/outline.yaml`);
  for (const f of ['characters.yaml', 'world.yaml', 'timeline.yaml', 'threads.yaml', 'glossary.yaml', 'style.md']) {
    // A series book keeps only its own threads and style; characters, world, timeline and glossary are shared.
    if (!series || ['threads.yaml', 'style.md'].includes(f)) put(`book/bible/${f}`, `${dir}/bible/${f}`);
  }
  for (const d of ['summaries', 'manuscript', 'feedback']) { fs.mkdirSync(rel(dir, d), { recursive: true }); fs.writeFileSync(rel(dir, d, '.gitkeep'), ''); created.push(`${dir}/${d}/.gitkeep`); }
  if (series) {
    put('series/series.md', `series/${series}/series.md`);
    for (const f of ['characters.yaml', 'world.yaml', 'timeline.yaml', 'glossary.yaml']) put(`book/bible/${f}`, `series/${series}/bible/${f}`);
  }
  book.setActive(root, slug);
  return { book: slug, dir, series: series || null, active: true, created };
}

function books() {
  const active = book.getActive(root);
  return { active, books: book.listBooks(root).map((slug) => { const b = book.load(root, slug); const p = book.progress(b); return { book: slug, title: p.title, series: b.series, accepted: fs.existsSync(rel(b.dir, 'spec.md')), chapters: p.chapters, drafted: p.drafted, words: p.words, target_words: p.target_words, active: slug === active }; }) };
}

// Content Claude can't write (SPEC-v3 §5.9) is found by the spec review's feasibility specialist.
const FEASIBILITY = ['infeasible-content'];

function reviewFindings(profile) {
  if (!/^[a-z][a-z0-9-]*$/.test(String(profile))) throw new Error('usage: book.js review-findings <profile>');
  const p = rel('.sir', 'runs', 'review', profile, 'LATEST-upheld.jsonl');
  const rows = fs.existsSync(p) ? fs.readFileSync(p, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
  return { profile, findings: rows.map((x) => ({ id: x.id, severity: x.severity, category: x.category, title: x.title, file: x.file, line_range: x.line_range, evidence: x.evidence, fix: x.fix, specialist: x.specialist })) };
}

// Reader panel (SPEC-v3 §5.8), after the final gate: validated notes that are critical/high, or
// raised by two or more reviewers about the same passage, are revised automatically; the rest go
// to the author in the report.
const SEV_RANK = { critical: 0, high: 1, medium: 2, low: 3, info: 4 };
function panelNotes(b) {
  const p = rel('.sir', 'runs', 'review', 'panel', 'LATEST-upheld.jsonl');
  const rows = fs.existsSync(p) ? fs.readFileSync(p, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
  return rows.filter((x) => String(x.file || '').startsWith(`${b.dir}/`)).map((x) => {
    const by = [...new Set([x.specialist, ...(x.also_reported_by || [])])];
    return { id: x.id, severity: x.severity, category: x.category, title: x.title, file: x.file, line_range: x.line_range, evidence: x.evidence, impact: x.impact, fix: x.fix, reviewers: by, auto: ['critical', 'high'].includes(x.severity) || by.length >= 2 };
  }).sort((a, c) => (SEV_RANK[a.severity] - SEV_RANK[c.severity]) || (c.reviewers.length - a.reviewers.length));
}

function panelPlan() {
  const b = loadBook();
  const panel = author.load(root).panel || {};
  const rounds = panel.rounds == null ? 1 : panel.rounds;
  const loop = loopGet() || {};
  const done = loop.book === b.slug || !loop.book ? (loop.panel_rounds || 0) : 0;
  const notes = panelNotes(b);
  return { book: b.slug, rounds, rounds_done: done, run_panel: done < rounds, auto_revise: notes.filter((n) => n.auto), report_only: notes.filter((n) => !n.auto) };
}

function panelReport(revised) {
  const b = loadBook();
  const notes = panelNotes(b);
  const date = new Date().toISOString().slice(0, 10);
  const L = [`# Reader panel — ${b.spec.title || b.slug}`, '', `${date} · ${notes.length} validated note(s) · ${Object.keys(revised).length} revised automatically (critical/high, or raised by two or more reviewers) · the rest are yours to accept or ignore.`, ''];
  const quote = (s) => String(s || '').split('\n').map((l) => `> ${l}`).join('\n');
  const where = (n) => `\`${n.file}${n.line_range ? `:${n.line_range[0]}` : ''}\``;
  const done = notes.filter((n) => revised[n.id]);
  if (done.length) {
    L.push('## Revised', '');
    for (const n of done) L.push(`- **${n.title}** — ${n.severity}, ${n.reviewers.join(' + ')} · ${where(n)} · revision ${revised[n.id]}`, '', quote(n.evidence), '');
  }
  const rest = notes.filter((n) => !revised[n.id]);
  const by = new Map();
  for (const n of rest) for (const r of [n.reviewers[0]]) { if (!by.has(r)) by.set(r, []); by.get(r).push(n); }
  if (rest.length) L.push('## Notes for you', '');
  for (const [r, list] of by) {
    L.push(`### ${r}`, '');
    for (const n of list) L.push(`- [ ] **[${n.severity}] ${n.title}** · ${where(n)}${n.reviewers.length > 1 ? ` (also ${n.reviewers.slice(1).join(', ')})` : ''}`, '', quote(n.evidence), '', `  *Reader:* ${n.impact || '—'}`, '', `  *Fix:* ${n.fix || '—'}`, '');
  }
  if (!notes.length) L.push('No validated notes.');
  const file = `${b.dir}/feedback/panel-${date}.md`;
  fs.mkdirSync(rel(b.dir, 'feedback'), { recursive: true });
  fs.writeFileSync(rel(file), L.join('\n').replace(/\n{3,}/g, '\n\n') + '\n');
  return { book: b.slug, report: file, notes: notes.length, revised: done.length, remaining: rest.length };
}

// Series continuity: when a series book passes its final gate, its end-of-book continuity ledger
// is kept in series/<series>/ledger/<book>.json; the next book's continuity pass starts from it.
function latestHandoff(b) {
  const d = rel('.sir', 'runs', 'review', 'continuity');
  if (!fs.existsSync(d)) return null;
  const runs = fs.readdirSync(d).filter((x) => /^\d{8}-\d{6}(-\d+)?$/.test(x)).sort().reverse();
  for (const r of runs) {
    let meta;
    try { meta = JSON.parse(fs.readFileSync(path.join(d, r, 'run.json'), 'utf8')); } catch { continue; }
    if (!(meta.scope.files || []).some((x) => x.startsWith(`${b.dir}/`))) continue;
    const hf = path.join(d, r, 'continuity.handoff.json');
    if (fs.existsSync(hf)) return { run: r, handoff: JSON.parse(fs.readFileSync(hf, 'utf8')).handoff || {} };
  }
  return null;
}

function seriesLedger(sub2) {
  const b = loadBook();
  if (!b.series) throw new Error(`${b.slug} is not in a series (no series: in its spec)`);
  const dir = `series/${b.series}/ledger`;
  if (sub2 === 'save') {
    const h = latestHandoff(b);
    if (!h) throw new Error(`no continuity pass with a ledger for ${b.slug} yet — run the final gate first`);
    fs.mkdirSync(rel(dir), { recursive: true });
    const file = `${dir}/${b.slug}.json`;
    fs.writeFileSync(rel(file), JSON.stringify({ book: b.slug, series_order: b.spec.series_order || null, saved_at: new Date().toISOString(), from_run: h.run, ledger: h.handoff }, null, 2) + '\n');
    return { saved: file };
  }
  if (sub2 === 'start') {
    const order = b.spec.series_order;
    const prev = book.seriesBooks(b).filter((x) => x.slug !== b.slug && x.order != null && Number.isInteger(order) && x.order < order).pop();
    if (!prev) return { book: b.slug, from_book: null, ledger: {} };
    const p = rel(dir, `${prev.slug}.json`);
    if (!fs.existsSync(p)) throw new Error(`${prev.slug} comes before ${b.slug} in the series but has no saved ledger (${dir}/${prev.slug}.json) — its final gate saves it`);
    return { book: b.slug, from_book: prev.slug, ledger: JSON.parse(fs.readFileSync(p, 'utf8')).ledger };
  }
  throw new Error('usage: book.js series ledger save|start');
}

function acceptSpec() {
  const b = loadBook();
  const open = reviewFindings('spec').findings.filter((x) => FEASIBILITY.includes(x.category) && String(x.file || '').startsWith(`${b.dir}/`));
  if (open.length) throw new Error(`the latest spec review has ${open.length} open feasibility finding(s) — ${open.map((x) => x.title).join('; ')}. Revise the draft with a writable alternative and re-run the spec review.`);
  const draft = rel(b.dir, 'spec.draft.md');
  if (!fs.existsSync(draft)) throw new Error(`${b.dir}/spec.draft.md does not exist — /sir-book:init-book or /sir-book:spec writes it`);
  const { data } = book.frontmatter(fs.readFileSync(draft, 'utf8'));
  const missing = ['title', 'target_words', 'pov', 'tense'].filter((k) => data[k] == null || data[k] === '');
  if (missing.length) throw new Error(`spec frontmatter is missing: ${missing.join(', ')}`);
  if (!Number.isInteger(data.target_words) || data.target_words < 100) throw new Error("target_words must be an integer ≥ 100");
  let backup = null;
  if (fs.existsSync(rel(b.dir, 'spec.md'))) {
    fs.mkdirSync(rel('.sir', 'runs', 'book'), { recursive: true });
    backup = path.join('.sir', 'runs', 'book', `spec-${b.slug}-${new Date().toISOString().replace(/[:.]/g, '-')}.md`);
    fs.copyFileSync(rel(b.dir, 'spec.md'), rel(backup));
  }
  fs.renameSync(draft, rel(b.dir, 'spec.md'));
  return { book: b.slug, accepted: `${b.dir}/spec.md`, backup, title: data.title, target_words: data.target_words };
}

function outlineCheck() {
  const b = loadBook();
  const errors = [];
  const warnings = [];
  const chs = b.chapters;
  if (!chs.length) errors.push(`${b.dir}/outline.yaml has no chapters`);
  chs.forEach((c, i) => {
    if (c.n !== i + 1) errors.push(`chapters must be numbered 1..N in order (found ${c.n} at position ${i + 1})`);
    if (!c.title) errors.push(`chapter ${c.n}: no title`);
    if (!Array.isArray(c.words) || c.words.length !== 2 || !(c.words[0] > 0 && c.words[1] >= c.words[0])) errors.push(`chapter ${c.n}: words must be [min, max]`);
    if (!Array.isArray(c.beats) || !c.beats.length) errors.push(`chapter ${c.n}: no beats`);
    const ids = new Set(b.bible.characters.map((x) => x.id));
    if (c.pov && ids.size && !ids.has(c.pov)) errors.push(`chapter ${c.n}: pov "${c.pov}" is not a character id in the bible`);
  });
  const threads = new Map(b.bible.threads.map((t) => [t.id, t]));
  const plantedIn = new Map();
  const paidIn = new Map();
  for (const c of chs) {
    for (const t of c.plants || []) { if (!threads.has(t)) errors.push(`chapter ${c.n} plants "${t}", which is not in threads.yaml`); plantedIn.set(t, c.n); }
    for (const t of c.pays || []) { if (!threads.has(t)) errors.push(`chapter ${c.n} pays "${t}", which is not in threads.yaml`); paidIn.set(t, c.n); }
  }
  for (const [id, t] of threads) {
    if (!plantedIn.has(id)) errors.push(`thread "${id}" is never planted in the outline`);
    if (!paidIn.has(id)) errors.push(`thread "${id}" is never paid off in the outline`);
    if (plantedIn.has(id) && paidIn.has(id) && paidIn.get(id) <= plantedIn.get(id)) errors.push(`thread "${id}" is paid (ch ${paidIn.get(id)}) no later than it is planted (ch ${plantedIn.get(id)})`);
    if (t.planted != null && plantedIn.has(id) && t.planted !== plantedIn.get(id)) errors.push(`thread "${id}": threads.yaml says planted ${t.planted}, outline says ${plantedIn.get(id)}`);
    if (t.due != null && paidIn.has(id) && paidIn.get(id) > t.due) errors.push(`thread "${id}" is due by ${t.due} but the outline pays it in ${paidIn.get(id)}`);
  }
  const acts = b.outline.acts || [];
  const inActs = acts.flatMap((a) => a.chapters || []);
  for (const c of chs) if (acts.length && inActs.filter((n) => n === c.n).length !== 1) errors.push(`chapter ${c.n} must belong to exactly one act`);
  const target = b.spec.target_words || b.outline.target_words;
  if (target && chs.every((c) => Array.isArray(c.words))) {
    const lo = chs.reduce((s, c) => s + c.words[0], 0);
    const hi = chs.reduce((s, c) => s + c.words[1], 0);
    if (target < lo * 0.85 || target > hi * 1.15) errors.push(`chapter word ranges sum to ${lo}–${hi}; the spec's target is ${target}`);
  } else if (!target) warnings.push('no target_words in the spec');
  return { book: b.slug, ok: errors.length === 0, chapters: chs.length, acts: acts.length, threads: threads.size, errors, warnings };
}

function contracts() {
  const b = loadBook();
  const prefix = (() => { try { return yaml.parse(fs.readFileSync(rel('.sir', 'config.yaml'), 'utf8')).project.prefix; } catch { return null; } })();
  const list = [];
  for (const c of b.chapters) {
    if (c.task) continue;
    const prev = b.chapters.find((x) => x.n === c.n - 1);
    const file = book.chapterFile(c);
    list.push({
      key: `ch-${c.n}`,
      title: `Chapter ${c.n}: ${c.title}`,
      goal: `Draft chapter ${c.n}, "${c.title}", so that every beat below happens on the page, in the book's voice, continuing seamlessly from chapter ${c.n - 1 || 'none (this opens the book)'}.`,
      inputs: [`Outline: \`${b.dir}/outline.yaml\` chapter ${c.n}`, `Bible: \`${b.dir}/bible/\`${b.series ? ` and the series bible \`series/${b.series}/bible/\`` : ''} · Style: \`author/style.md\` + \`${b.dir}/bible/style.md\` · Spec: \`${b.dir}/spec.md\` · Author: \`author/author.md\``, prev ? `Previous chapter: \`${book.chapterFile(prev)}\` and its summary \`${book.summaryFile(b, prev)}\`` : null].filter(Boolean).join('\n'),
      constraints: [`Write only \`${file}\`.`, `${c.words[0]}–${c.words[1]} words · POV: ${c.pov || b.spec.pov} · tense: ${b.spec.tense || 'per spec'}.`, `Threads planted: ${(c.plants || []).join(', ') || 'none'} · threads paid: ${(c.pays || []).join(', ') || 'none'}.`].join('\n'),
      plan: c.beats.map((x, i) => `${i + 1}. ${x}`).join('\n'),
      acceptance_criteria: [
        ...c.beats.map((x) => `On the page: ${x}`),
        ...(c.pays || []).map((t) => `On the page: thread "${t}" (${(b.bible.threads.find((x) => x.id === t) || {}).title || t}) is resolved`),
        // A deterministic gate generated from the author-approved outline (not written by the producer).
        { text: `Chapter ${c.n} passes the mechanical book checks (word range, names, banned phrases, bible facts, threads, timeline)`, enumerate: `node .sir/kits/book/bin/book-check.js chapter ${c.n} --book ${b.slug}` },
      ],
      depends_on: prev ? [prev.task || `ch-${prev.n}`] : [],
    });
  }
  return { book: b.slug, prefix, contracts: list };
}

function setTasks(map) {
  const p = rel(loadBook().dir, 'outline.yaml');
  const doc = yaml.parse(fs.readFileSync(p, 'utf8'));
  let n = 0;
  for (const c of doc.chapters || []) {
    const id = map[`ch-${c.n}`];
    if (id && !c.task) { c.task = id; n++; }
  }
  fs.writeFileSync(p, '# Book outline (written by /sir-book:outline; task ids recorded by book.js set-tasks).\n' + yaml.stringify(doc));
  return { updated: n };
}

function chunks(size) {
  const b = loadBook();
  const files = b.chapters.map((c) => book.chapterFile(c)).filter((f) => fs.existsSync(rel(f)));
  const out_ = [];
  for (let i = 0; i < files.length; i += size) out_.push(files.slice(i, i + size));
  return { book: b.slug, size, files: files.length, chunks: out_ };
}

const LOOP = () => rel('.sir', 'runs', 'book', 'loop.json');
function loopGet() { try { return JSON.parse(fs.readFileSync(LOOP(), 'utf8')); } catch { return null; } }
// One loop at a time, tagged with its book; starting another book's loop archives the previous one.
function loopSet(patch) {
  let prev = loopGet();
  if (prev && patch.book && prev.book && patch.book !== prev.book) {
    fs.renameSync(LOOP(), rel('.sir', 'runs', 'book', `loop-${prev.book}-${Date.now()}.json`));
    prev = null;
  }
  prev = prev || { started: new Date().toISOString(), history: [] };
  const next = { ...prev, ...patch, gates: { ...(prev.gates || {}), ...(patch.gates || {}) }, updated: new Date().toISOString() };
  if (patch.step && patch.step !== prev.step) next.history = [...(prev.history || []), { step: patch.step, chapter: patch.chapter != null ? patch.chapter : prev.chapter, at: next.updated }].slice(-100);
  fs.mkdirSync(path.dirname(LOOP()), { recursive: true });
  fs.writeFileSync(LOOP(), JSON.stringify(next, null, 2) + '\n');
  return next;
}

// The final gate's round (loop.json `final`), so a resumed gate continues instead of re-reading the book:
// {round: n} starts a round; {review: manuscript|continuity, run, blocking} records a finished review;
// {tasks: [...]} the round's revision tasks, once all are created.
const FINAL_REVIEWS = ['manuscript', 'continuity'];
function finalRecord(o) {
  const cur = (loopGet() || {}).final || { round: 1, reviews: {}, tasks: null };
  let next = cur;
  if (o.round != null) next = o.round === cur.round ? cur : { round: o.round, reviews: {}, tasks: null };
  if (o.review != null) {
    if (!FINAL_REVIEWS.includes(o.review)) throw new Error(`review must be one of ${FINAL_REVIEWS.join(', ')}`);
    next = { ...next, reviews: { ...next.reviews, [o.review]: { run: o.run || null, blocking: o.blocking || 0 } } };
  }
  if (o.tasks != null) next = { ...next, tasks: o.tasks };
  return loopSet({ final: next }).final;
}
function taskVerified(id) {
  return ['tasks', 'done'].some((d) => { const f = rel('work', d, `${id}.md`); return fs.existsSync(f) && /^All criteria verified \d{4}-\d{2}-\d{2}/m.test(fs.readFileSync(f, 'utf8')); });
}
function finalStatus() {
  const fin = (loopGet() || {}).final || { round: 1, reviews: {}, tasks: null };
  const missing = FINAL_REVIEWS.filter((r) => !fin.reviews[r]);
  const open = (fin.tasks || []).filter((t) => !taskVerified(t));
  const blocking = FINAL_REVIEWS.some((r) => fin.reviews[r] && fin.reviews[r].blocking > 0);
  const next = missing.length ? 'review' : fin.tasks == null ? 'create-tasks' : open.length ? 'revise' : blocking ? 'next-round' : 'pass';
  return { round: fin.round, next, missing, open_tasks: open };
}

// Acts whose chapters are all drafted but whose act gate is not recorded as passed in the loop.
function actsPending() {
  const b = loadBook();
  const loop = loopGet() || {};
  const gates = !loop.book || loop.book === b.slug ? loop.gates || {} : {};
  const pending = (b.outline.acts || []).filter((a) => (a.chapters || []).every((n) => { const c = book.findChapter(b, n); return c && book.chapterText(b, c) != null; }) && gates[`act-${a.n}`] !== 'passed');
  return { book: b.slug, pending: pending.map((a) => ({ act: a.n, title: a.title || null, chapters: a.chapters, files: a.chapters.map((n) => book.chapterFile(book.findChapter(b, n))) })) };
}

// Left in the text by a draft or a tool, never meant for a reader.
const MARKERS = [[/\bTODO\b/, 'TODO'], [/\bFIXME\b/, 'FIXME'], [/\bTK\b/, 'TK'], [/<!--/, '<!--'], [/\{\{|\}\}/, '{{ }}'], [/\[\[|\]\]/, '[[ ]]'], [/^\`\`\`/m, 'a code fence'], [/SIR_BOOK_EOF/, 'a heredoc marker']];

// The compiled file holds every chapter in order, with the chapters' own words, and nothing left for an editor.
function checkCompiled(b, md) {
  const errors = [];
  const body = md.replace(/^---\n[\s\S]*?\n---\n/, '');
  let at = 0;
  let words = 0;
  for (const c of b.chapters) {
    const t = book.chapterText(b, c).trim();
    const i = body.indexOf(t, at);
    if (i < 0) errors.push(`chapter ${c.n} is missing from book.md or out of order`); else at = i + t.length;
    words += book.words(t).length;
    const name = path.basename(book.chapterFile(c));
    for (const [re, what] of MARKERS) if (re.test(t)) errors.push(`${name}: ${what} left in the text`);
  }
  if (book.words(body).length !== words) errors.push(`book.md has ${book.words(body).length} words, the chapters ${words}`);
  return { ok: !errors.length, errors, words };
}

function compile() {
  const b = loadBook();
  const missing = b.chapters.filter((c) => book.chapterText(b, c) == null).map((c) => c.n);
  if (missing.length) throw new Error(`chapters not drafted: ${missing.join(', ')}`);
  const title = b.spec.title || b.outline.title || 'Untitled';
  const parts = [`---\ntitle: "${String(title).replace(/"/g, '\\"')}"\n${b.spec.author || b.author.pen_name || b.author.name ? `author: "${b.spec.author || b.author.pen_name || b.author.name}"\n` : ''}---\n`];
  for (const c of b.chapters) parts.push(book.chapterText(b, c).trim() + '\n');
  const md = parts.join('\n');
  const outFile = `${b.dir}/manuscript/book.md`;
  fs.writeFileSync(rel(outFile), md);
  const formats = { md: outFile };
  const skipped = {};
  const pandoc = spawnSync('pandoc', ['--version'], { encoding: 'utf8' });
  if (pandoc.status === 0) {
    for (const ext of ['epub', 'docx']) {
      const target = `${b.dir}/manuscript/book.${ext}`;
      const r = spawnSync('pandoc', [outFile, '-o', target, '--toc'], { cwd: root, encoding: 'utf8' });
      if (r.status === 0) formats[ext] = target; else skipped[ext] = (r.stderr || '').trim().split('\n')[0];
    }
  } else { skipped.epub = skipped.docx = 'pandoc is not installed'; }
  const check = checkCompiled(b, md);
  return { book: b.slug, title, chapters: b.chapters.length, words: check.words, formats, skipped, check: { ok: check.ok, errors: check.errors } };
}

const QUALITY = ['prose', 'character', 'plot', 'pacing', 'continuity', 'spec_fidelity'];
const qualityFile = (b) => rel(b.dir, 'feedback', 'quality.json');
const median = (xs) => { const s = [...xs].sort((a, c) => a - c); return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2; };

// Quality: the median of the quality judges' blind scores of the compiled book, with the words it scored
// (so a later edit marks it stale). Informational: it never gates or revises anything.
function qualityRecord(judgments) {
  const b = loadBook();
  if (!Array.isArray(judgments) || !judgments.length) throw new Error('--json takes the judges\' returns, an array');
  for (const j of judgments) for (const d of QUALITY) if (!Number.isInteger(j[d]) || j[d] < 1 || j[d] > 10) throw new Error(`${d} must be a whole number from 1 to 10 (got ${JSON.stringify(j[d])})`);
  const m = Object.fromEntries(QUALITY.map((d) => [d, median(judgments.map((j) => j[d]))]));
  const words = receipt().words;
  const rec = { book: b.slug, at: new Date().toISOString(), words, judges: judgments.length, median: m, reasons: judgments.map((j) => String(j.reasons || '')) };
  fs.mkdirSync(path.dirname(qualityFile(b)), { recursive: true });
  fs.writeFileSync(qualityFile(b), JSON.stringify(rec, null, 2) + '\n');
  return rec;
}

function receiptMd(r) {
  const L = [`### Book receipt — ${r.title || 'untitled'}`, '', `Words: **${r.words}**${r.target_words ? ` / target ${r.target_words}` : ''} · chapters: ${r.chapters.length} · all verified: ${r.all_verified ? 'yes' : 'no'} · mechanical pass: ${r.mechanical.errors} errors, ${r.mechanical.warnings} warnings · open threads: ${r.open_threads.join(', ') || 'none'}`, '', '| # | Chapter | Words | Verified | Summary |', '|---|---|---|---|---|'];
  for (const c of r.chapters) L.push(`| ${c.n} | ${c.title}${c.task ? ` (${c.task})` : ''} | ${c.words} | ${c.verified || '✗'} | ${c.summary ? '✓' : '✗'} |`);
  const g = Object.entries(r.gates || {});
  if (g.length) L.push('', `Gates: ${g.map(([k, v]) => `${k} ${v}`).join(' · ')}`);
  if (r.quality) L.push('', `Quality (informational, blind editor's rubric, median of ${r.quality.judges}, 1–10${r.quality.stale ? '; scored before the last edit' : ''}): ${QUALITY.map((d) => `${d.replace('_', ' ')} ${r.quality.median[d]}`).join(' · ')}`);
  return L.join('\n') + '\n';
}

function quality(b, words) {
  if (!fs.existsSync(qualityFile(b))) return null;
  const q = JSON.parse(fs.readFileSync(qualityFile(b), 'utf8'));
  return { median: q.median, judges: q.judges, at: q.at, stale: q.words !== words };
}

function receipt() {
  const b = loadBook();
  const chapters = b.chapters.map((c) => {
    const t = book.chapterText(b, c);
    let verified = null;
    if (c.task) {
      for (const d of ['tasks', 'done']) {
        const f = rel('work', d, `${c.task}.md`);
        if (fs.existsSync(f)) { const m = /^All criteria verified (\d{4}-\d{2}-\d{2})/m.exec(fs.readFileSync(f, 'utf8')); verified = m ? m[1] : false; }
      }
    }
    return { n: c.n, title: c.title, task: c.task || null, words: t ? book.words(t).length : 0, verified, summary: fs.existsSync(rel(book.summaryFile(b, c))) };
  });
  const final = book.runFinal(b);
  const loop = loopGet();
  return {
    book: b.slug,
    title: b.spec.title || b.outline.title || null,
    words: chapters.reduce((s, c) => s + c.words, 0), target_words: b.spec.target_words || null,
    chapters, all_verified: chapters.every((c) => c.verified),
    mechanical: { errors: final.filter((f) => f.severity === 'error').length, warnings: final.filter((f) => f.severity === 'warn').length },
    open_threads: b.bible.threads.filter((t) => t.paid == null).map((t) => t.id),
    gates: loop && (!loop.book || loop.book === b.slug) ? (loop.gates || {}) : {},
    quality: quality(b, chapters.reduce((s, c) => s + c.words, 0)),
  };
}

try {
  const [cmd, sub] = args.filter((a, i) => !a.startsWith('--') && !['--json', '--root', '--size', '--book', '--title', '--slug', '--series'].includes(args[i - 1]));
  if (cmd === 'new') out(newBook());
  else if (cmd === 'author-show') out(author.show(root));
  else if (cmd === 'author-check') { const r = author.checkContext(root, args.includes('--live') ? 'author' : author.DRAFT); out(r); process.exitCode = r.ok ? 0 : 1; }
  else if (cmd === 'accept-author') out(author.accept(root));
  else if (cmd === 'review-findings') out(reviewFindings(sub));
  else if (cmd === 'series' && sub === 'ledger') out(seriesLedger(args.filter((a, i) => !a.startsWith('--') && !['--json', '--root', '--size', '--book', '--title', '--slug', '--series'].includes(args[i - 1]))[2]));
  else if (cmd === 'panel' && sub === 'plan') out(panelPlan());
  else if (cmd === 'panel' && sub === 'report') out(panelReport(flag('json') ? json() : {}));
  else if (cmd === 'panel' && sub === 'roster') process.stdout.write(JSON.stringify(author.roster(root, loadBook())) + '\n');
  else if (cmd === 'use') { if (!sub) throw new Error('usage: book.js use <slug>'); out({ active: book.setActive(root, sub) }); }
  else if (cmd === 'books') out(books());
  else if (cmd === 'accept-spec') out(acceptSpec());
  else if (cmd === 'outline-check') { const r = outlineCheck(); out(r); process.exitCode = r.ok ? 0 : 1; }
  else if (cmd === 'contracts') out(contracts());
  else if (cmd === 'set-tasks') out(setTasks(json()));
  else if (cmd === 'chunks') out(chunks(parseInt(flag('size') || '4', 10)));
  else if (cmd === 'loop' && sub === 'get') out(loopGet() || {});
  else if (cmd === 'loop' && sub === 'set') out(loopSet(json()));
  else if (cmd === 'final' && sub === 'record') out(finalRecord(json()));
  else if (cmd === 'final' && sub === 'status') out(finalStatus());
  else if (cmd === 'acts-pending') out(actsPending());
  else if (cmd === 'compile') out(compile());
  else if (cmd === 'receipt' && args.includes('--md')) process.stdout.write(receiptMd(receipt()));
  else if (cmd === 'receipt') out(receipt());
  else if (cmd === 'quality' && sub === 'record') out(qualityRecord(json()));
  else throw new Error('usage: book.js new --title T [--slug S] [--series S] | use <slug> | books | author-show | author-check [--live] | accept-author | review-findings <profile> | panel roster|plan|report | series ledger save|start | accept-spec | outline-check | contracts | set-tasks --json | chunks [--size N] | loop get|set | final record|status | acts-pending | compile | receipt | quality record --json');
} catch (e) {
  out({ error: e.message });
  process.exitCode = 1;
}
