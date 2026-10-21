'use strict';
// Kit contract: the book kit, vendored into a repo, drives the real sir core (init, policy, scope,
// checks). Uses the core from this monorepo — at runtime the two plugins never read each other's files.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const CORE = path.join(__dirname, '..', '..', 'sir');
const { mkRepo, cli, git } = require(path.join(CORE, 'test', 'helpers'));
const policy = require(path.join(CORE, 'lib', 'policy'));
const KIT = path.join(__dirname, '..', 'kit');

const { spawnSync } = require('child_process');
const B = 'books/salt-road';

// An author repo with one book (salt-road), created the way /sir-book:init-book does.
function bookRepo() {
  const dir = mkRepo({ 'README.md': '# Ana Reyes\n' }, { name: 'ana-reyes' });
  assert.equal(cli(dir, ['kit', 'add', KIT]).json.added, 'book');
  const r = cli(dir, ['init', 'apply', '--kit', 'book', '--json', '{}']);
  assert.equal(r.code, 0, r.stdout);
  assert.equal(bookCli(dir, 'new', '--title', 'Salt Road').book, 'salt-road');
  return dir;
}

function bookCli(dir, ...a) { return JSON.parse(spawnSync(process.execPath, [path.join(dir, '.sir/kits/book/bin/book.js'), ...a], { cwd: dir, encoding: 'utf8' }).stdout); }

test('init with the book kit: config, prefix, checks, scaffold, lessons, env.json', () => {
  const dir = bookRepo();
  const cfg = cli(dir, ['config', 'show']).json.config;
  assert.equal(cfg.kit, 'book');
  assert.equal(cfg.project.prefix, 'CH');
  assert.match(cfg.checks.chapter, /book-check\.js chapter \{task\}/);
  for (const f of ['author/author.md', 'author/style.md', 'author/panel.yaml', 'author/personas/.gitkeep', 'CLAUDE.md', 'work/todo.md',
    `${B}/spec.draft.md`, `${B}/outline.yaml`, `${B}/bible/characters.yaml`, `${B}/bible/threads.yaml`, `${B}/bible/style.md`, `${B}/summaries/.gitkeep`, `${B}/manuscript/.gitkeep`, `${B}/feedback/.gitkeep`]) {
    assert.ok(fs.existsSync(path.join(dir, f)), f);
  }
  assert.match(fs.readFileSync(path.join(dir, `${B}/spec.draft.md`), 'utf8'), /^title: "Salt Road"$/m);
  assert.match(fs.readFileSync(path.join(dir, 'CLAUDE.md'), 'utf8'), /^# ana-reyes/);
  assert.match(fs.readFileSync(path.join(dir, '.sir/lessons.md'), 'utf8'), /## books\/\*\*/);
  assert.ok(fs.existsSync(path.join(dir, '.sir/runs/env.json')));
  assert.equal(cli(dir, ['init', 'verify']).code, 0);
  assert.deepEqual(cli(dir, ['review', 'profiles']).json.profiles, ['act', 'chapter', 'continuity', 'manuscript', 'outline', 'panel', 'spec']);
  const spine = cli(dir, ['spine']).stdout;
  assert.match(spine, /kit book/);
  assert.match(spine, /\/sir-book:write/);
  // Re-running init keeps everything (never overwrites).
  fs.writeFileSync(path.join(dir, 'author/author.md'), '# mine\n');
  cli(dir, ['init', 'apply', '--kit', 'book', '--json', '{}']);
  assert.equal(fs.readFileSync(path.join(dir, 'author/author.md'), 'utf8'), '# mine\n');
  assert.match(bookCli(dir, 'new', '--title', 'Salt Road').error, /already exists/);
});

test('policy: the spec is the author\'s; the drafter writes only its own chapter; continuity reader is read-only', () => {
  const dir = bookRepo();
  const ev = (toolName, rel, agentType) => policy.evaluate({ toolName, toolInput: { file_path: path.join(dir, rel) }, cwd: dir, agentType });
  assert.equal(ev('Edit', `${B}/spec.md`).decision, 'deny');
  assert.equal(ev('Write', `${B}/spec.md`, 'sir-book:drafter').decision, 'deny');
  assert.equal(ev('Read', `${B}/spec.md`, 'sir-book:drafter').decision, 'none', 'everyone may read the spec');
  assert.equal(ev('Write', `${B}/spec.draft.md`).decision, 'none', 'the spec skill drafts beside it');
  assert.equal(ev('Write', 'author/style.md').decision, 'deny', 'the author context is the author\'s');
  assert.equal(ev('Read', 'author/style.md', 'sir-book:drafter').decision, 'none');
  // Outline with two chapters → two contracts; the drafter is scoped to the active one.
  fs.writeFileSync(path.join(dir, `${B}/outline.yaml`), 'title: T\nchapters:\n  - { n: 1, task: CH-001, title: One, words: [100, 200], beats: [a] }\n  - { n: 2, task: CH-002, title: Two, words: [100, 200], beats: [b] }\n');
  for (const t of ['Chapter 1: One', 'Chapter 2: Two']) cli(dir, ['task', 'add', '--title', t]);
  cli(dir, ['task', 'active', 'CH-002']);
  assert.deepEqual(cli(dir, ['kit', 'scope', 'CH-002']).json.writes, [`${B}/manuscript/ch-02.md`]);
  assert.equal(ev('Write', `${B}/manuscript/ch-02.md`, 'sir-book:drafter').decision, 'none');
  const other = ev('Write', `${B}/manuscript/ch-01.md`, 'sir-book:drafter');
  assert.equal(other.decision, 'deny');
  assert.match(other.reason, /may only write books\/salt-road\/manuscript\/ch-02\.md/);
  assert.equal(ev('Write', `${B}/bible/characters.yaml`, 'sir-book:drafter').decision, 'deny');
  assert.equal(ev('Edit', `${B}/bible/characters.yaml`, 'sir-book:bible-keeper').decision, 'none');
  assert.equal(ev('Edit', 'series/tides/bible/characters.yaml', 'sir-book:bible-keeper').decision, 'none');
  assert.equal(ev('Edit', `${B}/manuscript/ch-02.md`, 'sir-book:bible-keeper').decision, 'deny');
  assert.equal(ev('Write', `${B}/summaries/ch-02.md`, 'sir-book:summarizer').decision, 'none');
  assert.equal(ev('Write', `${B}/summaries/ch-02.md`, 'sir-book:continuity-reader').decision, 'deny');
});

test('checks run the kit\'s chapter check with the task id; verify judges by quote; branch isolation + checkpoint', () => {
  const dir = bookRepo();
  fs.writeFileSync(path.join(dir, `${B}/outline.yaml`), 'title: T\nchapters:\n  - { n: 1, task: CH-001, title: One, words: [3, 50], beats: [a] }\n');
  cli(dir, ['task', 'add', '--title', 'Chapter 1: One']);
  fs.writeFileSync(path.join(dir, `${B}/manuscript/ch-01.md`), '# Chapter 1\n\nThe tide came in over the salt road at dusk.\n');
  const r = cli(dir, ['checks', 'run', 'all', '--task', 'CH-001']).json;
  assert.deepEqual(r.results.map((x) => [x.name, x.result]), [['chapter', 'pass']]);
  assert.equal(cli(dir, ['kit', 'gate', 'final']).json.review.join(','), 'manuscript,continuity');
  assert.equal(cli(dir, ['kit', 'show']).json.verify.judge, 'quote');
  assert.equal(cli(dir, ['git', 'work-branch', '--name', 'book/salt-road']).json.branch, 'book/salt-road');
  assert.equal(cli(dir, ['git', 'checkpoint', 'CH-001', '--message', 'Chapter 1 drafted']).json.committed, true);
  assert.match(git(dir, 'log', '-1', '--format=%s'), /^checkpoint\(CH-001\): Chapter 1 drafted$/);
});

test('task import + book contracts: every chapter becomes a lint-clean contract chained to the previous one', () => {
  const dir = bookRepo();
  const { FILES } = require('./fixture');
  for (const [rel, body] of Object.entries(FILES)) { if (!rel.startsWith('manuscript/')) { const p = path.join(dir, B, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, body.replace(/task: LK-00\d, /g, '')); } }
  const book = (...a) => bookCli(dir, ...a);
  const { contracts } = book('contracts');
  const imp = cli(dir, ['task', 'import', '--json', JSON.stringify({ tasks: contracts })]).json;
  assert.equal(imp.ok, true, JSON.stringify(imp));
  assert.deepEqual(imp.map, { 'ch-1': 'CH-001', 'ch-2': 'CH-002', 'ch-3': 'CH-003' });
  for (const id of ['CH-001', 'CH-002', 'CH-003']) assert.deepEqual(cli(dir, ['task', 'validate', id]).json.errors, [], id);
  assert.deepEqual(cli(dir, ['task', 'show', 'CH-002']).json.parsed.depends_on, ['CH-001']);
  const c3 = fs.readFileSync(path.join(dir, 'work/tasks/CH-003.md'), 'utf8');
  assert.match(c3, /- enumerate: `node \.sir\/kits\/book\/bin\/book-check\.js chapter 3 --book salt-road`/);
  book('set-tasks', '--json', JSON.stringify(imp.map));
  assert.equal(cli(dir, ['task', 'import', '--json', JSON.stringify({ tasks: contracts })]).json.existing.length, 3, 'idempotent by title');
  assert.deepEqual(book('contracts').contracts, []);
  // Chapter 2 is blocked until chapter 1 is done.
  const next = cli(dir, ['task', 'next', '3']).json;
  assert.deepEqual(next.pick, ['CH-001']);
  assert.deepEqual(next.blocked.map((b) => b.id), ['CH-002', 'CH-003']);
});

test('two books in one author repo: tasks, checks, scope, policy and loop state resolve to the right book', () => {
  const dir = bookRepo();
  const { FILES } = require('./fixture');
  const put = (slug, files) => { for (const [rel, body] of Object.entries(files)) { const p = path.join(dir, 'books', slug, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, body); } };
  // Book 1 (salt-road) is the fixture with no task ids yet; book 2 is a second copy with its own name list.
  put('salt-road', Object.fromEntries(Object.entries(FILES).map(([k, v]) => [k, v.replace(/task: LK-00\d, /g, '')])));
  assert.equal(bookCli(dir, 'new', '--title', 'The Second Tide').book, 'the-second-tide');
  put('the-second-tide', Object.fromEntries(Object.entries(FILES).map(([k, v]) => [k, v.replace(/task: LK-00\d, /g, '')])));
  assert.equal(bookCli(dir, 'books').active, 'the-second-tide', 'a new book becomes active');
  // Import both books' contracts: ids are global (CH-001..CH-006) and each outline records its own.
  for (const slug of ['salt-road', 'the-second-tide']) {
    const { contracts } = bookCli(dir, 'contracts', '--book', slug);
    const imp = cli(dir, ['task', 'import', '--json', JSON.stringify({ tasks: contracts.map((c) => ({ ...c, title: `${slug}: ${c.title}` })) })]).json;
    assert.equal(imp.ok, true, JSON.stringify(imp));
    bookCli(dir, 'set-tasks', '--book', slug, '--json', JSON.stringify(imp.map));
  }
  assert.match(fs.readFileSync(path.join(dir, 'books/the-second-tide/outline.yaml'), 'utf8'), /task: CH-004/);
  // A task id finds its own book whatever the active book is.
  bookCli(dir, 'use', 'salt-road');
  assert.deepEqual(cli(dir, ['kit', 'scope', 'CH-005']).json.writes, ['books/the-second-tide/manuscript/ch-02.md']);
  assert.deepEqual(cli(dir, ['kit', 'scope', 'CH-002']).json.writes, ['books/salt-road/manuscript/ch-02.md']);
  // A defect in book 2 fails only book 2's chapter check.
  const ch = path.join(dir, 'books/the-second-tide/manuscript/ch-02.md');
  fs.writeFileSync(ch, fs.readFileSync(ch, 'utf8').replace('stood beside Mara at', 'stood beside Marra at'));
  const checks = (t) => cli(dir, ['checks', 'run', 'chapter', '--task', t]).json.results[0].result;
  assert.equal(checks('CH-002'), 'pass');
  assert.equal(checks('CH-005'), 'fail');
  // The drafter of book 2's chapter may not touch book 1.
  cli(dir, ['task', 'active', 'CH-005']);
  const ev = (rel) => policy.evaluate({ toolName: 'Write', toolInput: { file_path: path.join(dir, rel) }, cwd: dir, agentType: 'sir-book:drafter' }).decision;
  assert.equal(ev('books/the-second-tide/manuscript/ch-02.md'), 'none');
  assert.equal(ev('books/salt-road/manuscript/ch-02.md'), 'deny');
  assert.equal(ev('books/salt-road/spec.md'), 'deny');
  // Several books and no active one: commands ask which.
  fs.rmSync(path.join(dir, '.sir/runs/book/active.json'));
  assert.match(bookCli(dir, 'receipt').error, /several books.*--book/);
  assert.equal(bookCli(dir, 'receipt', '--book', 'salt-road').book, 'salt-road');
  // The loop is tagged with its book; starting the other book archives it and its gates do not leak.
  bookCli(dir, 'loop', 'set', '--book', 'salt-road', '--json', JSON.stringify({ book: 'salt-road', step: 'chapter', gates: { 'act-1': 'passed' } }));
  assert.deepEqual(bookCli(dir, 'acts-pending', '--book', 'salt-road').pending.map((a) => a.act), [2]);
  assert.deepEqual(bookCli(dir, 'acts-pending', '--book', 'the-second-tide').pending.map((a) => a.act), [1, 2]);
  bookCli(dir, 'loop', 'set', '--json', JSON.stringify({ book: 'the-second-tide', step: 'start' }));
  assert.deepEqual(bookCli(dir, 'loop', 'get').gates, {});
  assert.ok(fs.readdirSync(path.join(dir, '.sir/runs/book')).some((f) => /^loop-salt-road-\d+\.json$/.test(f)));
});

test('the author style applies to every book; a book adds its own banned phrases', () => {
  const book = require('../kit/lib/book');
  const { makeBook } = require('./fixture');
  const dir = makeBook({ 'author/style.md': '# Author style\n\n## Banned\n- in the blink of an eye\n', 'bible/style.md': '# Book\n\n## Banned\n- suddenly\n' });
  const b = book.load(dir);
  assert.deepEqual(book.bannedPhrases(b.style), ['in the blink of an eye', 'suddenly']);
  const ch = path.join(dir, 'books/lantern-keeper/manuscript/ch-02.md');
  fs.writeFileSync(ch, fs.readFileSync(ch, 'utf8').replace('Afterwards he walked her home.', 'In the blink of an eye he walked her home.'));
  const f = book.runChapter(book.load(dir), 2, ['banned']);
  assert.equal(f.length, 1);
  assert.match(f[0].message, /in the blink of an eye/);
});

test('the core runs the book kit\'s reader panel: roster from author/, a model per reviewer, the panel reader agent', () => {
  const dir = bookRepo();
  fs.writeFileSync(path.join(dir, 'author/personas/margaret.md'), '---\nid: margaret\nname: Margaret\nage: 58\nreads: [Strout]\n---\n# Margaret\n');
  fs.writeFileSync(path.join(dir, `${B}/manuscript/ch-01.md`), '# Chapter 1\n\nThe tide came in over the salt road.\n');
  const r = cli(dir, ['review', 'init', 'panel', '--paths', `${B}/manuscript`]).json;
  assert.ok(r.run_id, JSON.stringify(r));
  assert.deepEqual(r.specialists.map((s) => [s.id, s.model, s.agent]), [
    ['developmental-editor', 'opus', 'sir-book:panel-reader'], ['line-editor', 'opus', 'sir-book:panel-reader'], ['reader-margaret', 'opus', 'sir-book:panel-reader']]);
  assert.ok(r.specialists.every((s) => s.chunk_size === 6 && fs.existsSync(s.brief)));
  const ev = (rel) => policy.evaluate({ toolName: 'Write', toolInput: { file_path: path.join(dir, rel) }, cwd: dir, agentType: 'sir-book:panel-reader' }).decision;
  assert.equal(ev(`${B}/manuscript/ch-01.md`), 'deny', 'panel readers are read-only');
});

test('policy: while the write loop runs, the orchestrator writes only loop state; gate runners and agents do the work', () => {
  const dir = bookRepo();
  const ev = (toolName, input, agentType) => policy.evaluate({ toolName, toolInput: input, cwd: dir, agentType });
  bookCli(dir, 'loop', 'set', '--json', JSON.stringify({ book: 'salt-road', step: 'act-gate', chapter: 4 }));
  assert.equal(ev('Edit', { file_path: path.join(dir, `${B}/outline.yaml`) }).decision, 'deny', 'the orchestrator never repairs the outline');
  assert.equal(ev('Bash', { command: `sed -i '' 's/14 March/21 March/' ${B}/outline.yaml` }).decision, 'deny');
  assert.equal(ev('Bash', { command: 'rm work/tasks/CH-013.md' }).decision, 'deny');
  assert.equal(ev('Bash', { command: `python3 - <<'EOF'\nopen('${B}/outline.yaml','w').write('')\nEOF` }).decision, 'deny');
  assert.equal(ev('Bash', { command: 'node .sir/kits/book/bin/book.js loop set --json \'{"step": "chapter"}\'' }).decision, 'none', 'loop state through the kit CLI');
  assert.equal(ev('Edit', { file_path: path.join(dir, `${B}/outline.yaml`) }, 'sir-book:gate-runner').decision, 'none', 'a gate runner fixes the outline');
  bookCli(dir, 'loop', 'set', '--json', JSON.stringify({ step: 'awaiting-author' }));
  assert.equal(ev('Edit', { file_path: path.join(dir, `${B}/outline.yaml`) }).decision, 'none', 'idle loop: the author\'s session edits freely');
});

test('continuity pass: every category the profile gives a specialist is one its brief owns (retellings and dangling setups included)', () => {
  const yaml = require(path.join(KIT, 'lib', 'yaml'));
  const prof = yaml.parse(fs.readFileSync(path.join(KIT, 'review/profiles/continuity.yaml'), 'utf8'));
  const cont = prof.specialists.find((s) => s.id === 'continuity');
  for (const c of ['retelling-drift', 'dangling-setup']) assert.ok(cont.categories.includes(c), c);
  for (const s of prof.specialists) {
    const brief = fs.readFileSync(path.join(KIT, `review/specialists/continuity/${s.id}.md`), 'utf8');
    const owned = /Categories you own: (.*)/.exec(brief)[1];
    for (const c of s.categories) assert.ok(owned.includes(`\`${c}\``), `${s.id} brief owns ${c}`);
  }
  assert.match(fs.readFileSync(path.join(KIT, 'review/specialists/continuity/continuity.md'), 'utf8'), /"events": \[.*"where".*"when".*"who"/s, 'the ledger records where, when and who of each event');
});

test('continuity pass: every upheld finding is revised (low included) but only medium and up force a re-read; medium ones get three validators', () => {
  // An upheld low (24 vs 25 years) left as an author note stays in the finished book; but if lows forced a
  // whole re-read, every fresh read finds another and the gate never converges within its repair cap.
  const yaml = require(path.join(KIT, 'lib', 'yaml'));
  const prof = yaml.parse(fs.readFileSync(path.join(KIT, 'review/profiles/continuity.yaml'), 'utf8'));
  assert.deepEqual(prof.block_on, ['critical', 'high', 'medium']);
  assert.deepEqual(prof.revise_on, ['critical', 'high', 'medium', 'low']);
  assert.equal(prof.validators.medium, 3);
});

test('continuity proof standard: a difference the text leaves unexplained is a break, whatever reason a reader could invent', () => {
  // Validators rejected real contradictions with reasons the book never gives ("a round figure", "another night").
  const yaml = require(path.join(KIT, 'lib', 'yaml'));
  for (const id of ['continuity', 'chapter']) {
    const prof = yaml.parse(fs.readFileSync(path.join(KIT, `review/profiles/${id}.yaml`), 'utf8'));
    const proof = prof.specialists.find((s) => s.id === 'continuity').proof;
    assert.match(proof, /careful reader .* which is right/, id);
    assert.match(proof, /Rejected only when a line in the book settles it/, id);
  }
});

test('revision tasks: the AC is that the reader can no longer infer the break, not that the cited words are gone', () => {
  // A revision renamed "old Petra Lunn" to "an old woman" on the same step, still alive.
  const g = fs.readFileSync(path.join(__dirname, '..', 'agents', 'gate-runner.md'), 'utf8');
  assert.match(g, /an unnamed or renamed stand-in .* keeps the break/);
});

test('drafter: running long is never repaired by cutting what the story needs', () => {
  const d = fs.readFileSync(path.join(__dirname, '..', 'agents', 'drafter.md'), 'utf8');
  assert.match(d, /never cut a beat or a scene the story needs to fit the count/);
});

test('models: the book routes its writers to implement and its readers to check, so models.implement reaches the drafter and check effort reaches every reader', () => {
  const dir = bookRepo();
  fs.writeFileSync(path.join(dir, '.sir', 'config.yaml'), fs.readFileSync(path.join(dir, '.sir', 'config.yaml'), 'utf8') + 'models:\n  implement: opus\n  check: sonnet\n  orchestrate: inherit\neffort:\n  implement: high\n  check: max\n');
  const r = cli(dir, ['models', 'route']).json;
  const a = r.agents;
  assert.equal(a['sir-book:drafter'], 'opus');
  // Bible and summaries are bookkeeping, not prose: they follow the orchestrate tier, not the writer's.
  assert.equal(a['sir-book:bible-keeper'], null);
  assert.equal(a['sir-book:summarizer'], null);
  assert.equal(a['sir-book:continuity-reader'], 'sonnet');
  assert.deepEqual([r.effort['sir-book:drafter'], r.effort['sir-book:continuity-reader'], r.effort['sir-book:panel-reader'], r.effort['sir:review-validator']], ['high', 'max', 'max', 'max']);
  assert.equal(a['sir-book:gate-runner'], null);
  assert.equal(a['sir:review-validator'], 'sonnet');
  // Review specialists judge the chapters too (a shakedown's chapter reviews ran on the drafter's fable).
  assert.equal(a['sir:review-specialist'], 'sonnet');
  assert.equal(r.effort['sir:review-specialist'], 'max');
  // Panel readers get the check effort; each persona keeps its own model (a roster entry's model wins).
  assert.equal(a['sir-book:panel-reader'], 'sonnet');
  assert.match(fs.readFileSync(path.join(__dirname, '..', '..', 'sir', 'skills', 'review', 'SKILL.md'), 'utf8'), /A roster entry with its own `model`.*runs on that model instead/);
});

test('book conventions: every spawn passes the model and effort sir models route gives that agent', () => {
  const c = fs.readFileSync(path.join(__dirname, '..', 'skills', '_shared', 'conventions.md'), 'utf8');
  assert.match(c, /sir models route/);
  assert.match(c, /`effort`/);
});

test('write: the author\'s approval compiles the book, and a resume at awaiting-author takes the message as the answer', () => {
  // book-e2e-long rerun 3: the skill said "approve → suggest /sir-book:compile"; 14 compacted resumes re-asked instead.
  const w = fs.readFileSync(path.join(__dirname, '..', 'skills', 'write', 'SKILL.md'), 'utf8');
  assert.match(w, /\*approve\* → run `\/sir-book:compile`/);
  assert.doesNotMatch(w, /\*approve\* → suggest/);
  assert.match(w, /`awaiting-author`.*the question was already asked/);
});

test('continuity pass: separate in-order readers for knowledge, time and objects, each reading the whole book', () => {
  // One reader checking everything missed most of the breaks later rounds caught (evals-live/continuity-recall-real).
  const yaml = require(path.join(KIT, 'lib', 'yaml'));
  const prof = yaml.parse(fs.readFileSync(path.join(KIT, 'review/profiles/continuity.yaml'), 'utf8'));
  const by = Object.fromEntries(prof.specialists.map((s) => [s.id, s]));
  assert.deepEqual(Object.keys(by), ['continuity', 'timeline', 'objects', 'seams']);
  assert.ok(by.timeline.categories.includes('timeline-slip') && !by.continuity.categories.includes('timeline-slip'));
  assert.ok(by.objects.categories.includes('object-continuity') && by.objects.categories.includes('location-jump'));
  for (const id of ['continuity', 'timeline', 'objects']) {
    assert.equal(by[id].chunk_size, 2, `${id} reads in order, two chapters at a time (four missed more)`);
    assert.match(by[id].proof, /Rejected only when a line in the book settles it/, id);
    assert.deepEqual(prof.lite.includes(id), true, `${id} runs in lite mode too`);
  }
  const t = fs.readFileSync(path.join(KIT, 'review/specialists/continuity/timeline.md'), 'utf8');
  assert.match(t, /never assume a scene is the same day as the last one/);
  assert.match(t, /Sequences/);
  const o = fs.readFileSync(path.join(KIT, 'review/specialists/continuity/objects.md'), 'utf8');
  assert.match(o, /sightline/);
  assert.match(fs.readFileSync(path.join(KIT, 'review/specialists/continuity/continuity.md'), 'utf8'), /how they learned/);
});

test('write: the finished book is always presented before the approval is taken, even with the answer given in advance', () => {
  // With "my answer is approve" up front, a session compiled without presenting the book (reader-panel).
  const w = fs.readFileSync(path.join(__dirname, '..', 'skills', 'write', 'SKILL.md'), 'utf8');
  assert.match(w, /Always present it, even when the author gave the answer in advance/);
  assert.match(w, /Your last message is the presentation, with the compile result added/);
});

test('chapter gate: every upheld finding is repaired before the chapter passes; only high and up re-run the review', () => {
  // Blocking on high only, rerun 3's chapter gates upheld 57 medium and low continuity breaks and fixed none.
  const yaml = require(path.join(KIT, 'lib', 'yaml'));
  const prof = yaml.parse(fs.readFileSync(path.join(KIT, 'review/profiles/chapter.yaml'), 'utf8'));
  assert.deepEqual(prof.block_on, ['critical', 'high']);
  assert.deepEqual(prof.revise_on, ['critical', 'high', 'medium', 'low']);
  const doSkill = fs.readFileSync(path.join(__dirname, '..', '..', 'sir', 'skills', 'do', 'SKILL.md'), 'utf8');
  assert.match(doSkill, /`revise` list that are not blocking.*repaired in the same Step 8 round/s);
  const v = fs.readFileSync(path.join(__dirname, '..', '..', 'sir', 'agents', 'ac-verifier.md'), 'utf8');
  assert.match(v, /no longer contradicts.*a renamed or reworded stand-in.*is a FAIL/s);
});

test('compile: the skill reports the compiled-file check and records a blind quality score that never gates', () => {
  const c = fs.readFileSync(path.join(__dirname, '..', 'skills', 'compile', 'SKILL.md'), 'utf8');
  assert.match(c, /`check\.ok` is false.*do not suggest `\/sir:ship`/s);
  assert.match(c, /quality-judge.*book quality record.*never gates or revises/s);
});

test('lean review: the chapter review keeps only checks with a right answer; the default panel is two editors and the target readers', () => {
  // Character, pacing and cold-reader notes were taste: never blocking, never acted on. The panel reads for them.
  const yaml = require(path.join(KIT, 'lib', 'yaml'));
  const prof = yaml.parse(fs.readFileSync(path.join(KIT, 'review/profiles/chapter.yaml'), 'utf8'));
  assert.deepEqual(prof.specialists.map((s) => s.id), ['continuity', 'voice-style', 'spec-fidelity']);
  for (const s of prof.specialists) assert.ok(fs.existsSync(path.join(KIT, `review/specialists/chapter/${s.id}.md`)), s.id);
  assert.deepEqual(fs.readdirSync(path.join(KIT, 'review/specialists/chapter')).sort(), ['continuity.md', 'spec-fidelity.md', 'voice-style.md']);
  const author = require(path.join(KIT, 'lib', 'author'));
  assert.deepEqual(author.DEFAULT_PANEL.filter((r) => r.on !== false).map((r) => r.id), ['developmental-editor', 'line-editor']);
  assert.equal(author.DEFAULT_PANEL.length, 6, 'the other four stay one `enabled: true` away');
});

test('chapter review: the continuity specialist checks each time word, recollection, object and piece of knowledge against the earlier chapters text', () => {
  // Rerun 3's chapter 3 passed its gate with "on Monday", "I swept the kitchen" and "forty years" contradicting chapter 1.
  const b = fs.readFileSync(path.join(KIT, 'review/specialists/chapter/continuity.md'), 'utf8');
  assert.match(b, /Check every claim the chapter makes about the past/);
  assert.match(b, /Grep for the thing itself/);
  for (const w of ['Time words', 'What a character says or recalls', 'Objects and places', 'What a character knows']) assert.match(b, new RegExp(w), w);
});

test('eval fixtures: the fixture author has the default reader panel', () => {
  // A shakedown ran the old seven-reviewer panel (sonnet and haiku readers) from a stale fixture.
  const root = path.join(__dirname, '..');
  assert.equal(fs.readFileSync(path.join(root, 'scripts/eval-fixtures/author/author/panel.yaml'), 'utf8'), fs.readFileSync(path.join(root, 'kit/templates/author/panel.yaml'), 'utf8'));
});

test('act and manuscript reviews repair their upheld medium findings, not only the blocking ones', () => {
  // A shakedown's act and manuscript reviews upheld mediums (a spec promise never on the page; an unasked
  // question the reveal depends on) and the book shipped with them as notes.
  const yaml = require(path.join(KIT, 'lib', 'yaml'));
  for (const id of ['act', 'manuscript']) {
    const prof = yaml.parse(fs.readFileSync(path.join(KIT, `review/profiles/${id}.yaml`), 'utf8'));
    assert.deepEqual(prof.revise_on, ['critical', 'high', 'medium'], id);
    assert.deepEqual(prof.block_on, ['critical', 'high'], id);
  }
  const g = fs.readFileSync(path.join(__dirname, '..', 'agents', 'gate-runner.md'), 'utf8');
  assert.match(g, /sir:review act[^\n]*\n?[^\n]*Every finding in its report's `revise` list → a revision task/);
});

test('final gate: the runner starts from `book final status` and records its round as it goes', () => {
  // book-e2e-long: every resume started the final gate over and re-read the whole book.
  const g = fs.readFileSync(path.join(__dirname, '..', 'agents', 'gate-runner.md'), 'utf8');
  const fin = g.slice(g.indexOf('## Unit: `final`'), g.indexOf('## Unit: `panel`'));
  assert.match(fin, /`book final status`/);
  for (const r of ['"round"', '"review": "manuscript"', '"review": "continuity"', '"tasks"']) assert.ok(fin.includes(r), r);
  for (const n of ['review', 'create-tasks', 'revise', 'next-round', 'pass']) assert.match(fin, new RegExp('`' + n + '`'), n);
  const panel = g.slice(g.indexOf('## Unit: `panel`'));
  assert.match(panel, /"round": <the final round \+ 1>/, 'a panel re-run starts a new final round');
});
