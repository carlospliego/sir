#!/usr/bin/env node
'use strict';
// Book operations the sir-book skills call (deterministic; JSON on stdout, {"error"} + exit 1 on failure):
//   book.js accept-spec                 move the approved book/spec.draft.md into book/spec.md
//   book.js outline-check               structural check of book/outline.yaml against the bible and spec
//   book.js contracts                   chapter contracts for `sir task import` (chapters without a task id)
//   book.js set-tasks --json '{...}'    record {key: task id} from `sir task import` in the outline
//   book.js chunks [--size N]           manuscript files in reading order, in chunks
//   book.js loop get | loop set --json '{...}'   /sir-book:write loop state (.sir/runs/book/loop.json)
//   book.js acts-pending                acts fully drafted whose act gate has not passed yet
//   book.js compile                     manuscript/book.md (+ epub/docx when pandoc is available)
//   book.js receipt [--md]              book receipt: words, chapters, gates, open threads
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const yaml = require('../lib/yaml');
const book = require('../lib/book');

const args = process.argv.slice(2);
const flag = (n) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : null; };
const root = path.resolve(flag('root') || process.cwd());
const out = (v) => process.stdout.write(JSON.stringify(v, null, 2) + '\n');
const rel = (...p) => path.join(root, ...p);
const json = () => { const v = flag('json'); if (v == null) throw new Error('--json is required'); return JSON.parse(v === '-' ? fs.readFileSync(0, 'utf8') : v); };

function acceptSpec() {
  const draft = rel('book', 'spec.draft.md');
  if (!fs.existsSync(draft)) throw new Error('book/spec.draft.md does not exist — /sir-book:spec writes it');
  const { data } = book.frontmatter(fs.readFileSync(draft, 'utf8'));
  const missing = ['title', 'target_words', 'pov', 'tense'].filter((k) => data[k] == null || data[k] === '');
  if (missing.length) throw new Error(`spec frontmatter is missing: ${missing.join(', ')}`);
  if (!Number.isInteger(data.target_words) || data.target_words < 100) throw new Error("target_words must be an integer ≥ 100");
  let backup = null;
  if (fs.existsSync(rel('book', 'spec.md'))) {
    fs.mkdirSync(rel('.sir', 'runs', 'book'), { recursive: true });
    backup = path.join('.sir', 'runs', 'book', `spec-${new Date().toISOString().replace(/[:.]/g, '-')}.md`);
    fs.copyFileSync(rel('book', 'spec.md'), rel(backup));
  }
  fs.renameSync(draft, rel('book', 'spec.md'));
  return { accepted: 'book/spec.md', backup, title: data.title, target_words: data.target_words };
}

function outlineCheck() {
  const b = book.load(root);
  const errors = [];
  const warnings = [];
  const chs = b.chapters;
  if (!chs.length) errors.push('book/outline.yaml has no chapters');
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
  return { ok: errors.length === 0, chapters: chs.length, acts: acts.length, threads: threads.size, errors, warnings };
}

function contracts() {
  const b = book.load(root);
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
      inputs: [`Outline: \`book/outline.yaml\` chapter ${c.n}`, 'Bible: `book/bible/` · Style: `book/bible/style.md` · Spec: `book/spec.md`', prev ? `Previous chapter: \`${book.chapterFile(prev)}\` and its summary \`book/summaries/ch-${String(prev.n).padStart(2, '0')}.md\`` : null].filter(Boolean).join('\n'),
      constraints: [`Write only \`${file}\`.`, `${c.words[0]}–${c.words[1]} words · POV: ${c.pov || b.spec.pov} · tense: ${b.spec.tense || 'per spec'}.`, `Threads planted: ${(c.plants || []).join(', ') || 'none'} · threads paid: ${(c.pays || []).join(', ') || 'none'}.`].join('\n'),
      plan: c.beats.map((x, i) => `${i + 1}. ${x}`).join('\n'),
      acceptance_criteria: [
        ...c.beats.map((x) => `On the page: ${x}`),
        ...(c.pays || []).map((t) => `On the page: thread "${t}" (${(b.bible.threads.find((x) => x.id === t) || {}).title || t}) is resolved`),
        // A deterministic gate generated from the author-approved outline (not written by the producer).
        { text: `Chapter ${c.n} passes the mechanical book checks (word range, names, banned phrases, bible facts, threads, timeline)`, enumerate: `node .sir/kits/book/bin/book-check.js chapter ${c.n}` },
      ],
      depends_on: prev ? [prev.task || `ch-${prev.n}`] : [],
    });
  }
  return { prefix, contracts: list };
}

function setTasks(map) {
  const p = rel('book', 'outline.yaml');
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
  const b = book.load(root);
  const files = b.chapters.map((c) => book.chapterFile(c)).filter((f) => fs.existsSync(rel(f)));
  const out_ = [];
  for (let i = 0; i < files.length; i += size) out_.push(files.slice(i, i + size));
  return { size, files: files.length, chunks: out_ };
}

const LOOP = () => rel('.sir', 'runs', 'book', 'loop.json');
function loopGet() { try { return JSON.parse(fs.readFileSync(LOOP(), 'utf8')); } catch { return null; } }
function loopSet(patch) {
  const prev = loopGet() || { started: new Date().toISOString(), history: [] };
  const next = { ...prev, ...patch, gates: { ...(prev.gates || {}), ...(patch.gates || {}) }, updated: new Date().toISOString() };
  if (patch.step && patch.step !== prev.step) next.history = [...(prev.history || []), { step: patch.step, chapter: patch.chapter != null ? patch.chapter : prev.chapter, at: next.updated }].slice(-100);
  fs.mkdirSync(path.dirname(LOOP()), { recursive: true });
  fs.writeFileSync(LOOP(), JSON.stringify(next, null, 2) + '\n');
  return next;
}

// Acts whose chapters are all drafted but whose act gate is not recorded as passed in the loop.
function actsPending() {
  const b = book.load(root);
  const gates = (loopGet() || {}).gates || {};
  const pending = (b.outline.acts || []).filter((a) => (a.chapters || []).every((n) => { const c = book.findChapter(b, n); return c && book.chapterText(b, c) != null; }) && gates[`act-${a.n}`] !== 'passed');
  return { pending: pending.map((a) => ({ act: a.n, title: a.title || null, chapters: a.chapters, files: a.chapters.map((n) => book.chapterFile(book.findChapter(b, n))) })) };
}

function compile() {
  const b = book.load(root);
  const missing = b.chapters.filter((c) => book.chapterText(b, c) == null).map((c) => c.n);
  if (missing.length) throw new Error(`chapters not drafted: ${missing.join(', ')}`);
  const title = b.spec.title || b.outline.title || 'Untitled';
  const parts = [`---\ntitle: "${String(title).replace(/"/g, '\\"')}"\n${b.spec.author ? `author: "${b.spec.author}"\n` : ''}---\n`];
  for (const c of b.chapters) parts.push(book.chapterText(b, c).trim() + '\n');
  const md = parts.join('\n');
  fs.writeFileSync(rel('manuscript', 'book.md'), md);
  const formats = { md: 'manuscript/book.md' };
  const skipped = {};
  const pandoc = spawnSync('pandoc', ['--version'], { encoding: 'utf8' });
  if (pandoc.status === 0) {
    for (const ext of ['epub', 'docx']) {
      const r = spawnSync('pandoc', ['manuscript/book.md', '-o', `manuscript/book.${ext}`, '--toc'], { cwd: root, encoding: 'utf8' });
      if (r.status === 0) formats[ext] = `manuscript/book.${ext}`; else skipped[ext] = (r.stderr || '').trim().split('\n')[0];
    }
  } else { skipped.epub = skipped.docx = 'pandoc is not installed'; }
  return { title, chapters: b.chapters.length, words: book.words(md).length, formats, skipped };
}

function receiptMd(r) {
  const L = [`### Book receipt — ${r.title || 'untitled'}`, '', `Words: **${r.words}**${r.target_words ? ` / target ${r.target_words}` : ''} · chapters: ${r.chapters.length} · all verified: ${r.all_verified ? 'yes' : 'no'} · mechanical pass: ${r.mechanical.errors} errors, ${r.mechanical.warnings} warnings · open threads: ${r.open_threads.join(', ') || 'none'}`, '', '| # | Chapter | Words | Verified | Summary |', '|---|---|---|---|---|'];
  for (const c of r.chapters) L.push(`| ${c.n} | ${c.title}${c.task ? ` (${c.task})` : ''} | ${c.words} | ${c.verified || '✗'} | ${c.summary ? '✓' : '✗'} |`);
  const g = Object.entries(r.gates || {});
  if (g.length) L.push('', `Gates: ${g.map(([k, v]) => `${k} ${v}`).join(' · ')}`);
  return L.join('\n') + '\n';
}

function receipt() {
  const b = book.load(root);
  const chapters = b.chapters.map((c) => {
    const t = book.chapterText(b, c);
    let verified = null;
    if (c.task) {
      for (const d of ['tasks', 'done']) {
        const f = rel('work', d, `${c.task}.md`);
        if (fs.existsSync(f)) { const m = /^All criteria verified (\d{4}-\d{2}-\d{2})/m.exec(fs.readFileSync(f, 'utf8')); verified = m ? m[1] : false; }
      }
    }
    return { n: c.n, title: c.title, task: c.task || null, words: t ? book.words(t).length : 0, verified, summary: fs.existsSync(rel('book', 'summaries', `ch-${String(c.n).padStart(2, '0')}.md`)) };
  });
  const final = book.runFinal(b);
  const loop = loopGet();
  return {
    title: b.spec.title || b.outline.title || null,
    words: chapters.reduce((s, c) => s + c.words, 0), target_words: b.spec.target_words || null,
    chapters, all_verified: chapters.every((c) => c.verified),
    mechanical: { errors: final.filter((f) => f.severity === 'error').length, warnings: final.filter((f) => f.severity === 'warn').length },
    open_threads: b.bible.threads.filter((t) => t.paid == null).map((t) => t.id),
    gates: loop ? (loop.gates || {}) : {},
  };
}

try {
  const [cmd, sub] = args.filter((a, i) => !a.startsWith('--') && !['--json', '--root', '--size'].includes(args[i - 1]));
  if (cmd === 'accept-spec') out(acceptSpec());
  else if (cmd === 'outline-check') { const r = outlineCheck(); out(r); process.exitCode = r.ok ? 0 : 1; }
  else if (cmd === 'contracts') out(contracts());
  else if (cmd === 'set-tasks') out(setTasks(json()));
  else if (cmd === 'chunks') out(chunks(parseInt(flag('size') || '4', 10)));
  else if (cmd === 'loop' && sub === 'get') out(loopGet() || {});
  else if (cmd === 'loop' && sub === 'set') out(loopSet(json()));
  else if (cmd === 'acts-pending') out(actsPending());
  else if (cmd === 'compile') out(compile());
  else if (cmd === 'receipt' && args.includes('--md')) process.stdout.write(receiptMd(receipt()));
  else if (cmd === 'receipt') out(receipt());
  else throw new Error('usage: book.js accept-spec | outline-check | contracts | set-tasks --json | chunks [--size N] | loop get|set | acts-pending | compile | receipt');
} catch (e) {
  out({ error: e.message });
  process.exitCode = 1;
}
