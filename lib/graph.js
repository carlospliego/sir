'use strict';
// GAPS.md G28: a code graph, so agents look code up instead of grepping for it. In project A (2026-11-09, 85
// tasks) 44% of a task's tool calls were exploration, almost all by the surveyor (82% of its calls) and the
// implementer (45%), and 72% of file reads hit files that 3 or more tasks read.
//
// What it holds, per source file (JS/TS, Python, Go): its symbols (function, class, method, type, export) with
// lines; its imports, resolved to repo files where they can be; which repo files reference each symbol by name;
// test files linked to the code they import. Plus the repo's frequently read and changed files, from sir's own logs.
//
// Freshness: a cache per checkout keyed by each file's size and mtime. `build` re-parses changed files and saves;
// a query re-parses changed files in memory and never writes, so read-only agents can query it.
// Heuristic by design (regexes, not a compiler): results say where to look, never what is true.
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const VERSION = 1;
const MAX_FILES = 20000;
const MAX_BYTES = 400 * 1024;
const LANG = { '.js': 'js', '.cjs': 'js', '.mjs': 'js', '.jsx': 'js', '.ts': 'js', '.tsx': 'js', '.mts': 'js', '.cts': 'js', '.py': 'py', '.go': 'go' };
const JS_EXT = ['.js', '.ts', '.tsx', '.jsx', '.mjs', '.cjs', '.mts', '.cts'];
const KEYWORDS = new Set(['if', 'for', 'while', 'switch', 'catch', 'function', 'return', 'with', 'else', 'do', 'try', 'new', 'typeof', 'await', 'super', 'constructor']);
const isTest = (f) => /(^|\/)(tests?|__tests__|spec)\//.test(f) || /([._-](test|spec)\.[a-z]+$|^test_[^/]*\.py$|\/test_[^/]*\.py$|_test\.(py|go)$)/.test(f);

function listFiles(root) {
  const r = spawnSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: root, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  if (r.status !== 0) return null;
  return [...new Set(r.stdout.split('\0').filter((f) => f && LANG[path.extname(f)]))].sort().slice(0, MAX_FILES);
}

function parseJs(text) {
  const symbols = [];
  const imports = [];
  const lines = text.split('\n');
  const classes = [];
  lines.forEach((l, i) => {
    const line = i + 1;
    const indent = l.length - l.trimStart().length;
    while (classes.length && indent <= classes[classes.length - 1].indent && l.trim() && !/^\s*[}\])]/.test(l)) classes.pop();
    let m;
    if ((m = /^\s*(?:export\s+)?(?:default\s+)?(?:abstract\s+)?class\s+([A-Za-z_$][\w$]*)/.exec(l))) { symbols.push({ name: m[1], kind: 'class', line }); classes.push({ name: m[1], indent }); }
    else if ((m = /^\s*(?:export\s+)?(?:default\s+)?(?:async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)\s*\(/.exec(l))) symbols.push({ name: m[1], kind: 'function', line });
    else if ((!indent || /^\s*export\b/.test(l)) && (m = /^\s*(?:export\s+)?(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*(?::[^=]+)?=\s*(?:async\s+)?(?:function\b|\([^)]*\)\s*(?::[^=]+)?=>|[A-Za-z_$][\w$]*\s*=>)/.exec(l))) symbols.push({ name: m[1], kind: 'function', line });
    else if ((m = /^\s*(?:export\s+)?(?:declare\s+)?(interface|type|enum)\s+([A-Za-z_$][\w$]*)/.exec(l))) symbols.push({ name: m[2], kind: 'type', line });
    else if ((m = /^\s*(?:module\.)?exports\.([A-Za-z_$][\w$]*)\s*=/.exec(l))) symbols.push({ name: m[1], kind: 'export', line });
    else if (classes.length && (m = /^\s+(?:(?:static|async|get|set|public|private|protected|readonly|override)\s+)*\*?([A-Za-z_$][\w$]*)\s*\([^)]*\)\s*(?::[^{]+)?\{/.exec(l)) && !KEYWORDS.has(m[1])) symbols.push({ name: m[1], kind: 'method', parent: classes[classes.length - 1].name, line });
    const re = /(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*)['"]([^'"]+)['"]/g;
    while ((m = re.exec(l))) imports.push(m[1]);
  });
  const mx = /module\.exports\s*=\s*\{([^}]*)\}/.exec(text);
  if (mx) for (const n of mx[1].split(',').map((s) => s.split(':')[0].trim()).filter((s) => /^[A-Za-z_$][\w$]*$/.test(s))) if (!symbols.some((s) => s.name === n)) symbols.push({ name: n, kind: 'export', line: text.slice(0, mx.index).split('\n').length });
  return { symbols, imports };
}

function parsePy(text) {
  const symbols = [];
  const imports = [];
  const classes = [];
  text.split('\n').forEach((l, i) => {
    const line = i + 1;
    if (!l.trim() || /^\s*#/.test(l)) return;
    const indent = l.length - l.trimStart().length;
    while (classes.length && indent <= classes[classes.length - 1].indent) classes.pop();
    let m;
    if ((m = /^(\s*)class\s+([A-Za-z_]\w*)/.exec(l))) { symbols.push({ name: m[2], kind: 'class', line, ...(classes.length ? { parent: classes[classes.length - 1].name } : {}) }); classes.push({ name: m[2], indent }); }
    else if ((m = /^(\s*)(?:async\s+)?def\s+([A-Za-z_]\w*)/.exec(l))) symbols.push(classes.length ? { name: m[2], kind: 'method', parent: classes[classes.length - 1].name, line } : { name: m[2], kind: 'function', line });
    else if (!indent && (m = /^([A-Z][A-Z0-9_]+)\s*(?::[^=]+)?=/.exec(l))) symbols.push({ name: m[1], kind: 'const', line });
    if ((m = /^\s*import\s+(.+)$/.exec(l))) for (const p of m[1].split(',')) { const n = p.trim().split(/\s+/)[0]; if (/^[\w.]+$/.test(n)) imports.push(n); }
    else if ((m = /^\s*from\s+(\.*[\w.]*)\s+import\s+\(?([^)#]*)/.exec(l))) {
      imports.push(m[1]);
      for (const n of m[2].split(',').map((s) => s.trim().split(/\s+/)[0]).filter((s) => /^\w+$/.test(s))) imports.push(`${m[1]}${m[1].endsWith('.') ? '' : '.'}${n}`);
    }
  });
  return { symbols, imports };
}

function parseGo(text) {
  const symbols = [];
  const imports = [];
  let inImport = false;
  text.split('\n').forEach((l, i) => {
    const line = i + 1;
    let m;
    if ((m = /^func\s+\(\s*\w+\s+\*?(\w+)[^)]*\)\s*(\w+)/.exec(l))) symbols.push({ name: m[2], kind: 'method', parent: m[1], line });
    else if ((m = /^func\s+(\w+)/.exec(l))) symbols.push({ name: m[1], kind: 'function', line });
    else if ((m = /^type\s+(\w+)/.exec(l))) symbols.push({ name: m[1], kind: 'type', line });
    if (/^import\s*\($/.test(l)) inImport = true;
    else if (inImport && /^\)/.test(l)) inImport = false;
    else if ((m = (inImport ? /^\s*(?:\w+\s+)?"([^"]+)"/ : /^import\s+(?:\w+\s+)?"([^"]+)"/).exec(l))) imports.push(m[1]);
  });
  return { symbols, imports };
}

function tokensOf(text) {
  const s = new Set();
  const re = /[A-Za-z_$][\w$]{2,}/g;
  let m;
  while ((m = re.exec(text))) s.add(m[0]);
  return [...s];
}

function parseFile(abs, rel) {
  const lang = LANG[path.extname(rel)];
  const text = fs.readFileSync(abs, 'utf8');
  const p = lang === 'py' ? parsePy(text) : lang === 'go' ? parseGo(text) : parseJs(text);
  return { lang, ...p, tokens: tokensOf(text) };
}

function cacheFile(runsDir, root) {
  const wt = /[/\\]\.claude[/\\]worktrees[/\\]([^/\\]+)$/.exec(root);
  return path.join(runsDir, 'graph', `${wt ? `wt-${wt[1].replace(/[^\w.-]/g, '_')}` : 'main'}.json`);
}

// Parse what changed since the cache: { graph, parsed, path }. Writes only when save is true.
function refresh(root, runsDir, { save = false } = {}) {
  const file = cacheFile(runsDir, root);
  let cache = null;
  try { cache = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { /* none */ }
  if (!cache || cache.version !== VERSION || cache.root !== root) cache = { version: VERSION, root, files: {} };
  const list = listFiles(root);
  if (!list) return { error: `not a git checkout: ${root}` };
  const files = {};
  let parsed = 0;
  for (const rel of list) {
    const abs = path.join(root, rel);
    let st;
    try { st = fs.statSync(abs); } catch { continue; }
    if (!st.isFile() || st.size > MAX_BYTES) continue;
    const key = `${st.size}:${Math.floor(st.mtimeMs)}`;
    const old = cache.files[rel];
    if (old && old.key === key) { files[rel] = old; continue; }
    try { files[rel] = { key, ...parseFile(abs, rel) }; parsed++; } catch { /* unreadable */ }
  }
  const graph = { version: VERSION, root, built: new Date().toISOString(), files };
  if (save) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(graph)); }
  return { graph, parsed, path: file };
}

// Python dotted modules → files, from the repo root and from a src/ root.
function pyModules(files) {
  const m = new Map();
  for (const f of Object.keys(files)) {
    if (!f.endsWith('.py')) continue;
    for (const base of ['', 'src/']) {
      if (base && !f.startsWith(base)) continue;
      const mod = f.slice(base.length).replace(/\.py$/, '').replace(/\/__init__$/, '').split('/').join('.');
      if (!m.has(mod)) m.set(mod, f);
    }
  }
  return m;
}

function resolveImport(spec, from, files, mods) {
  const lang = files[from].lang;
  if (lang === 'js') {
    if (!spec.startsWith('.')) return null;
    const base = path.posix.normalize(path.posix.join(path.posix.dirname(from), spec));
    for (const c of [base, ...JS_EXT.map((e) => base + e), ...JS_EXT.map((e) => `${base}/index${e}`), base.replace(/\.js$/, '.ts')]) if (files[c]) return c;
    return null;
  }
  if (lang === 'py') {
    let mod = spec;
    if (spec.startsWith('.')) {
      const dots = /^\.+/.exec(spec)[0].length;
      const pkg = path.posix.dirname(from).split('/').filter(Boolean);
      const up = pkg.slice(0, Math.max(0, pkg.length - (dots - 1)));
      mod = [...up, ...spec.slice(dots).split('.').filter(Boolean)].join('.');
      for (const base of ['', 'src.']) if (base && mod.startsWith(base)) mod = mod.slice(base.length);
    }
    return mods.get(mod) || null;
  }
  return null;
}

// The derived view: resolved imports, importers, references and tests. Computed per query, from the cache.
function view(graph) {
  const { files } = graph;
  const mods = pyModules(files);
  const defs = new Map();
  for (const [f, d] of Object.entries(files)) for (const s of d.symbols) { if (!defs.has(s.name)) defs.set(s.name, []); defs.get(s.name).push({ ...s, file: f }); }
  const importsOf = {};
  const importedBy = {};
  for (const [f, d] of Object.entries(files)) {
    const res = new Set();
    const ext = new Set();
    for (const spec of d.imports) { const r = resolveImport(spec, f, files, mods); if (r && r !== f) res.add(r); else if (!r && !spec.startsWith('.')) ext.add(spec.split('.')[0]); }
    importsOf[f] = { files: [...res].sort(), external: [...ext].sort() };
    for (const r of res) (importedBy[r] = importedBy[r] || new Set()).add(f);
  }
  return { files, defs, importsOf, importedBy };
}

function refsOf(v, name, exclude = new Set()) {
  const out = [];
  for (const [f, d] of Object.entries(v.files)) if (!exclude.has(f) && d.tokens.includes(name)) out.push(f);
  return out.sort();
}

function find(v, term, { limit = 20 } = {}) {
  const exact = v.defs.get(term) || [];
  let hits = exact;
  if (!hits.length) {
    const lo = term.toLowerCase();
    hits = [];
    for (const [n, ds] of v.defs) if (n.toLowerCase() === lo || n.toLowerCase().includes(lo)) hits.push(...ds);
  }
  hits = hits.slice(0, limit);
  const names = [...new Set(hits.map((h) => h.name))].slice(0, 5);
  const refs = {};
  for (const n of names) { const r = refsOf(v, n, new Set(hits.filter((h) => h.name === n).map((h) => h.file))); refs[n] = { count: r.length, files: r.slice(0, limit), tests: r.filter(isTest).slice(0, limit) }; }
  return { term, match: exact.length ? 'exact' : hits.length ? 'partial' : 'none', definitions: hits.map(({ name, kind, parent, file, line }) => ({ name, kind, ...(parent ? { parent } : {}), file, line })), references: refs };
}

function fileInfo(v, rel) {
  const d = v.files[rel];
  if (!d) return { file: rel, known: false };
  const by = [...(v.importedBy[rel] || [])].sort();
  const stem = path.basename(rel).replace(/\.[^.]+$/, '');
  const tests = [...new Set([...by.filter(isTest), ...Object.keys(v.files).filter((f) => isTest(f) && path.basename(f).includes(stem) && f !== rel)])].sort();
  return { file: rel, known: true, lang: d.lang, symbols: d.symbols, imports: v.importsOf[rel], imported_by: by, tests };
}

// Frequently read and changed files, from the main checkout's gate log (Read calls) and receipts.
function hot(runsDir, root, { limit = 15 } = {}) {
  const reads = new Map();
  const changes = new Map();
  const relOf = (p) => {
    if (!p) return null;
    let rel = path.isAbsolute(p) ? path.relative(root, p) : p;
    rel = rel.replace(/^\.claude\/worktrees\/[^/]+\//, '');
    if (!rel || rel.startsWith('..') || /^(\.sir|work|\.git)\//.test(rel)) return null;
    return rel;
  };
  for (const f of ['policy-decisions.jsonl.1', 'policy-decisions.jsonl']) {
    let text = '';
    try { text = fs.readFileSync(path.join(runsDir, f), 'utf8'); } catch { continue; }
    for (const l of text.split('\n')) {
      if (!l.includes('"Read"')) continue;
      let r; try { r = JSON.parse(l); } catch { continue; }
      if (r.tool !== 'Read') continue;
      const m = /file_path=(\S+)/.exec(String(r.input || ''));
      const rel = relOf(m && m[1]);
      if (rel) reads.set(rel, (reads.get(rel) || 0) + 1);
    }
  }
  let receipts = [];
  try { receipts = fs.readdirSync(path.join(runsDir, 'receipts')).filter((f) => f.endsWith('.json')); } catch { /* none */ }
  for (const f of receipts) {
    let r; try { r = JSON.parse(fs.readFileSync(path.join(runsDir, 'receipts', f), 'utf8')); } catch { continue; }
    for (const c of r.files_changed || []) { const rel = relOf(typeof c === 'string' ? c : c && (c.path || c.file)); if (rel) changes.set(rel, (changes.get(rel) || 0) + 1); }
  }
  const all = new Set([...reads.keys(), ...changes.keys()]);
  const rows = [...all].map((file) => ({ file, tasks_changed: changes.get(file) || 0, reads: reads.get(file) || 0 }))
    .filter((r) => fs.existsSync(path.join(root, r.file)));
  rows.sort((a, b) => b.tasks_changed - a.tasks_changed || b.reads - a.reads || a.file.localeCompare(b.file));
  return rows.slice(0, limit);
}

function stats(graph) {
  const fs_ = Object.values(graph.files);
  return { files: fs_.length, symbols: fs_.reduce((n, d) => n + d.symbols.length, 0) };
}

module.exports = { refresh, view, find, fileInfo, hot, stats, isTest, parseJs, parsePy, parseGo, cacheFile, VERSION };
