'use strict';
// Book model + mechanical checks over an author repo: author/ (context shared by every book),
// series/<slug>/ (optional shared bible) and books/<slug>/ (spec, outline, bible, manuscript).
// "Tools compute, agents judge": everything here is deterministic; judgment belongs to the
// review panel. Findings are {severity: error|warn, check, chapter, line, message, quote}.
const fs = require('fs');
const path = require('path');
const yaml = require('./yaml');

// ---------- loading ----------

function readYaml(root, rel, fallback) {
  const p = path.join(root, rel);
  if (!fs.existsSync(p)) return fallback;
  try { return yaml.parse(fs.readFileSync(p, 'utf8')) || fallback; } catch (e) { throw new Error(`${rel}: ${e.message}`); }
}

function frontmatter(text) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(text);
  if (!m) return { data: {}, body: text };
  return { data: yaml.parse(m[1]) || {}, body: text.slice(m[0].length) };
}

const SLUG = /^[a-z0-9][a-z0-9-]{0,63}$/;
const ACTIVE = (root) => path.join(root, '.sir', 'runs', 'book', 'active.json');

function readText(root, rel) { const p = path.join(root, rel); return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : ''; }

function slugify(title) { return String(title).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 64) || 'book'; }

// Books are the directories under books/ (one per book; the repo is the author's).
function listBooks(root) {
  const d = path.join(root, 'books');
  if (!fs.existsSync(d)) return [];
  return fs.readdirSync(d, { withFileTypes: true }).filter((e) => e.isDirectory() && SLUG.test(e.name)).map((e) => e.name).sort();
}

function getActive(root) { try { return JSON.parse(fs.readFileSync(ACTIVE(root), 'utf8')).book || null; } catch { return null; } }

function setActive(root, slug) {
  if (!listBooks(root).includes(slug)) throw new Error(`no book "${slug}" under books/ (books: ${listBooks(root).join(', ') || 'none'})`);
  fs.mkdirSync(path.dirname(ACTIVE(root)), { recursive: true });
  fs.writeFileSync(ACTIVE(root), JSON.stringify({ book: slug, set_at: new Date().toISOString() }) + '\n');
  return slug;
}

// The book a command is about: --book, else the book whose outline (or revision contract) owns
// the task id, else the active book, else the only book.
function resolveSlug(root, { book = null, task = null } = {}) {
  const books = listBooks(root);
  if (book) { if (!books.includes(book)) throw new Error(`no book "${book}" under books/ (books: ${books.join(', ') || 'none'})`); return book; }
  if (task && /^[A-Z][A-Z0-9]{1,9}-\d{2,6}$/.test(String(task))) {
    for (const b of books) if ((readYaml(root, `books/${b}/outline.yaml`, {}).chapters || []).some((c) => c && c.task === task)) return b;
    for (const d of ['tasks', 'done']) {
      const m = /`books\/([a-z0-9][a-z0-9-]*)\/manuscript\//.exec(readText(root, `work/${d}/${task}.md`));
      if (m && books.includes(m[1])) return m[1];
    }
  }
  const active = getActive(root);
  if (active && books.includes(active)) return active;
  if (books.length === 1) return books[0];
  if (!books.length) throw new Error('no books yet — /sir-book:init-book "<title>" creates one');
  throw new Error(`several books (${books.join(', ')}): pass --book <slug> or set one with book.js use <slug>`);
}

const BIBLE = { characters: ['characters.yaml', 'characters'], world: ['world.yaml', 'entries'], timeline: ['timeline.yaml', 'events'], threads: ['threads.yaml', 'threads'] };

function readBible(root, dir) {
  const b = {};
  for (const [k, [file, key]] of Object.entries(BIBLE)) b[k] = (readYaml(root, `${dir}/${file}`, {})[key]) || [];
  b.glossary = readYaml(root, `${dir}/glossary.yaml`, {});
  return b;
}

// A series book sees the series bible plus its own; the book's entry wins on the same id/name.
// Threads stay per book; timeline events from other books keep their `book` tag.
function mergeBible(series, own) {
  const byKey = (list, key) => { const m = new Map(); for (const x of list) if (x) m.set(x[key] || JSON.stringify(x), x); return m; };
  const merge = (a, b, key) => [...new Map([...byKey(a, key), ...byKey(b, key)]).values()];
  return {
    characters: merge(series.characters, own.characters, 'id'),
    world: merge(series.world, own.world, 'name'),
    timeline: [...series.timeline, ...own.timeline],
    threads: own.threads,
    glossary: {
      ...series.glossary, ...own.glossary,
      terms: [...(series.glossary.terms || []), ...(own.glossary.terms || [])],
      allow: [...(series.glossary.allow || []), ...(own.glossary.allow || [])],
    },
  };
}

function load(root, slug = resolveSlug(root)) {
  if (!SLUG.test(String(slug))) throw new Error(`invalid book slug "${slug}"`);
  const dir = `books/${slug}`;
  const specText = readText(root, `${dir}/spec.md`);
  const spec = specText ? frontmatter(specText).data : {};
  const outline = readYaml(root, `${dir}/outline.yaml`, { chapters: [], acts: [] });
  const own = readBible(root, `${dir}/bible`);
  const series = spec.series && SLUG.test(String(spec.series)) ? String(spec.series) : null;
  let bible = own;
  let seriesTimeline = [];
  if (series) { const sb = readBible(root, `series/${series}/bible`); seriesTimeline = sb.timeline.filter(Boolean); bible = mergeBible(sb, own); }
  bible.timeline = bible.timeline.filter((e) => !e || e.book == null || e.book === slug);
  // The author's style applies to every book; the book's own style adds to it.
  const style = [readText(root, 'author/style.md'), series ? readText(root, `series/${series}/bible/style.md`) : '', readText(root, `${dir}/bible/style.md`)].filter(Boolean).join('\n\n');
  const author = frontmatter(readText(root, 'author/author.md')).data || {};
  const chapters = (outline.chapters || []).filter(Boolean).map((c) => ({ ...c, file: c.file ? path.posix.join(dir, c.file) : `${dir}/manuscript/ch-${String(c.n).padStart(2, '0')}.md` })).sort((a, b) => a.n - b.n);
  return { root, slug, dir, series, seriesTimeline, author, spec, outline, bible, style, chapters };
}

function chapterFile(ch) { return ch.file; }

function summaryFile(book, ch) { return `${book.dir}/summaries/ch-${String(ch.n).padStart(2, '0')}.md`; }

function chapterText(book, ch) {
  const p = path.join(book.root, chapterFile(ch));
  if (!fs.existsSync(p)) return null;
  return frontmatter(fs.readFileSync(p, 'utf8')).body.replace(/<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, ''));
}

function findChapter(book, ref) {
  const n = typeof ref === 'number' ? ref : /^\d+$/.test(String(ref)) ? parseInt(ref, 10) : null;
  return book.chapters.find((c) => (n != null && c.n === n) || c.task === ref) || null;
}

// A task id that is not a chapter (e.g. a revision task) resolves to the chapters its contract
// names in "Write only `books/<slug>/manuscript/…`" — so the same checks and write scope apply.
function chaptersFor(book, ref) {
  const ch = findChapter(book, ref);
  if (ch) return [ch];
  if (!/^[A-Z][A-Z0-9]{1,9}-\d{2,6}$/.test(String(ref))) return [];
  for (const d of ['tasks', 'done']) {
    const f = path.join(book.root, 'work', d, `${ref}.md`);
    if (!fs.existsSync(f)) continue;
    const text = fs.readFileSync(f, 'utf8');
    const m = /^##\s+Constraints\s*\n([\s\S]*?)(?=^##\s|(?![\s\S]))/m.exec(text);
    const files = new Set(((m ? m[1] : '').match(/`(books\/[^`]+\/manuscript\/[^`]+\.md)`/g) || []).map((x) => x.slice(1, -1)));
    return book.chapters.filter((c) => files.has(chapterFile(c)));
  }
  return [];
}

// ---------- text helpers ----------

const WORD = /[A-Za-zÀ-ÖØ-öø-ÿ0-9]+(?:['’][A-Za-zÀ-ÖØ-öø-ÿ]+)*/g;

function words(text) { return text.replace(/^#+ .*$/gm, '').match(WORD) || []; }

function lineOf(text, index) { return text.slice(0, index).split('\n').length; }

function lineText(text, line) { const l = text.split('\n')[line - 1] || ''; return l.length > 160 ? l.slice(0, 157) + '...' : l.trim(); }

// Narration = text outside dialogue quotes.
function narration(text) { return text.replace(/“[^”]*”|"[^"\n]*"/g, ' '); }

function sentences(text) {
  const out = [];
  const re = /[^.!?\n]+(?:[.!?]+["”’]?|\n|$)/g;
  let m;
  while ((m = re.exec(text))) { if (m[0].trim()) out.push({ text: m[0], index: m.index }); if (m[0] === '') re.lastIndex++; }
  return out;
}

function levenshtein(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 3;
  const dp = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j];
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return dp[b.length];
}

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// ---------- checks ----------

function finding(severity, check, ch, text, index, message) {
  const line = index == null || text == null ? null : lineOf(text, index);
  return { severity, check, chapter: ch ? ch.n : null, line, message, quote: line ? lineText(text, line) : null };
}

function checkWordcount(book, ch, text) {
  if (text == null) return [finding('error', 'wordcount', ch, null, null, `${chapterFile(ch)} does not exist`)];
  const n = words(text).length;
  const [min, max] = ch.words || [];
  const out = [];
  if (min != null && n < min) out.push(finding('error', 'wordcount', ch, null, null, `${n} words, below the minimum ${min}`));
  // Running long is the author's call, never a repair: only a short or missing chapter blocks.
  if (max != null && n > max) out.push(finding('warning', 'wordcount', ch, null, null, `${n} words, above the maximum ${max}`));
  return out;
}

function knownNames(book) {
  const names = new Set();
  const add = (s) => { if (s) String(s).split(/\s+/).forEach((w) => { const t = w.replace(/[^A-Za-zÀ-ÖØ-öø-ÿ'’-]/g, ''); if (t) names.add(t); }); };
  for (const c of book.bible.characters) { add(c.name); (c.aliases || []).forEach(add); }
  for (const e of book.bible.world) { add(e.name); (e.aliases || []).forEach(add); }
  for (const t of book.bible.glossary.terms || []) add(typeof t === 'string' ? t : t.term);
  return names;
}

const COMMON = new Set('about above across after again against along also although among another around back because been before behind below beneath beside besides between beyond both came come could does down during each either even ever every from have having here however inside instead into just like make many might more most much must near neither never next none nothing once only other outside over perhaps rather really same shall should since some something somewhere soon still such than that their them then there these they thing this those though through thus till together toward towards under unless until upon very wait want well were what whatever when where whether which while whoever whole whose will with within without would yeah year years yesterday tomorrow today tonight maybe nobody someone everyone anyone mother father sister brother monday tuesday wednesday thursday friday saturday sunday january february march april june july august september october november december north south east west lord lady miss mister sir madam'.split(' '));

function checkNames(book, ch, text) {
  if (text == null) return [];
  const known = knownNames(book);
  const allow = new Set((book.bible.glossary.allow || []).map(String));
  const out = [];
  const knownList = [...known].filter((k) => k.length >= 4);
  const seen = new Set();
  // A capitalised word that also occurs in lower case is an ordinary word at a sentence start.
  const lower = new Set((text.match(/\b[a-zà-öø-ÿ][a-zà-öø-ÿ'’]*\b/g) || []));
  const re = /\b[A-ZÀ-ÖØ-Þ][a-zà-öø-ÿ]{3,}\b/g;
  let m;
  while ((m = re.exec(text))) {
    const w = m[0];
    if (known.has(w) || allow.has(w) || seen.has(w) || lower.has(w.toLowerCase()) || COMMON.has(w.toLowerCase())) continue;
    for (const k of knownList) {
      const limit = k.length >= 8 ? 2 : 1;
      if (w !== k && w[0] === k[0] && levenshtein(w.toLowerCase(), k.toLowerCase()) <= limit && !(w.startsWith(k) && /^(s|'s)$/.test(w.slice(k.length)))) {
        out.push(finding('error', 'names', ch, text, m.index, `"${w}" looks like a misspelling of "${k}" (add it to glossary.allow if it is a different name)`));
        seen.add(w);
        break;
      }
    }
  }
  for (const t of book.bible.glossary.terms || []) {
    if (typeof t !== 'object') continue;
    for (const bad of t.forbid || []) {
      const r = new RegExp(`\\b${esc(bad)}\\b`, 'g');
      let b;
      while ((b = r.exec(text))) out.push(finding('error', 'names', ch, text, b.index, `"${bad}" is a forbidden variant of "${t.term}"`));
    }
  }
  return out;
}

// Every "## Banned" section counts (the author's style, then the series' and the book's).
function bannedPhrases(style) {
  const sections = [...style.matchAll(/^##\s+Banned[^\n]*\n([\s\S]*?)(?=^##?\s|(?![\s\S]))/gim)].map((m) => m[1]).join('\n');
  if (!sections) return [];
  return [...new Set(sections.split('\n').map((l) => /^\s*[-*]\s+(.+?)\s*$/.exec(l)).filter(Boolean).map((x) => x[1].replace(/^["“`]|["”`]$/g, '')).filter((p) => p && !/^_?none\.?_?$/i.test(p)))];
}

function checkBanned(book, ch, text) {
  if (text == null) return [];
  const out = [];
  for (const p of bannedPhrases(book.style)) {
    const r = new RegExp(`(^|[^A-Za-z])(${esc(p)})(?![A-Za-z])`, 'gi');
    let m;
    while ((m = r.exec(text))) out.push(finding('error', 'banned', ch, text, m.index + m[1].length, `banned phrase "${p}" (style guide)`));
  }
  return out;
}

const STOP = new Set('a an and are as at be but by for from had has have he her hers him his i in is it its me my of on or our she so that the their them then there they this to was we were what when which who with you your not no up out down into over than said says'.split(' '));

function shingles(text, n = 6) {
  const toks = [];
  const re = new RegExp(WORD.source, 'g');
  let m;
  while ((m = re.exec(text))) toks.push({ w: m[0].toLowerCase().replace(/’/g, "'"), i: m.index });
  const out = [];
  for (let i = 0; i + n <= toks.length; i++) {
    const g = toks.slice(i, i + n);
    if (g.filter((t) => STOP.has(t.w)).length > n - 3) continue;
    out.push({ key: g.map((t) => t.w).join(' '), index: g[0].i });
  }
  return out;
}

// Distinctive 6-word phrases repeated across chapters (up to `upto`), or 3+ times anywhere.
function checkRepetition(book, upto) {
  const seen = new Map();
  for (const ch of book.chapters.filter((c) => upto == null || c.n <= upto)) {
    const text = chapterText(book, ch);
    if (text == null) continue;
    for (const s of shingles(text)) {
      if (!seen.has(s.key)) seen.set(s.key, []);
      seen.get(s.key).push({ ch, text, index: s.index });
    }
  }
  const out = [];
  const reported = new Set();
  for (const [key, hits] of seen) {
    const chapters = new Set(hits.map((h) => h.ch.n));
    if (chapters.size < 2 && hits.length < 3) continue;
    const last = hits[hits.length - 1];
    if (upto != null && last.ch.n !== upto) continue;
    const sig = `${last.ch.n}:${lineOf(last.text, last.index)}`;
    if (reported.has(sig)) continue;
    reported.add(sig);
    out.push(finding('warn', 'repetition', last.ch, last.text, last.index, `"${key}" also appears in chapter ${hits[0].ch.n}${hits.length > 2 ? ` (${hits.length}× total)` : ''}`));
  }
  return out;
}

// Chapter gate: threads due in THIS chapter count only once the bible-keeper has synced it
// (`synced`); before that, the chapter's own thread AC is judged on the page by the verifiers.
function checkThreads(book, upto, { final = false, synced = true } = {}) {
  const out = [];
  const last = book.chapters.length ? book.chapters[book.chapters.length - 1].n : 0;
  for (const t of book.bible.threads) {
    const label = `thread "${t.id}"${t.title ? ` (${t.title})` : ''}`;
    if (t.paid != null && t.planted != null && t.paid < t.planted) out.push(finding('error', 'threads', null, null, null, `${label} is paid in chapter ${t.paid} before it is planted in chapter ${t.planted}`));
    if (t.planted != null && t.planted > last) out.push(finding('error', 'threads', null, null, null, `${label} is planted in chapter ${t.planted}, which is not in the outline`));
    const due = t.due != null ? t.due : final ? last : null;
    const horizon = final ? last : upto;
    if (due != null && horizon != null && (due < horizon || (due === horizon && (synced || final))) && (t.paid == null || t.paid > due)) {
      out.push(finding('error', 'threads', null, null, null, `${label} was due by chapter ${due} and ${t.paid == null ? 'is still open' : `was paid late, in chapter ${t.paid}`}`));
    }
    if (final && t.paid == null && t.due == null) out.push(finding('error', 'threads', null, null, null, `${label} is opened but never paid off`));
  }
  return dedupe(out);
}

function checkTimeline(book, upto) {
  const order = new Map(book.chapters.map((c, i) => [c.n, i]));
  const evs = book.bible.timeline
    .map((e, i) => ({ ...e, i }))
    .filter((e) => e.chapter != null && (upto == null || e.chapter <= upto) && e.at != null)
    .sort((a, b) => (order.get(a.chapter) - order.get(b.chapter)) || a.i - b.i);
  const out = [];
  let prev = null;
  for (const e of evs) {
    if (e.flashback) continue;
    if (prev && String(e.at) < String(prev.at)) {
      out.push(finding('error', 'timeline', findChapter(book, e.chapter), null, null, `event "${e.id || e.label}" (chapter ${e.chapter}, at ${e.at}) is earlier than "${prev.id || prev.label}" (chapter ${prev.chapter}, at ${prev.at}) but is not marked flashback`));
    }
    prev = e;
  }
  return out;
}

const VOCAB = {
  eyes: ['blue', 'green', 'brown', 'grey', 'gray', 'hazel', 'amber', 'black', 'violet'],
  hair: ['blond', 'blonde', 'brown', 'black', 'red', 'auburn', 'grey', 'gray', 'white', 'silver', 'dark', 'fair', 'copper', 'ginger'],
};
const KEYWORD = { eyes: /\beyes?\b/i, hair: /\bhair\b/i };

// Closed-vocabulary facts (eye/hair colour, or any fact with `values:`) contradicted in a sentence
// that names the character. Pronoun references are left to the continuity reviewer.
function checkFacts(book, ch, text) {
  if (text == null) return [];
  const out = [];
  for (const c of book.bible.characters) {
    const names = [c.name, ...(c.aliases || [])].filter(Boolean).flatMap((n) => [n, String(n).split(/\s+/)[0]]);
    const nameRe = new RegExp(`\\b(${[...new Set(names)].map(esc).join('|')})\\b`);
    for (const [attr, raw] of Object.entries(c.facts || {})) {
      const spec = typeof raw === 'object' && raw ? raw : { value: raw };
      const vocab = spec.values || VOCAB[attr];
      const kw = spec.keyword ? new RegExp(`\\b${esc(spec.keyword)}\\b`, 'i') : KEYWORD[attr];
      if (!vocab || !kw || spec.value == null) continue;
      const want = String(spec.value).toLowerCase();
      for (const s of sentences(text)) {
        if (!nameRe.test(s.text) || !kw.test(s.text)) continue;
        const lower = s.text.toLowerCase();
        if (new RegExp(`\\b${esc(want)}\\b`).test(lower)) continue;
        const other = vocab.find((v) => v !== want && new RegExp(`\\b${esc(v)}\\b`).test(lower));
        if (other) out.push(finding('error', 'facts', ch, text, s.index, `${c.name}'s ${attr} are "${spec.value}" in the bible, but this sentence says "${other}"`));
      }
    }
  }
  return out;
}

// In a series bible an exit names its book: someone who left in an earlier book is gone from
// chapter 1 of this one; an exit in a later book does not apply here.
function exitIn(book, c) {
  if (!c.exit || c.exit.chapter == null) return null;
  if (!c.exit.book || c.exit.book === book.slug) return c.exit.chapter;
  const order = new Map(seriesBooks(book).map((b) => [b.slug, b.order]));
  const theirs = order.get(c.exit.book);
  return theirs != null && Number.isInteger(book.spec.series_order) && theirs < book.spec.series_order ? 0 : null;
}

function checkExits(book, upto) {
  const out = [];
  for (const c of book.bible.characters) {
    const at = exitIn(book, c);
    if (at == null) continue;
    const re = new RegExp(`\\b(${[c.name, ...(c.aliases || [])].filter(Boolean).map(esc).join('|')})\\b`, 'g');
    for (const ch of book.chapters.filter((x) => x.n > at && (upto == null || x.n <= upto))) {
      const text = chapterText(book, ch);
      if (text == null) continue;
      const m = re.exec(narration(text));
      re.lastIndex = 0;
      if (m) out.push(finding('warn', 'exits', ch, text, m.index, `${c.name} left the story in ${at === 0 ? c.exit.book : `chapter ${c.exit.chapter}`}${c.exit.how ? ` (${c.exit.how})` : ''} but is named in the narration here — fine for a memory, a break otherwise`));
    }
  }
  return out;
}

const PAST = /\b(was|were|had|did|said|went|came|saw|knew|thought|took|made|felt|looked|turned|walked|asked|told|stood|sat|ran|left|found|seemed|began|kept|held|\w{3,}ed)\b/gi;
const PRESENT = /\b(is|are|has|does|says|goes|comes|sees|knows|thinks|takes|makes|feels|looks|turns|walks|asks|tells|stands|sits|runs|leaves|finds|seems|begins|keeps|holds)\b/gi;

function checkVoice(book, ch, text) {
  if (text == null) return [];
  const out = [];
  const narr = narration(text);
  const tense = (book.spec.tense || '').toLowerCase();
  const past = (narr.match(PAST) || []).length;
  const present = (narr.match(PRESENT) || []).length;
  if (past + present >= 40) {
    if (tense === 'past' && present > past) out.push(finding('warn', 'tense', ch, null, null, `narration reads as present tense (${present} present vs ${past} past markers); the spec says past`));
    if (tense === 'present' && past > present * 1.5) out.push(finding('warn', 'tense', ch, null, null, `narration reads as past tense (${past} past vs ${present} present markers); the spec says present`));
  }
  const pov = (book.spec.pov || '').toLowerCase();
  const firstPerson = (narr.match(/\bI\b/g) || []).length;
  const total = words(narr).length || 1;
  if (pov.startsWith('third') && firstPerson / total > 0.01) out.push(finding('warn', 'pov', ch, null, null, `"I" appears ${firstPerson} times in narration; the spec's POV is ${book.spec.pov}`));
  if (pov.startsWith('first') && firstPerson / total < 0.002 && total > 300) out.push(finding('warn', 'pov', ch, null, null, `almost no first-person narration; the spec's POV is ${book.spec.pov}`));
  return out;
}

function dedupe(fs_) {
  const seen = new Set();
  return fs_.filter((f) => { const k = `${f.check}|${f.chapter}|${f.line}|${f.message}`; if (seen.has(k)) return false; seen.add(k); return true; });
}

// The bible's own shape: the checks above can only hold the manuscript to a bible they can read.
function checkBible(book) {
  const out = [];
  const err = (m) => out.push(finding('error', 'bible', null, null, null, m));
  const ids = new Set();
  book.bible.characters.forEach((c, i) => {
    if (!c || typeof c !== 'object' || !c.id || !c.name) return err(`characters.yaml entry ${i + 1} needs id and name`);
    if (ids.has(c.id)) err(`characters.yaml: duplicate id "${c.id}"`);
    ids.add(c.id);
    if (c.aliases != null && !Array.isArray(c.aliases)) err(`characters.yaml ${c.id}: aliases must be a list`);
    if (c.facts != null && (typeof c.facts !== 'object' || Array.isArray(c.facts))) err(`characters.yaml ${c.id}: facts must be a map`);
    if (c.exit != null && !Number.isInteger((c.exit || {}).chapter)) err(`characters.yaml ${c.id}: exit needs a chapter number`);
    if (c.exit && c.exit.book != null && !SLUG.test(String(c.exit.book))) err(`characters.yaml ${c.id}: exit.book must be a book slug`);
  });
  book.bible.world.forEach((e, i) => { if (!e || !e.name) err(`world.yaml entry ${i + 1} needs a name`); });
  const tids = new Set();
  book.bible.threads.forEach((t, i) => {
    if (!t || !t.id) return err(`threads.yaml entry ${i + 1} needs an id`);
    if (tids.has(t.id)) err(`threads.yaml: duplicate id "${t.id}"`);
    tids.add(t.id);
    for (const k of ['planted', 'due', 'paid']) if (t[k] != null && !Number.isInteger(t[k])) err(`threads.yaml ${t.id}: ${k} must be a chapter number`);
  });
  book.bible.timeline.forEach((e, i) => {
    if (!e || (!e.id && !e.label)) return err(`timeline.yaml entry ${i + 1} needs an id or label`);
    if (e.chapter != null && !Number.isInteger(e.chapter)) err(`timeline.yaml ${e.id || e.label}: chapter must be a number`);
  });
  return out;
}

const CHAPTER_CHECKS = ['bible', 'wordcount', 'names', 'banned', 'facts', 'voice', 'repetition', 'threads', 'timeline'];

function runChapter(book, ref, only = CHAPTER_CHECKS, { synced = false } = {}) {
  const ch = findChapter(book, ref);
  if (!ch) throw new Error(`chapter ${ref} is not in ${book.dir}/outline.yaml`);
  const text = chapterText(book, ch);
  const out = [];
  const want = new Set(only);
  if (want.has('bible')) out.push(...checkBible(book));
  if (want.has('wordcount')) out.push(...checkWordcount(book, ch, text));
  if (want.has('names')) out.push(...checkNames(book, ch, text));
  if (want.has('banned')) out.push(...checkBanned(book, ch, text));
  if (want.has('facts')) out.push(...checkFacts(book, ch, text));
  if (want.has('voice')) out.push(...checkVoice(book, ch, text));
  if (want.has('repetition')) out.push(...checkRepetition(book, ch.n));
  if (want.has('threads')) out.push(...checkThreads(book, ch.n, { synced }));
  if (want.has('timeline')) out.push(...checkTimeline(book, ch.n));
  return dedupe(out);
}

// The whole book against the final bible: every chapter check again, plus cross-book checks.
function runFinal(book) {
  const out = [...checkBible(book)];
  for (const ch of book.chapters) {
    const text = chapterText(book, ch);
    out.push(...checkWordcount(book, ch, text), ...checkNames(book, ch, text), ...checkBanned(book, ch, text), ...checkFacts(book, ch, text), ...checkVoice(book, ch, text));
  }
  out.push(...checkRepetition(book, null), ...checkThreads(book, null, { final: true }), ...checkTimeline(book, null), ...checkExits(book, null), ...checkSeriesTimeline(book));
  const total = book.chapters.reduce((s, ch) => { const t = chapterText(book, ch); return s + (t ? words(t).length : 0); }, 0);
  const target = book.spec.target_words || book.outline.target_words;
  if (target && total < target * 0.85) out.push(finding('error', 'wordcount', null, null, null, `the manuscript is ${total} words; the target is ${target} (±15%)`));
  if (target && total > target * 1.15) out.push(finding('warning', 'wordcount', null, null, null, `the manuscript is ${total} words; the target is ${target} (±15%)`));
  return dedupe(out);
}

// The other books of this book's series, in series_order.
function seriesBooks(book) {
  if (!book.series) return [];
  return listBooks(book.root).map((slug) => ({ slug, spec: frontmatter(readText(book.root, `books/${slug}/spec.md`) || readText(book.root, `books/${slug}/spec.draft.md`)).data || {} }))
    .filter((b) => b.spec.series === book.series).map((b) => ({ slug: b.slug, order: Number.isInteger(b.spec.series_order) ? b.spec.series_order : null }))
    .sort((a, b) => (a.order == null) - (b.order == null) || a.order - b.order);
}

// A series is told in order: this book's story time does not start before the previous books'
// ends (outside flashbacks), unless the spec says the series timeline is free (prequels, overlaps).
function checkSeriesTimeline(book) {
  if (!book.series || book.spec.series_timeline === 'free') return [];
  const order = book.spec.series_order;
  if (!Number.isInteger(order)) return [finding('error', 'series', null, null, null, `${book.dir}/spec.md is in series "${book.series}" but has no series_order`)];
  const orders = new Map(seriesBooks(book).map((b) => [b.slug, b.order]));
  const evs = book.seriesTimeline.filter((e) => e.at != null && !e.flashback && e.book);
  const mine = evs.filter((e) => e.book === book.slug).map((e) => String(e.at)).sort();
  const before = evs.filter((e) => e.book !== book.slug && orders.get(e.book) != null && orders.get(e.book) < order).sort((a, b) => String(a.at).localeCompare(String(b.at)));
  if (!mine.length || !before.length) return [];
  const last = before[before.length - 1];
  if (mine[0] < String(last.at)) return [finding('error', 'series', null, null, null, `this book's first event (at ${mine[0]}) is earlier than "${last.id || last.label}" (at ${last.at}) in ${last.book}, which comes before it in the series; mark it flashback, or set series_timeline: free in the spec`)];
  return [];
}

function progress(book) {
  const drafted = book.chapters.filter((ch) => chapterText(book, ch) != null);
  const total = drafted.reduce((s, ch) => s + words(chapterText(book, ch)).length, 0);
  const lastDrafted = drafted.length ? drafted[drafted.length - 1].n : 0;
  const open = book.bible.threads.filter((t) => t.paid == null && (t.planted == null || t.planted <= lastDrafted));
  return {
    book: book.slug,
    title: book.spec.title || book.outline.title || null,
    chapters: book.chapters.length,
    drafted: drafted.length,
    words: total,
    target_words: book.spec.target_words || book.outline.target_words || null,
    open_threads: open.map((t) => t.id),
  };
}

module.exports = {
  load, listBooks, getActive, setActive, resolveSlug, slugify, readYaml, frontmatter, chapterFile, summaryFile, chapterText, findChapter, chaptersFor, words, narration, sentences, levenshtein, bannedPhrases, shingles,
  checkBible, checkWordcount, checkNames, checkBanned, checkRepetition, checkThreads, checkTimeline, checkFacts, checkExits, checkVoice,
  checkSeriesTimeline, seriesBooks, runChapter, runFinal, progress, CHAPTER_CHECKS,
};
