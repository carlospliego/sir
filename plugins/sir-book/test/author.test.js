'use strict';
// Author context (author/), the reader panel (roster, plan, report) and the feasibility gate.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { makeBook } = require('./fixture');

const BOOK = path.join(__dirname, '..', 'kit', 'bin', 'book.js');
const run = (cwd, ...a) => { const r = spawnSync(process.execPath, [BOOK, ...a], { cwd, encoding: 'utf8' }); let json = null; try { json = JSON.parse(r.stdout || 'null'); } catch { /* raw */ } return { code: r.status, json, stdout: r.stdout }; };
const put = (dir, rel, text) => { fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true }); fs.writeFileSync(path.join(dir, rel), text); };
const persona = (id, name) => `---\nid: ${id}\nname: ${name}\nage: 40\nreads: [A, B]\n---\n# ${name}\n\n## Who they are\nReads ${name}-style books at night.\n`;
const DRAFT = '.sir/runs/book/author-draft';

function authorDraft(dir, over = {}) {
  const files = {
    'author.md': '---\nname: Ines Calder\ngenres: [literary]\nthemes: [grief]\nlines: [no sexual violence]\n---\n# Ines\n',
    'style.md': '# Style\n\n## Banned\n- suddenly\n',
    'personas/margaret.md': persona('margaret', 'Margaret'),
    'panel.yaml': 'rounds: 1\nreviewers:\n  - { id: developmental-editor, enabled: true, model: opus }\n',
    ...over,
  };
  for (const [k, v] of Object.entries(files)) if (v != null) put(dir, `${DRAFT}/${k}`, v);
}

test('author context: drafts are checked, accepted only whole, and back up what they replace', () => {
  const dir = makeBook();
  authorDraft(dir, { 'author.md': '---\nname: null\n---\n', 'personas/margaret.md': persona('maggie', 'Margaret'), 'panel.yaml': 'reviewers:\n  - { id: developmental-editor, model: gpt }\n  - { id: historian }\n' });
  const bad = run(dir, 'author-check');
  assert.equal(bad.code, 1);
  const errs = bad.json.errors.join('\n');
  assert.match(errs, /name is required/);
  assert.match(errs, /id "maggie" must match the file name/);
  assert.match(errs, /model must be one of opus, sonnet, haiku, inherit/);
  assert.match(errs, /historian.*needs a title/);
  assert.match(run(dir, 'accept-author').json.error, /the author draft has problems/);
  assert.ok(!fs.existsSync(path.join(dir, 'author/author.md')), 'nothing applied');
  authorDraft(dir, { 'panel.yaml': 'reviewers:\n  - { id: developmental-editor, model: opus }\n  - { id: historian, title: Maritime historian, model: sonnet, brief: author/panel/historian.md }\n', 'panel/historian.md': '# Maritime historian\n\nRead for period detail.\n' });
  assert.equal(run(dir, 'author-check').code, 0, JSON.stringify(run(dir, 'author-check').json));
  put(dir, 'author/style.md', '# old style\n');
  const acc = run(dir, 'accept-author').json;
  assert.ok(acc.accepted.includes('author/personas/margaret.md') && acc.accepted.includes('author/panel/historian.md'));
  assert.equal(fs.readFileSync(path.join(dir, acc.backup, 'style.md'), 'utf8'), '# old style\n');
  assert.ok(!fs.existsSync(path.join(dir, DRAFT)), 'draft consumed');
  const show = run(dir, 'author-show').json;
  assert.equal(show.filled, true);
  assert.deepEqual(show.personas.map((p) => p.id), ['margaret']);
  assert.equal(run(dir, 'author-check', '--live').code, 0);
});

test('panel roster: the author\'s reviewers with their models, custom briefs, one reader per persona the book is for', () => {
  const dir = makeBook({ 'spec.md': '---\ntitle: The Lantern Keeper\ntarget_words: 360\npov: third-limited\ntense: past\npersonas: [sam]\n---\n# x\n' });
  put(dir, 'author/personas/margaret.md', persona('margaret', 'Margaret'));
  put(dir, 'author/personas/sam.md', persona('sam', 'Sam'));
  // No panel.yaml: the default roster.
  let r = run(dir, 'panel', 'roster').json;
  assert.deepEqual(r.map((s) => `${s.id}:${s.model}`), ['developmental-editor:opus', 'line-editor:sonnet', 'copy-editor:haiku', 'genre-specialist:opus', 'sensitivity-reader:opus', 'acquisitions-editor:sonnet', 'reader-sam:sonnet']);
  assert.ok(r.every((s) => s.agent === 'sir-book:panel-reader' && s.chunk_size === 6 && fs.existsSync(path.join(dir, s.brief))));
  const sam = fs.readFileSync(path.join(dir, r.find((s) => s.id === 'reader-sam').brief), 'utf8');
  assert.match(sam, /You are \*\*Sam\*\*/);
  assert.match(sam, /Reads Sam-style books at night/);
  assert.match(sam, /Every note is actionable/, 'shared panel rules appended');
  assert.match(sam, /books\/lantern-keeper\//);
  // The author's panel: one off, one model changed, a custom reviewer, persona model.
  put(dir, 'author/panel.yaml', 'persona_model: haiku\nchunk_size: 2\nreviewers:\n  - { id: developmental-editor, enabled: true, model: sonnet }\n  - { id: copy-editor, enabled: false }\n  - { id: historian, title: Maritime historian, model: opus, brief: author/panel/historian.md }\n');
  put(dir, 'author/panel/historian.md', '# Maritime historian\n\nRead for period detail.\n');
  r = run(dir, 'panel', 'roster').json;
  assert.deepEqual(r.map((s) => `${s.id}:${s.model}:${s.chunk_size}`), ['developmental-editor:sonnet:2', 'historian:opus:2', 'reader-sam:haiku:2']);
  assert.match(fs.readFileSync(path.join(dir, r[1].brief), 'utf8'), /Read for period detail[\s\S]*Every note is actionable/);
  // A persona the spec names but the author never defined is an error.
  put(dir, 'books/lantern-keeper/spec.md', '---\ntitle: T\ntarget_words: 360\npov: third-limited\ntense: past\npersonas: [nobody]\n---\n');
  assert.match(run(dir, 'panel', 'roster').json.error, /persona "nobody", which is not in author\/personas/);
});

test('panel plan and report: critical/high or corroborated notes are revised automatically, the rest go to the author', () => {
  const dir = makeBook();
  const note = (id, severity, specialist, also = [], file = 'books/lantern-keeper/manuscript/ch-02.md') => ({ id, severity, specialist, also_reported_by: also, category: 'pacing', title: `note ${id}`, file, line_range: [3, 3], evidence: 'They buried Petra two days later', impact: 'the reader drifts', fix: 'cut the second paragraph' });
  put(dir, '.sir/runs/review/panel/LATEST-upheld.jsonl', [
    note('P-1', 'high', 'developmental-editor'),
    note('P-2', 'medium', 'line-editor', ['reader-sam']),
    note('P-3', 'medium', 'copy-editor'),
    note('P-4', 'low', 'reader-sam'),
    note('P-9', 'high', 'line-editor', [], 'books/other-book/manuscript/ch-01.md'),
  ].map((x) => JSON.stringify(x)).join('\n') + '\n');
  const plan = run(dir, 'panel', 'plan').json;
  assert.equal(plan.run_panel, true);
  assert.deepEqual(plan.auto_revise.map((n) => n.id), ['P-1', 'P-2']);
  assert.deepEqual(plan.report_only.map((n) => n.id), ['P-3', 'P-4'], 'ranked; other books ignored');
  run(dir, 'loop', 'set', '--json', '{"book": "lantern-keeper", "panel_rounds": 1}');
  assert.equal(run(dir, 'panel', 'plan').json.run_panel, false, 'the panel reads a book once (rounds: 1)');
  const rep = run(dir, 'panel', 'report', '--json', '{"P-1": "CH-010", "P-2": "CH-011"}').json;
  assert.deepEqual([rep.notes, rep.revised, rep.remaining], [4, 2, 2]);
  const md = fs.readFileSync(path.join(dir, rep.report), 'utf8');
  assert.match(md, /## Revised[\s\S]*note P-1.*revision CH-010/);
  assert.match(md, /## Notes for you[\s\S]*### copy-editor[\s\S]*- \[ \] \*\*\[medium\] note P-3\*\*/);
  assert.match(md, /\*Fix:\* cut the second paragraph/);
  assert.match(rep.report, /^books\/lantern-keeper\/feedback\/panel-\d{4}-\d{2}-\d{2}\.md$/);
});

test('accept-spec refuses while the latest spec review has an open feasibility finding for this book', () => {
  const dir = makeBook();
  put(dir, 'books/lantern-keeper/spec.draft.md', fs.readFileSync(path.join(dir, 'books/lantern-keeper/spec.md'), 'utf8'));
  const finding = (file) => JSON.stringify({ id: 'S-1', severity: 'high', category: 'infeasible-content', title: 'Must requires a step-by-step synthesis scene', file, specialist: 'feasibility' }) + '\n';
  put(dir, '.sir/runs/review/spec/LATEST-upheld.jsonl', finding('books/lantern-keeper/spec.draft.md'));
  const r = run(dir, 'accept-spec');
  assert.match(r.json.error, /open feasibility finding.*step-by-step synthesis/);
  assert.ok(fs.existsSync(path.join(dir, 'books/lantern-keeper/spec.draft.md')), 'draft kept');
  put(dir, '.sir/runs/review/spec/LATEST-upheld.jsonl', finding('books/other/spec.draft.md'));
  assert.equal(run(dir, 'accept-spec').json.accepted, 'books/lantern-keeper/spec.md', 'another book\'s finding does not block');
});
