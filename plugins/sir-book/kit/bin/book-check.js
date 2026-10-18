#!/usr/bin/env node
'use strict';
// Mechanical book checks, run by sir as ordinary `checks.*` commands from the book repo root:
// Every command takes [--book <slug>]; a CH-ID finds its own book, otherwise the active book is used.
//   node .sir/kits/book/bin/book-check.js chapter <n|CH-ID> [--synced] [--only a,b] [--json]
//     (--synced: after the bible sync — threads due in this chapter must now be recorded as paid)
//   node .sir/kits/book/bin/book-check.js final [--json]
//   node .sir/kits/book/bin/book-check.js spine | progress | scope <n|CH-ID>
// Exit 0 = no errors (warnings allowed), 1 = errors found, 2 = usage/config problem.
const path = require('path');
const book = require('../lib/book');

const args = process.argv.slice(2);
const flag = (n) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : null; };
const positional = args.filter((a, i) => !a.startsWith('--') && !['--only', '--root', '--book'].includes(args[i - 1]));
const [cmd, ref] = positional;
const root = path.resolve(flag('root') || process.cwd());
const asJson = args.includes('--json');

function report(findings, label) {
  const errors = findings.filter((f) => f.severity === 'error');
  if (asJson) {
    process.stdout.write(JSON.stringify({ scope: label, ok: errors.length === 0, errors: errors.length, warnings: findings.length - errors.length, findings }, null, 2) + '\n');
  } else {
    for (const f of findings) {
      const where = f.chapter != null ? `ch ${f.chapter}${f.line ? `:${f.line}` : ''}` : 'book';
      process.stdout.write(`${f.severity === 'error' ? 'error' : 'warning:'} [${f.check}] ${where} — ${f.message}${f.quote ? `\n    > ${f.quote}` : ''}\n`);
    }
    process.stdout.write(`${label}: ${errors.length} error(s), ${findings.length - errors.length} warning(s)\n`);
  }
  process.exitCode = errors.length ? 1 : 0;
}

function main() {
  if (cmd === 'spine') { spine(); return; }
  const b = book.load(root, book.resolveSlug(root, { book: flag('book'), task: ref }));
  if (cmd === 'chapter') {
    if (!ref) throw new Error('usage: book-check.js chapter <n|CH-ID>');
    const only = flag('only') ? flag('only').split(',') : book.CHAPTER_CHECKS;
    const chs = book.chaptersFor(b, ref);
    if (!chs.length) throw new Error(`${ref} is not a chapter in ${b.dir}/outline.yaml and no task contract names one of its chapter files`);
    report(chs.flatMap((ch) => book.runChapter(b, ch.n, only, { synced: args.includes('--synced') })), chs.length === 1 ? `chapter ${chs[0].n}` : `chapters ${chs.map((x) => x.n).join(', ')}`);
  } else if (cmd === 'final') {
    report(book.runFinal(b), `${b.slug} manuscript`);
  } else if (cmd === 'scope') {
    const chs = ref ? book.chaptersFor(b, ref) : [];
    if (!chs.length) throw new Error(`${ref} is not a chapter in ${b.dir}/outline.yaml and no task contract names one of its chapter files`);
    process.stdout.write(JSON.stringify({ task: ref, chapters: chs.map((x) => x.n), writes: chs.map((x) => book.chapterFile(x)) }) + '\n');
  } else if (cmd === 'progress') {
    process.stdout.write(JSON.stringify(book.progress(b), null, 2) + '\n');
  } else {
    throw new Error('usage: book-check.js chapter <n|CH-ID> | final | spine | progress | scope <n|CH-ID>  [--book <slug>]');
  }
}

// Spine lines after a compaction: the author, the active book and the write loop.
function spine() {
  const fs = require('fs');
  const books = book.listBooks(root);
  const who = book.frontmatter(fs.existsSync(path.join(root, 'author', 'author.md')) ? fs.readFileSync(path.join(root, 'author', 'author.md'), 'utf8') : '').data || {};
  if (!who.name) process.stdout.write('Author: no author context yet — /sir-book:init-author\n');
  if (!books.length) { process.stdout.write('Books: none yet — /sir-book:init-book "<title>"\n'); return; }
  let slug = null;
  try { slug = book.resolveSlug(root, { book: flag('book') }); } catch { /* several books, none active */ }
  if (!slug) { process.stdout.write(`Books (${books.length}): ${books.join(', ')} · none active — book.js use <slug>\n`); return; }
  const p = book.progress(book.load(root, slug));
  const others = books.length > 1 ? ` · ${books.length} books in this repo` : '';
  if (!p.chapters) { process.stdout.write(`Book ${slug}: no outline yet — /sir-book:outline${others}\n`); return; }
  process.stdout.write(`Book ${slug}: ${p.title || '(untitled)'} · ${p.drafted}/${p.chapters} chapters drafted · ${p.words}${p.target_words ? `/${p.target_words}` : ''} words${others}\n`);
  if (p.open_threads.length) process.stdout.write(`  Open threads: ${p.open_threads.slice(0, 8).join(', ')}${p.open_threads.length > 8 ? ' …' : ''}\n`);
  let loop = null;
  try { loop = JSON.parse(fs.readFileSync(path.join(root, '.sir', 'runs', 'book', 'loop.json'), 'utf8')); } catch { /* not running */ }
  if (loop && loop.step && loop.step !== 'done') process.stdout.write(`  /sir-book:write in progress${loop.book ? ` (${loop.book})` : ''}: ${loop.chapter != null ? `chapter ${loop.chapter}, ` : ''}step ${loop.step}${loop.attempts ? `, attempt ${loop.attempts}` : ''} — re-run /sir-book:write to resume\n`);
}

try {
  main();
} catch (e) {
  process.stderr.write(`error: ${e.message}\n`);
  process.exitCode = 2;
}
