'use strict';
// work/todo.md index: parse entries, allocate IDs under a lock, add, mark done, move to done/.
const fs = require('fs');
const path = require('path');

const ENTRY_RE = /^- \[( |x|X)\] `([A-Z][A-Z0-9]{1,9}-\d{2,6})` — (.*?)(?: → \[[^\]]*\]\(([^)]+)\))?\s*$/;

function paths(workDir) {
  return {
    work: workDir,
    todo: path.join(workDir, 'todo.md'),
    tasks: path.join(workDir, 'tasks'),
    done: path.join(workDir, 'done'),
    dropped: path.join(workDir, 'dropped.jsonl'),
  };
}

function parse(text) {
  const entries = [];
  text.split(/\r?\n/).forEach((line, i) => {
    const m = ENTRY_RE.exec(line);
    if (m) entries.push({ line: i, done: m[1] !== ' ', id: m[2], title: m[3].trim(), link: m[4] || null });
  });
  return entries;
}

function read(workDir) {
  const p = paths(workDir).todo;
  return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null;
}

function entryLine({ id, title, link, done = false }) {
  return `- [${done ? 'x' : ' '}] \`${id}\` — ${title}${link ? ` → [${path.basename(link)}](${link})` : ''}`;
}

function numberOf(id) { return parseInt(id.slice(id.lastIndexOf('-') + 1), 10); }

// Highest number used for this prefix anywhere: todo entries, task files, done files, dropped ids.
function maxNumber(workDir, prefix) {
  const p = paths(workDir);
  let max = 0;
  const consider = (id) => {
    if (id.slice(0, id.lastIndexOf('-')) === prefix) max = Math.max(max, numberOf(id));
  };
  const text = read(workDir);
  if (text) parse(text).forEach((e) => consider(e.id));
  for (const dir of [p.tasks, p.done]) {
    if (!fs.existsSync(dir)) continue;
    for (const f of fs.readdirSync(dir)) {
      const m = /^([A-Z][A-Z0-9]{1,9}-\d{2,6})\.md$/.exec(f);
      if (m) consider(m[1]);
    }
  }
  if (fs.existsSync(p.dropped)) for (const l of fs.readFileSync(p.dropped, 'utf8').split('\n')) { try { consider(JSON.parse(l).id); } catch { /* not a record */ } }
  return max;
}

function formatId(prefix, n, digits) {
  return `${prefix}-${String(n).padStart(digits, '0')}`;
}

// Atomic mkdir lock with stale-lock recovery.
function withLock(lockDir, fn, { staleMs = 60000, waitMs = 10000 } = {}) {
  fs.mkdirSync(path.dirname(lockDir), { recursive: true });
  const start = Date.now();
  for (;;) {
    try {
      fs.mkdirSync(lockDir);
      break;
    } catch (e) {
      if (e.code !== 'EEXIST') throw e;
      try {
        if (Date.now() - fs.statSync(lockDir).mtimeMs > staleMs) { fs.rmdirSync(lockDir); continue; }
      } catch { continue; }
      if (Date.now() - start > waitMs) throw new Error(`timed out waiting for lock ${lockDir}`);
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50);
    }
  }
  try { return fn(); } finally { try { fs.rmdirSync(lockDir); } catch { /* already gone */ } }
}

// Insert an entry at the end of the "## Open" section (created if missing).
function insertOpen(text, line) {
  const lines = text.replace(/\s+$/, '').split('\n');
  let open = lines.findIndex((l) => /^##\s+Open\s*$/i.test(l));
  if (open < 0) {
    const firstH2 = lines.findIndex((l) => /^##\s+/.test(l));
    const at = firstH2 < 0 ? lines.length : firstH2;
    lines.splice(at, 0, '## Open', '', '');
    open = at;
  }
  let end = open + 1;
  while (end < lines.length && !/^##\s+/.test(lines[end])) end++;
  let last = end - 1;
  while (last > open && lines[last].trim() === '') last--;
  lines.splice(last + 1, 0, line);
  if (last + 1 === open + 1) lines.splice(open + 1, 0, '');
  return lines.join('\n').replace(/\n{3,}/g, '\n\n') + '\n';
}

// Task ids are the repository's, not a checkout's (5.26.0): features building at once in their own checkouts each
// have their own todo.md, so the next number also comes from a counter every checkout shares (<shared>/ids.json,
// the main checkout's runs dir), and never repeats one any checkout gave out.
function reserveId(shared, prefix, localMax) {
  const file = path.join(shared, 'ids.json');
  return withLock(path.join(shared, 'locks', 'ids.lock'), () => {
    let all = {};
    try { all = JSON.parse(fs.readFileSync(file, 'utf8')) || {}; } catch { all = {}; }
    const n = Math.max(localMax, Number(all[prefix]) || 0) + 1;
    all[prefix] = n;
    fs.writeFileSync(file, JSON.stringify(all) + '\n');
    return n;
  });
}

function addEntry(workDir, { prefix, digits, title, lockDir, withFile = true, shared = null }) {
  const p = paths(workDir);
  if (/[\r\n]/.test(title) || title.trim().length < 3) throw new Error('title must be a single line of at least 3 characters');
  return withLock(lockDir, () => {
    const text = read(workDir);
    if (text == null) throw new Error(`${p.todo} not found — run /sir:init first`);
    const dup = parse(text).find((e) => !e.done && e.title.toLowerCase() === title.trim().toLowerCase());
    if (dup) throw new Error(`an open task with this title already exists: ${dup.id}`);
    const id = formatId(prefix, shared ? reserveId(shared, prefix, maxNumber(workDir, prefix)) : maxNumber(workDir, prefix) + 1, digits);
    const link = withFile ? `tasks/${id}.md` : null;
    fs.writeFileSync(p.todo, insertOpen(text, entryLine({ id, title: title.trim(), link })));
    const after = parse(fs.readFileSync(p.todo, 'utf8')).filter((e) => e.id === id);
    if (after.length !== 1) throw new Error(`ID uniqueness check failed for ${id}`);
    return { id, link };
  });
}

function setLink(workDir, id, link, title) {
  const p = paths(workDir);
  const lines = fs.readFileSync(p.todo, 'utf8').split('\n');
  const i = lines.findIndex((l) => { const m = ENTRY_RE.exec(l); return m && m[2] === id; });
  if (i < 0) throw new Error(`${id} not found in todo.md`);
  const m = ENTRY_RE.exec(lines[i]);
  lines[i] = entryLine({ id, title: title || m[3].trim(), link, done: m[1] !== ' ' });
  fs.writeFileSync(p.todo, lines.join('\n'));
}

// Remove a task that was never started (a mistaken or duplicate one): its entry and contract go,
// and the id is recorded in dropped.jsonl with the reason, so it is never handed out again.
function drop(workDir, id, reason) {
  const p = paths(workDir);
  const text = fs.readFileSync(p.todo, 'utf8');
  const entry = parse(text).find((e) => e.id === id);
  if (!entry) throw new Error(`${id} not found in todo.md`);
  if (entry.done) throw new Error(`${id} is done; archive it instead`);
  const lines = text.split('\n');
  lines.splice(entry.line, 1);
  fs.writeFileSync(p.todo, lines.join('\n'));
  const removed = [];
  for (const ext of ['.md', '.acs.json']) {
    const f = path.join(p.tasks, id + ext);
    if (fs.existsSync(f)) { fs.rmSync(f); removed.push(id + ext); }
  }
  fs.appendFileSync(p.dropped, JSON.stringify({ id, title: entry.title, reason, at: new Date().toISOString() }) + '\n');
  return removed;
}

function markDone(workDir, id, done = true) {
  const p = paths(workDir);
  const lines = fs.readFileSync(p.todo, 'utf8').split('\n');
  const i = lines.findIndex((l) => { const m = ENTRY_RE.exec(l); return m && m[2] === id; });
  if (i < 0) throw new Error(`${id} not found in todo.md`);
  lines[i] = lines[i].replace(/^- \[( |x|X)\]/, done ? '- [x]' : '- [ ]');
  fs.writeFileSync(p.todo, lines.join('\n'));
}

// Move a done task's files into done/, move its entry under "## Done", rewrite its link.
function archive(workDir, id) {
  const p = paths(workDir);
  const text = fs.readFileSync(p.todo, 'utf8');
  const entry = parse(text).find((e) => e.id === id);
  if (!entry) throw new Error(`${id} not found in todo.md`);
  if (!entry.done) throw new Error(`${id} is not marked done`);
  fs.mkdirSync(p.done, { recursive: true });
  const moved = [];
  for (const ext of ['.md', '.acs.json']) {
    const src = path.join(p.tasks, id + ext);
    if (fs.existsSync(src)) { fs.renameSync(src, path.join(p.done, id + ext)); moved.push(id + ext); }
  }
  const lines = text.split('\n');
  lines.splice(entry.line, 1);
  let body = lines.join('\n');
  const newLine = entryLine({ id, title: entry.title, link: moved.includes(id + '.md') ? `done/${id}.md` : entry.link, done: true });
  if (!/^##\s+Done\s*$/im.test(body)) body = body.replace(/\s+$/, '') + '\n\n## Done\n';
  body = body.replace(/^(##\s+Done\s*\n)(\n?)/im, `$1\n${newLine}\n`);
  fs.writeFileSync(p.todo, body.replace(/\n{3,}/g, '\n\n'));
  return moved;
}

module.exports = { ENTRY_RE, paths, parse, read, entryLine, maxNumber, formatId, withLock, insertOpen, addEntry, setLink, drop, markDone, archive };
