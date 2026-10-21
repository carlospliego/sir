'use strict';
// The author context (author/): who the author is, their style, their readers (personas) and the
// reader panel. /sir-book:init-author drafts it under .sir/runs/book/author-draft/; `accept` moves
// the drafts into author/ only after the author's yes (author/ is write-protected for agents).
const fs = require('fs');
const path = require('path');
const yaml = require('./yaml');
const { frontmatter } = require('./book');

const DRAFT = path.join('.sir', 'runs', 'book', 'author-draft');
const MODELS = ['opus', 'sonnet', 'haiku', 'inherit'];
const ID = /^[a-z][a-z0-9-]{0,40}$/;

// The reader panel catalogue (SPEC-v3 §5.8). Briefs live in the kit's review/specialists/panel/. The lean default
// panel is the developmental editor and the line editor (plus a target reader per persona); the rest are
// `on: false` — one id away (`enabled: true`) for a book that needs a genre, authenticity or market read.
const PERSONA_MODEL = 'opus';
const DEFAULT_PANEL = [
  { id: 'developmental-editor', title: 'Developmental editor', model: 'opus', categories: ['structure', 'arc', 'stakes', 'pacing', 'promise'] },
  { id: 'line-editor', title: 'Line editor', model: 'opus', categories: ['prose', 'voice', 'clarity', 'rhythm'] },
  { id: 'copy-editor', title: 'Copy editor', on: false, model: 'haiku', categories: ['typo', 'grammar', 'punctuation', 'consistency'] },
  { id: 'genre-specialist', title: 'Genre specialist', on: false, model: 'opus', categories: ['genre-convention', 'reader-expectation'] },
  { id: 'sensitivity-reader', title: 'Sensitivity & authenticity reader', on: false, model: 'opus', categories: ['representation', 'authenticity', 'harm'] },
  { id: 'acquisitions-editor', title: 'Acquisitions editor', on: false, model: 'opus', categories: ['hook', 'opening', 'market-fit'] },
];

const read = (p) => (fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null);

function personasIn(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => f.endsWith('.md')).sort().map((f) => {
    const { data } = frontmatter(fs.readFileSync(path.join(dir, f), 'utf8'));
    return { file: f, id: data.id || null, name: data.name || null, age: data.age || null, reads: data.reads || [] };
  });
}

// Everything under base (author/ or the draft dir) as one object.
function loadFrom(root, base) {
  const d = path.join(root, base);
  const text = read(path.join(d, 'author.md'));
  const data = text ? frontmatter(text).data || {} : {};
  let panel = null;
  const pt = read(path.join(d, 'panel.yaml'));
  if (pt != null) { try { panel = yaml.parse(pt) || {}; } catch (e) { panel = { parse_error: e.message }; } }
  return { base, exists: text != null, author: data, style: read(path.join(d, 'style.md')), personas: personasIn(path.join(d, 'personas')), panel };
}

function load(root) { return loadFrom(root, 'author'); }

function show(root) {
  const a = load(root);
  const kit = path.join(__dirname, '..', 'templates', 'author');
  return {
    filled: !!(a.author && a.author.name),
    author: a.author, personas: a.personas, panel: a.panel,
    style_has_banned: /^##\s+Banned/im.test(a.style || ''),
    draft_dir: DRAFT,
    templates: { author: path.join(kit, 'author.md'), style: path.join(kit, 'style.md'), persona: path.join(kit, 'persona.md'), panel: path.join(kit, 'panel.yaml') },
    default_panel: DEFAULT_PANEL.map(({ id, title, model, on }) => ({ id, title, model, enabled: on !== false })),
  };
}

// Panel roster shape; custom reviewers need a title and a brief that exists (in `briefRoots`).
function checkPanel(panel, briefRoots) {
  const errors = [];
  if (!panel || typeof panel !== 'object') return ['panel.yaml is missing'];
  if (panel.parse_error) return [`panel.yaml: ${panel.parse_error}`];
  if (!Array.isArray(panel.reviewers)) errors.push('panel.yaml: reviewers must be a list');
  const seen = new Set();
  for (const [i, r] of (panel.reviewers || []).entries()) {
    const at = `panel.yaml reviewer ${i + 1}${r && r.id ? ` (${r.id})` : ''}`;
    if (!r || !ID.test(String(r.id))) { errors.push(`${at}: id must be kebab-case`); continue; }
    if (seen.has(r.id)) errors.push(`${at}: duplicate id`);
    seen.add(r.id);
    if (r.enabled != null && typeof r.enabled !== 'boolean') errors.push(`${at}: enabled must be true or false`);
    if (r.model != null && !MODELS.includes(r.model)) errors.push(`${at}: model must be one of ${MODELS.join(', ')}`);
    const builtin = DEFAULT_PANEL.some((d) => d.id === r.id);
    if (!builtin) {
      if (!r.title) errors.push(`${at}: a custom reviewer needs a title`);
      if (!r.brief || !/^author\/panel\/[a-z0-9-]+\.md$/.test(r.brief)) errors.push(`${at}: a custom reviewer needs brief: author/panel/<id>.md`);
      else if (!briefRoots.some((b) => fs.existsSync(path.join(b, r.brief.replace(/^author\//, ''))))) errors.push(`${at}: brief ${r.brief} not found`);
    }
    if (String(r.id).startsWith('reader-')) errors.push(`${at}: ids starting with "reader-" are reserved for persona readers`);
  }
  if (panel.persona_model != null && !MODELS.includes(panel.persona_model)) errors.push(`panel.yaml: persona_model must be one of ${MODELS.join(', ')}`);
  if (panel.rounds != null && !(Number.isInteger(panel.rounds) && panel.rounds >= 0 && panel.rounds <= 3)) errors.push('panel.yaml: rounds must be 0–3');
  if (panel.chunk_size != null && !(Number.isInteger(panel.chunk_size) && panel.chunk_size >= 1)) errors.push('panel.yaml: chunk_size must be a positive integer');
  return errors;
}

function checkContext(root, base) {
  const a = loadFrom(root, base);
  const errors = [];
  if (!a.exists) errors.push(`${base}/author.md is missing`);
  const d = a.author || {};
  if (!d.name || typeof d.name !== 'string') errors.push('author.md: name is required');
  for (const k of ['genres', 'themes', 'lines', 'books_so_far']) if (d[k] != null && !Array.isArray(d[k])) errors.push(`author.md: ${k} must be a list`);
  if (a.style == null) errors.push('style.md is missing');
  else if (!/^##\s+Banned/im.test(a.style)) errors.push('style.md: needs a "## Banned" section (it may list "_none_")');
  const ids = new Set();
  for (const p of a.personas) {
    if (!p.id || !ID.test(String(p.id))) { errors.push(`personas/${p.file}: frontmatter id must be kebab-case`); continue; }
    if (`${p.id}.md` !== p.file) errors.push(`personas/${p.file}: id "${p.id}" must match the file name`);
    if (!p.name) errors.push(`personas/${p.file}: name is required`);
    if (ids.has(p.id)) errors.push(`personas/${p.file}: duplicate id`);
    ids.add(p.id);
  }
  if (!a.personas.length) errors.push('personas/: at least one audience persona is required');
  errors.push(...checkPanel(a.panel, [path.join(root, base), path.join(root, 'author')]));
  return { ok: errors.length === 0, base, errors, personas: a.personas.map((p) => p.id), reviewers: ((a.panel || {}).reviewers || []).map((r) => r.id) };
}

const PERSONA_CATEGORIES = ['engagement', 'confusion', 'put-down', 'delight', 'dealbreaker'];
const PANEL_DIR = path.join('.sir', 'runs', 'book', 'panel');

// The reader panel for one book, as review specialists for the core's `roster_command`: the
// author's enabled reviewers plus one target reader per persona the book is for. Each brief is
// generated (role + the panel's shared rules [+ the persona]) under .sir/runs/book/panel/.
function roster(root, book) {
  const a = load(root);
  const panel = a.panel || { reviewers: DEFAULT_PANEL.map(({ id, model, on }) => ({ id, enabled: on !== false, model })) };
  const errors = checkPanel(panel, [path.join(root, 'author')]);
  if (errors.length) throw new Error(errors.join('; '));
  const kitDir = path.join(__dirname, '..', 'review', 'specialists', 'panel');
  const common = fs.readFileSync(path.join(kitDir, '_common.md'), 'utf8');
  const chunk = panel.chunk_size || 6;
  const out = [];
  fs.mkdirSync(path.join(root, PANEL_DIR), { recursive: true });
  const write = (id, body) => { const rel = path.join(PANEL_DIR, `${id}.md`); fs.writeFileSync(path.join(root, rel), `${body.trim()}\n\nThe book: \`${book.dir}/\` (${book.spec.title || book.slug}).\n\n${common}`); return rel; };
  for (const r of panel.reviewers || []) {
    if (r.enabled === false) continue;
    const d = DEFAULT_PANEL.find((x) => x.id === r.id);
    const role = d ? fs.readFileSync(path.join(kitDir, `${r.id}.md`), 'utf8') : fs.readFileSync(path.join(root, r.brief), 'utf8');
    out.push({ id: r.id, title: r.title || d.title, categories: r.categories || (d ? d.categories : ['note']), model: r.model || (d ? d.model : 'sonnet'), agent: 'sir-book:panel-reader', chunk_size: r.chunk_size || chunk, proof: 'the passage quoted verbatim with its file and line, what the reader experiences there, and a concrete fix', brief: write(r.id, role) });
  }
  const wanted = Array.isArray(book.spec.personas) && book.spec.personas.length ? book.spec.personas : a.personas.map((p) => p.id);
  const template = fs.readFileSync(path.join(kitDir, '_persona.md'), 'utf8');
  for (const id of wanted) {
    const p = a.personas.find((x) => x.id === id);
    if (!p) throw new Error(`the spec of ${book.slug} names persona "${id}", which is not in author/personas/`);
    const body = frontmatter(fs.readFileSync(path.join(root, 'author', 'personas', p.file), 'utf8')).body.trim();
    const who = [p.age ? `Age ${p.age}.` : null, p.reads.length ? `Reads: ${p.reads.join(', ')}.` : null, body].filter(Boolean).join('\n\n');
    out.push({ id: `reader-${id}`, title: `Target reader: ${p.name}`, categories: PERSONA_CATEGORIES, model: panel.persona_model || PERSONA_MODEL, agent: 'sir-book:panel-reader', chunk_size: chunk, proof: 'the passage quoted verbatim with its file and line, what this reader feels there, and what would have kept them reading', brief: write(`reader-${id}`, template.replace(/\{\{name\}\}/g, p.name).replace('{{persona}}', who)) });
  }
  return out;
}

function walk(d) { return fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)])) : []; }

// Move the approved drafts into author/ (backing up what they replace).
function accept(root) {
  const r = checkContext(root, DRAFT);
  if (!r.ok) throw new Error(`the author draft has problems: ${r.errors.join('; ')}`);
  const src = path.join(root, DRAFT);
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backup = path.join('.sir', 'runs', 'book', `author-backup-${stamp}`);
  const written = [];
  let backedUp = 0;
  for (const f of walk(src)) {
    const rel = path.relative(src, f);
    const dst = path.join(root, 'author', rel);
    if (fs.existsSync(dst)) { fs.mkdirSync(path.dirname(path.join(root, backup, rel)), { recursive: true }); fs.copyFileSync(dst, path.join(root, backup, rel)); backedUp++; }
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.copyFileSync(f, dst);
    written.push(path.join('author', rel));
  }
  fs.rmSync(src, { recursive: true, force: true });
  return { accepted: written.sort(), backup: backedUp ? backup : null };
}

module.exports = { DEFAULT_PANEL, MODELS, DRAFT, PERSONA_CATEGORIES, load, show, checkPanel, checkContext, accept, roster };
