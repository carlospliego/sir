'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const review = require('../lib/review');
const { initRepo, git, cli } = require('./helpers');

const finding = (over = {}) => ({
  severity: 'high', confidence: 'likely', category: 'sql-injection', root_issue: 'sql-injection-search',
  title: 'Search builds SQL from input', file: 'src/db.js', line_range: [2, 2],
  evidence: 'db.query("SELECT * FROM u WHERE n=\'" + q + "\'")', impact: 'read any row', exploit: "q=' OR 1=1--", ...over,
});

function repoWithCode() {
  const dir = initRepo({
    'src/db.js': 'const db = require("./conn");\nexports.search = (q) => db.query("SELECT * FROM u WHERE n=\'" + q + "\'");\n',
    'src/app.js': 'exports.x = 1;\n', 'Dockerfile': 'FROM node:latest\n', '.github/workflows/ci.yml': 'on: push\n',
    'node_modules/dep/index.js': 'x', 'package-lock.json': '{}',
  });
  git(dir, 'add', '-A'); git(dir, 'commit', '-q', '-m', 'code');
  return dir;
}

test('profiles: every specialist has a brief, categories and a proof standard', () => {
  for (const id of review.listProfiles()) {
    const p = review.loadProfile(id);
    assert.ok(p.specialists.length >= 5, id);
    for (const s of p.specialists) {
      assert.ok(fs.existsSync(s.brief), `${id}/${s.id} brief`);
      assert.ok(s.categories.length >= 2 && s.proof.length > 20, `${id}/${s.id}`);
    }
    for (const l of p.lite || []) assert.ok(p.specialists.some((s) => s.id === l), `lite ${l}`);
    for (const b of p.baseline || []) assert.ok(p.specialists.some((s) => s.id === b), `baseline ${b}`);
  }
});

test('scope: all / paths / diff exclude sir state, dependencies and lockfiles', () => {
  const dir = repoWithCode();
  const all = review.scope({ cwd: dir, kind: 'all' }).files;
  assert.ok(all.includes('src/db.js') && all.includes('Dockerfile'));
  assert.ok(!all.some((f) => f.startsWith('node_modules/') || f === 'package-lock.json' || f.startsWith('.sir/') || f.startsWith('work/')));
  assert.deepEqual(review.scope({ cwd: dir, kind: 'paths', paths: ['src'] }).files, ['src/app.js', 'src/db.js']);
  git(dir, 'checkout', '-q', '-b', 'feat');
  fs.writeFileSync(path.join(dir, 'src/new.js'), 'x');
  fs.appendFileSync(path.join(dir, 'src/app.js'), 'exports.y = 2;\n');
  assert.deepEqual(review.scope({ cwd: dir, kind: 'diff', defaultBranch: 'main' }).files, ['src/app.js', 'src/new.js']);
});

test('roster: security baseline + stack signals; lite auto for small scopes; --full overrides', () => {
  const dir = repoWithCode();
  const p = review.loadProfile('security');
  const files = review.scope({ cwd: dir, kind: 'all' }).files;
  const full = review.roster(p, files, { lite: false });
  const ids = full.specialists.map((s) => s.id);
  for (const b of p.baseline) assert.ok(ids.includes(b), b);
  assert.ok(ids.includes('container-runtime') && ids.includes('ci-cd-security'));
  assert.ok(!ids.includes('iac') && full.skipped.some((s) => s.id === 'iac'));
  assert.equal(review.roster(p, files).lite, true, 'auto-lite for tiny scope');
});

function run(dir, profile = 'security', flags = ['--all', '--full']) {
  const r = cli(dir, ['review', 'init', profile, ...flags]);
  assert.equal(r.code, 0, r.stdout);
  return r.json;
}

test('add: schema-checked specialist returns, ids, loop-until-dry', () => {
  const dir = repoWithCode();
  const m = run(dir);
  const bad = cli(dir, ['review', 'add', 'security', m.run_id, '--json', JSON.stringify({ specialist: 'input-validation', findings: [{ title: 'x' }], coverage: [] })]);
  assert.equal(bad.code, 1);
  assert.ok(bad.json.errors.length);
  const off = cli(dir, ['review', 'add', 'security', m.run_id, '--json', JSON.stringify({ specialist: 'iac', findings: [], coverage: [] })]);
  assert.match(off.json.errors[0], /not on this run's roster/);
  const ret = { specialist: 'input-validation', pass: 1, findings: [finding()], coverage: [{ category: 'sql-injection', status: 'checked-issues-found' }] };
  let r = cli(dir, ['review', 'add', 'security', m.run_id, '--json', JSON.stringify(ret)]);
  assert.equal(r.code, 0, r.stdout);
  assert.deepEqual(r.json.added, ['F-input-validation-1']);
  assert.equal(r.json.loop_done, false, 'loop specialist needs a second pass');
  r = cli(dir, ['review', 'add', 'security', m.run_id, '--json', JSON.stringify({ ...ret, pass: 2 })]);
  assert.equal(r.json.new_root_issues, 0);
  assert.equal(r.json.loop_done, true, 'dry pass ends the loop');
});

test('consolidate → validate → report: only upheld findings, majority vote, completeness, ledger, re-review', () => {
  const dir = repoWithCode();
  const m = run(dir);
  const add = (ret) => assert.equal(cli(dir, ['review', 'add', 'security', m.run_id, '--json', JSON.stringify(ret)]).code, 0);
  add({ specialist: 'input-validation', findings: [finding()], coverage: [{ category: 'sql-injection', status: 'checked-issues-found' }] });
  add({ specialist: 'auth-authz', findings: [finding({ category: 'missing-authz', title: 'Same root cause seen by authz' }), finding({ root_issue: 'idor-delete', category: 'idor', title: 'Delete without owner check', file: 'src/app.js', evidence: 'exports.x = 1;' })], coverage: [{ category: 'idor', status: 'checked-issues-found' }] });
  add({ specialist: 'secrets-crypto', findings: [finding({ severity: 'low', root_issue: 'weak-random', category: 'insecure-random', title: 'Math.random for ids', file: 'src/app.js', evidence: 'exports.x = 1;' })], coverage: [] });
  const c = cli(dir, ['review', 'consolidate', 'security', m.run_id]).json;
  assert.equal(c.duplicates_merged, 1);
  assert.equal(c.to_validate.length, 3);
  const sql = c.to_validate.find((t) => t.title.startsWith('Search'));
  assert.equal(sql.validators_needed, 3);
  // The finding and its proof standard are in a file the validator reads; the listing stays small.
  assert.equal(sql.proof_standard, undefined);
  const sqlFile = JSON.parse(fs.readFileSync(path.join(dir, sql.finding_file), 'utf8'));
  assert.match(sqlFile.proof_standard, /exploit path/);
  assert.equal(sqlFile.evidence, finding().evidence);
  assert.equal(c.votes_needed, 3 + 3 + 1);
  const ids = Object.fromEntries(c.to_validate.map((t) => [t.title, t.id]));
  const votes = [
    { finding_id: ids['Search builds SQL from input'], upheld: true, proof: 'q reaches db.query unescaped (src/db.js:2)' },
    { finding_id: ids['Search builds SQL from input'], upheld: true, proof: 'confirmed' },
    { finding_id: ids['Search builds SQL from input'], upheld: false, proof: 'maybe sanitized' },
    { finding_id: ids['Delete without owner check'], upheld: false, proof: 'evidence not present at cited lines' },
    { finding_id: ids['Delete without owner check'], upheld: false, proof: 'no delete route exists' },
  ];
  assert.equal(cli(dir, ['review', 'validate', 'security', m.run_id, '--json', JSON.stringify(votes)]).code, 0);
  // Two of its three votes: short, so unvalidated (a validator that crashed or never recorded is re-run, never decided without).
  assert.ok(cli(dir, ['review', 'report', 'security', m.run_id]).json.unvalidated.includes(ids['Delete without owner check']));
  assert.equal(cli(dir, ['review', 'validate', 'security', m.run_id, '--json', JSON.stringify([{ finding_id: ids['Delete without owner check'], upheld: false, proof: 'not in the file' }])]).code, 0);
  const rep = cli(dir, ['review', 'report', 'security', m.run_id]).json;
  assert.equal(rep.upheld, 1);
  // Consolidating again after the run's own report (to re-check votes) keeps its findings: the ledger hides only earlier runs'.
  assert.equal(cli(dir, ['review', 'consolidate', 'security', m.run_id]).json.to_validate.length, 3);
  assert.equal(cli(dir, ['review', 'report', 'security', m.run_id]).json.upheld, 1);
  assert.equal(rep.rejected, 1);
  assert.equal(rep.unvalidated.length, 1, 'low finding with no votes is excluded, not listed');
  assert.equal(rep.recommendation, 'block');
  // The findings that block, by this profile's own block_on — what a gate must fix before it passes.
  assert.deepEqual(rep.block_on, ['critical', 'high']);
  assert.deepEqual(rep.blocking.map((f) => [f.severity, f.title]), [['high', 'Search builds SQL from input']]);
  // What a gate revises: the profile's revise_on (default: its block_on); only blocking findings force a re-review.
  assert.deepEqual(rep.revise.map((f) => f.title), ['Search builds SQL from input']);
  assert.ok(rep.completeness_pct < 50, 'unreported categories lower coverage');
  const md = fs.readFileSync(path.join(dir, rep.report), 'utf8');
  assert.match(md, /\[HIGH\] Search builds SQL from input/);
  assert.match(md, /Validator \(2\/3\)/);
  assert.doesNotMatch(md.split('## Considered and dropped')[0], /Delete without owner check/);
  assert.match(md, /## Considered and dropped[\s\S]*Delete without owner check/);
  assert.ok(fs.existsSync(path.join(dir, '.sir/runs/review/security/LATEST-REPORT.md')));

  // Re-review: the known finding is suppressed and re-checked against the code.
  const m2 = run(dir);
  assert.ok(m2.known_root_issues.includes('sql-injection-search'));
  cli(dir, ['review', 'add', 'security', m2.run_id, '--json', JSON.stringify({ specialist: 'input-validation', findings: [finding()], coverage: [] })]);
  let c2 = cli(dir, ['review', 'consolidate', 'security', m2.run_id]).json;
  assert.equal(c2.known_suppressed, 1);
  assert.equal(c2.to_validate.length, 0);
  assert.equal(c2.carried[0].status, 'still-present');
  fs.writeFileSync(path.join(dir, 'src/db.js'), 'exports.search = (q) => db.query("SELECT * FROM u WHERE n = ?", [q]);\n');
  c2 = cli(dir, ['review', 'consolidate', 'security', m2.run_id]).json;
  assert.equal(c2.carried[0].status, 'resolved');
});

test('consolidate merges near-duplicates across lenses (same file, overlapping lines, similar title) but not distinct issues', () => {
  assert.ok(review.sameDefect({ file: 'a.py', line_range: [3, 3], title: 'last_n returns n+1 items and breaks for n=0' }, { file: 'a.py', line_range: [1, 3], title: 'last_n returns n+1 items, contradicting its docstring' }));
  assert.ok(!review.sameDefect({ file: 'a.py', line_range: [25, 25], title: 'average_price raises ZeroDivisionError on an empty list' }, { file: 'a.py', line_range: [23, 25], title: 'average_price has an undocumented empty-input and missing-key contract' }));
  assert.ok(!review.sameDefect({ file: 'a.py', line_range: [3, 3], title: 'x y z' }, { file: 'b.py', line_range: [3, 3], title: 'x y z' }));
});

test('regression: two runs started in the same second never share a run directory', () => {
  const dir = repoWithCode();
  const a = run(dir);
  // Started (an identical run nothing has written to is reused instead).
  fs.writeFileSync(path.join(dir, '.sir', 'runs', 'review', 'security', a.run_id, 'x.findings.jsonl'), '');
  const b = run(dir);
  assert.notEqual(a.run_id, b.run_id);
  assert.equal(review.latestRun(require('../lib/repo').runsDir(dir), 'security'), b.run_id);
});

test('validators record their own votes side by side: every vote is kept', async () => {
  // The orchestrator no longer relays votes, so many validators append to one run at once.
  const dir = repoWithCode();
  const m = run(dir);
  const { spawn } = require('child_process');
  const bin = path.join(__dirname, '..', 'bin', 'sir.js');
  const vote = (i) => new Promise((resolve) => {
    const ch = spawn(process.execPath, [bin, 'review', 'validate', 'security', m.run_id, '--json', '-'], { cwd: dir, stdio: ['pipe', 'ignore', 'ignore'] });
    ch.on('close', resolve);
    ch.stdin.end(JSON.stringify([{ finding_id: `F-x-${i}`, upheld: i % 2 === 0, proof: `proof ${i} `.repeat(200), severity: 'low' }]));
  });
  await Promise.all(Array.from({ length: 24 }, (_, i) => vote(i)));
  const rows = fs.readFileSync(path.join(dir, '.sir', 'runs', 'review', 'security', m.run_id, 'validation.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
  assert.equal(rows.length, 24);
  assert.deepEqual(new Set(rows.map((r) => r.finding_id)).size, 24);
});

test('review init: an identical run created moments ago and not started yet is reused, not duplicated', () => {
  // A caller that runs `review init` twice for one review (re-running to see more of the output)
  // must not leave an empty run beside the real one.
  const { initRepo, git, cli } = require('./helpers');
  const dir = initRepo({ 'src/a.js': 'exports.a = 1;\n' });
  git(dir, 'add', '-A'); git(dir, 'commit', '-q', '-m', 'init');
  const a = cli(dir, ['review', 'init', 'code', '--all', '--full']).json;
  const b = cli(dir, ['review', 'init', 'code', '--all', '--full']).json;
  assert.equal(b.run_id, a.run_id);
  assert.equal(b.reused, true);
  assert.equal(fs.readdirSync(path.join(dir, '.sir', 'runs', 'review', 'code')).filter((d) => /^\d/.test(d)).length, 1);
  cli(dir, ['review', 'add', 'code', a.run_id, '--json', JSON.stringify({ specialist: 'correctness', findings: [], coverage: [] })]);
  const c = cli(dir, ['review', 'init', 'code', '--all', '--full']).json;
  assert.notEqual(c.run_id, a.run_id, 'a started run is never reused');
  assert.equal(c.reused, undefined);
  const d = cli(dir, ['review', 'init', 'code', '--all', '--full', '--lite']).json;
  assert.notEqual(d.run_id, c.run_id, 'a different roster is a different review');
});

// Dry run: `/sir:review code` ran with only sir's own state (.gitignore from /sir:init, work/, .sir/) and an
// untracked scratch file in scope. With nothing but sir state, init reports an empty scope and starts no run.
test('review init: a scope with nothing outside sir state is an empty-scope result, with no run and no roster', () => {
  const { mkRepo, git, cli } = require('./helpers');
  const dir = mkRepo({ 'src/a.js': 'exports.a = 1;\n' });
  assert.equal(cli(dir, ['init', 'apply', '--json', JSON.stringify({ prefix: 'DEMO' })]).code, 0);
  fs.mkdirSync(path.join(dir, 'work/specs/x'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'work/specs/x/spec.md'), '# x\n');
  assert.ok(git(dir, 'status', '--porcelain').includes('.gitignore'), 'init left sir state uncommitted');
  const r = cli(dir, ['review', 'init', 'code']);
  assert.equal(r.code, 0, r.stdout);
  assert.equal(r.json.empty, true);
  assert.equal(r.json.run_id, null);
  assert.match(r.json.reason, /nothing to review outside sir/);
  assert.deepEqual(r.json.specialists, []);
  const runs = path.join(dir, '.sir', 'runs', 'review', 'code');
  assert.ok(!fs.existsSync(runs) || !fs.readdirSync(runs).some((x) => /^\d/.test(x)), 'no run directory is created');
  // An untracked scratch file is outside sir state: it is reviewable, and flagged as untracked-only.
  fs.writeFileSync(path.join(dir, 'notes.md'), 'scratch\n');
  const n = cli(dir, ['review', 'init', 'code']).json;
  assert.equal(n.empty, undefined);
  assert.deepEqual(n.scope.untracked, ['notes.md']);
  assert.equal(n.scope.only_untracked, true);
  fs.appendFileSync(path.join(dir, 'src/a.js'), 'exports.b = 2;\n');
  const c = cli(dir, ['review', 'init', 'code']).json;
  assert.equal(c.scope.only_untracked, false);
  assert.ok(c.scope.list.includes('src/a.js') && c.run_id);
  // An explicit --paths at a sir-owned file is the user's call: it is reviewed.
  assert.equal(cli(dir, ['review', 'init', 'code', '--paths', '.gitignore']).json.empty, undefined);
  // A file named with --paths is the review's subject, not scratch: an untracked one is never flagged
  // (/sir:spec reviews the spec it just wrote, before the user commits it).
  const p = cli(dir, ['review', 'init', 'code', '--paths', 'notes.md']).json;
  assert.deepEqual([p.scope.untracked, p.scope.only_untracked], [['notes.md'], false]);
});

test('/sir:review stops on an empty scope without spawning agents', () => {
  const body = fs.readFileSync(path.join(__dirname, '..', 'skills', 'review', 'SKILL.md'), 'utf8');
  const step1 = body.slice(body.indexOf('## Step 1'), body.indexOf('## Step 2'));
  assert.match(step1, /`empty` is true/);
  assert.match(step1, /stop without spawning (any )?agents/);
  assert.match(body, /only_untracked/);
});

test('review init records the branch and HEAD commit it reviewed in run.json; a run at another HEAD is not reused', () => {
  const dir = initRepo({ 'src/a.js': 'exports.a = 1;\n' });
  git(dir, 'add', '-A'); git(dir, 'commit', '-q', '-m', 'init');
  git(dir, 'checkout', '-q', '-b', 'feat/x');
  const a = cli(dir, ['review', 'init', 'code', '--all', '--full']).json;
  const saved = JSON.parse(fs.readFileSync(path.join(dir, '.sir', 'runs', 'review', 'code', a.run_id, 'run.json'), 'utf8'));
  assert.equal(saved.branch, 'feat/x');
  assert.equal(saved.head, git(dir, 'rev-parse', 'HEAD'));
  fs.writeFileSync(path.join(dir, 'src/a.js'), 'exports.a = 2;\n');
  git(dir, 'commit', '-qam', 'change');
  const b = cli(dir, ['review', 'init', 'code', '--all', '--full']).json;
  assert.notEqual(b.run_id, a.run_id, 'a review of another commit is another review');
  assert.equal(b.head, git(dir, 'rev-parse', 'HEAD'));
});
