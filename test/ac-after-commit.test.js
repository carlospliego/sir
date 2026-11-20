'use strict';
// Criteria checked after the commit (`- after: commit`). A criterion such as "`make ci-local` passes" tests a
// committed revision, so it cannot pass before the task commits, and a task cannot commit before its criteria
// pass: project A hit that deadlock three times. Such a criterion carries an `enumerate:` command that sir runs
// in the committed checkout right after `sir task commit`; a failure undoes the commit, keeping the changes.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const task = require('../lib/task');
const { initRepo, cli, git, logReturns, ROOT } = require('./helpers');

const AFTER = { text: 'The committed revision contains src/health.js (`git cat-file -e HEAD:src/health.js`)', enumerate: 'git cat-file -e HEAD:src/health.js', after: 'commit' };
const contract = (acs) => ({
  title: 'Add health endpoint',
  goal: 'Expose GET /health so the load balancer can probe liveness.',
  inputs: '`src/a.js`',
  acceptance_criteria: acs || ['src/health.js exports a function returning {"ok": true}', AFTER],
  depends_on: [],
});
const lintOf = (acs) => task.lint(task.parse(task.render({ ...contract(acs), id: 'DEMO-001' })));

// ------------------------------------------------------------------ the contract marker

test('after: commit parses as a sub-bullet, renders, and round-trips through task add', () => {
  const md = task.render({ ...contract(), id: 'DEMO-001' });
  assert.match(md, /\n {2}- enumerate: `git cat-file -e HEAD:src\/health\.js`\n {2}- after: commit\n/);
  const p = task.parse(md);
  assert.equal(p.acceptance_criteria[0].after, null);
  assert.equal(p.acceptance_criteria[1].after, 'commit');
  assert.equal(p.acceptance_criteria[1].enumerate, AFTER.enumerate);
  assert.equal(p.acceptance_criteria[1].text, AFTER.text, 'the marker is not part of the criterion text');
  assert.deepEqual(task.lint(p, { expectId: 'DEMO-001' }), { errors: [], warnings: [] });
  assert.equal(task.render(p).includes('- after: commit'), true, 'a parsed contract renders the marker again');
  const dir = initRepo({});
  const r = cli(dir, ['task', 'add', '--json', JSON.stringify(contract())]);
  assert.equal(r.code, 0, r.stdout);
  assert.equal(cli(dir, ['task', 'show', 'DEMO-001']).json.parsed.acceptance_criteria[1].after, 'commit');
});

test('lint: an after-commit criterion without an enumerate command is an error; so is an unknown after: value', () => {
  const none = lintOf(['A function returns {"ok": true} in src/health.js', { text: AFTER.text, after: 'commit' }]);
  assert.ok(none.errors.some((e) => /^AC2: .*after: commit.*enumerate/.test(e)), none.errors.join('\n'));
  const md = task.render({ ...contract(), id: 'DEMO-001' }).replace('- after: commit', '- after: push');
  const bad = task.lint(task.parse(md));
  assert.ok(bad.errors.some((e) => /^AC2: .*after: push/.test(e)), bad.errors.join('\n'));
});

test('lint: a criterion that needs a committed or clean tree warns unless it is marked after: commit', () => {
  const hits = [
    '`make ci-local` passes',
    'make ci-linux exits 0',
    '`make ci` exits 0',
    'The ci-local target passes on the branch',
    'Running `git stash -u && make test` passes',
    '`git archive HEAD | tar -t` lists src/health.js',
    '`git diff --exit-code` exits 0 after the formatter runs',
    '`git diff --quiet` exits 0 after the generator runs',
    '`git status --porcelain` prints nothing after the build',
    'The build leaves a clean working tree',
    'The working tree is clean after codegen runs',
    'The lockfile change is committed with the code',
    '`git rev-parse HEAD` is stamped into dist/version.txt',
  ];
  for (const text of hits) {
    const l = lintOf([text]);
    assert.ok(l.warnings.some((w) => /^AC1: /.test(w) && /committed or clean tree/.test(w) && /- after: commit/.test(w) && /enumerate:/.test(w)), `${text}: ${l.warnings.join('; ')}`);
  }
  const misses = [
    'GET /health returns 200 with body {"ok":true}',
    'A HEAD request to /health returns 200 with no body',
    'An HTTP HEAD to /health returns 200',
    'The CLI lists uncommitted changes in `sir status`',
    '`make test` exits 0',
    'The circle renders with radius 4 in src/circle.js',
    'The commit message parser rejects an empty subject',
    'The ci.yml workflow file lists the lint job',
    'The cleanup job deletes files older than 7 days',
  ];
  for (const text of misses) {
    const l = lintOf([text]);
    assert.ok(!l.warnings.some((w) => /committed or clean tree/.test(w)), `${text}: ${l.warnings.join('; ')}`);
  }
  // An enumerate command is judged too: a plainly worded criterion gated on `make ci-local` still needs a commit.
  assert.ok(lintOf([{ text: 'The project CI target exits 0', enumerate: 'make ci-local' }]).warnings.some((w) => /committed or clean tree/.test(w)));
  // Marked after: commit, it is fine.
  assert.deepEqual(lintOf([{ text: '`make ci-local` passes on the committed revision', enumerate: 'make ci-local', after: 'commit' }]), { errors: [], warnings: [] });
});

test('a plan task may mark a criterion after: commit (tasks.json schema), and plan import renders it', () => {
  const schema = require('../lib/schema');
  const tj = { feature: 'feat-x', spec: 'spec.md', tasks: [{ id: 'T-01', title: 'Add health', goal: 'Expose GET /health for probes.', covers: ['AC-1.1'], acceptance_criteria: [AFTER] }] };
  assert.deepEqual(schema.check('tasks', tj), []);
  assert.notDeepEqual(schema.check('tasks', { ...tj, tasks: [{ ...tj.tasks[0], acceptance_criteria: [{ ...AFTER, after: 'push' }] }] }), []);
  assert.match(fs.readFileSync(path.join(ROOT, 'lib/plan.js'), 'utf8'), /acceptance_criteria: t\.acceptance_criteria/, 'import passes the criteria objects whole to render');
});

test('stack literals for the CI-target heuristic live in lib/stack.js', () => {
  const stack = require('../lib/stack');
  assert.equal(typeof stack.needsCommitTarget, 'function');
  assert.ok(stack.needsCommitTarget('make ci-local'));
  assert.ok(stack.needsCommitTarget(['np', 'm run ci'].join('')));
  assert.ok(!stack.needsCommitTarget(['np', 'm ci'].join('')), 'a clean install is not a CI target');
  assert.ok(!stack.needsCommitTarget('make citest'));
});

// ------------------------------------------------------------------ pre-commit verification

// A task worked in its own worktree, its normal criterion verified (verifier + refuter logged), receipt written.
function verifiedTask(acs) {
  const dir = initRepo({ 'src/a.js': 'exports.a = 1;\n' });
  assert.equal(cli(dir, ['task', 'add', '--json', JSON.stringify(contract(acs))]).code, 0);
  const base = git(dir, 'rev-parse', 'HEAD');
  const wt = path.join(dir, '.claude/worktrees/demo-001');
  git(dir, 'worktree', 'add', '-q', wt, '-b', 'worktree-demo-001', base);
  cli(dir, ['task', 'state', 'DEMO-001', '--json', JSON.stringify({ step: 'verifying', worktree: wt, branch: 'worktree-demo-001', base_commit: base })]);
  fs.writeFileSync(path.join(wt, 'src/health.js'), 'module.exports = () => ({ ok: true });\n');
  const results = [{ index: 1, verdict: 'PASS', method: 'verifier+refuter', refuter: 'confirmed', evidence: 'src/health.js:1 returns {ok: true}' }];
  logReturns(dir, 'DEMO-001', results);
  const rec = cli(dir, ['verify', 'record', 'DEMO-001', '--json', JSON.stringify({ results })]);
  return { dir, wt, base, rec };
}
const acsOf = (dir) => JSON.parse(fs.readFileSync(path.join(dir, 'work/tasks/DEMO-001.acs.json'), 'utf8'));
const receiptOf = (dir) => JSON.parse(fs.readFileSync(path.join(dir, '.sir/runs/receipts/DEMO-001.json'), 'utf8'));
const md = (dir) => fs.readFileSync(path.join(dir, 'work/tasks/DEMO-001.md'), 'utf8');

test('verify plan marks an after-commit criterion; record needs no verdict for it and does not stamp the contract yet', () => {
  const { dir, rec } = verifiedTask();
  const plan = cli(dir, ['verify', 'plan', 'DEMO-001']).json;
  assert.equal(plan.acs[1].method, 'after-commit');
  assert.equal(plan.acs[0].method, 'verifier+refuter');
  assert.equal(rec.code, 0, rec.stdout);
  assert.equal(rec.json.all_pass, true, 'every criterion checked before the commit passed');
  assert.deepEqual(rec.json.after_commit, [2], 'and AC2 waits for the commit');
  assert.equal(task.parse(md(dir)).verified_on, null, 'not "All criteria verified" until the commit check passes');
  assert.equal(cli(dir, ['task', 'state', 'DEMO-001']).json.last_verification.all_pass, true);
});

test('verify record refuses a verdict for an after-commit criterion, and --from-log never asks for one', () => {
  const { dir } = verifiedTask();
  const r = cli(dir, ['verify', 'record', 'DEMO-001', '--json', JSON.stringify({ results: [
    { index: 1, verdict: 'PASS', method: 'verifier+refuter', refuter: 'confirmed', evidence: 'x' },
    { index: 2, verdict: 'PASS', method: 'enumerate', evidence: 'exit 0' },
  ] })]);
  assert.notEqual(r.code, 0);
  assert.match(r.stdout + r.stderr, /AC2.*after the commit/);
  logReturns(dir, 'DEMO-001', [{ index: 1, verdict: 'PASS', method: 'verifier+refuter', refuter: 'confirmed', evidence: 'x' }]);
  const fl = cli(dir, ['verify', 'record', 'DEMO-001', '--from-log']);
  assert.equal(fl.code, 0, fl.stdout + fl.stderr);
  assert.deepEqual(fl.json.after_commit, [2]);
});

test('task finish without --commit refuses a task whose after-commit criteria are still to run', () => {
  const { dir } = verifiedTask();
  const r = cli(dir, ['task', 'finish', 'DEMO-001', '--session', 's1']);
  assert.equal(r.code, 1, r.stdout);
  assert.match(r.json.reason, /AC2.*after the commit.*--commit/);
});

// ------------------------------------------------------------------ the post-commit check

test('task commit runs each after-commit criterion in the committed checkout; all pass → recorded as verified', () => {
  const { dir, wt, base } = verifiedTask();
  assert.equal(cli(dir, ['receipt', 'write', 'DEMO-001']).code, 0);
  assert.equal(receiptOf(dir).status, 'verified', 'the criteria checked before the commit passed');
  const r = cli(dir, ['task', 'commit', 'DEMO-001', '--cwd', wt]);
  assert.equal(r.code, 0, r.stdout);
  assert.equal(r.json.committed, true);
  assert.equal(r.json.after_commit.length, 1);
  assert.equal(r.json.after_commit[0].index, 2);
  assert.equal(r.json.after_commit[0].ok, true);
  assert.ok(Array.isArray(r.json.after_commit[0].output_tail));
  const head = git(wt, 'rev-parse', 'HEAD');
  assert.equal(git(wt, 'rev-parse', 'HEAD~1'), base);
  const last = acsOf(dir).runs.at(-1);
  assert.equal(last.commit, head);
  assert.equal(last.source, 'after-commit');
  assert.deepEqual(last.results.map((x) => [x.index, x.verdict, x.method]), [[1, 'PASS', 'verifier+refuter'], [2, 'PASS', 'enumerate']]);
  const p = task.parse(md(dir));
  assert.ok(p.acceptance_criteria.every((a) => a.checked));
  assert.ok(p.verified_on, 'now every criterion is verified');
  assert.deepEqual(receiptOf(dir).ac_verdicts.map((v) => [v.index, v.verdict]), [[1, 'PASS'], [2, 'PASS']]);
  assert.equal(receiptOf(dir).status, 'verified');
  const st = cli(dir, ['task', 'state', 'DEMO-001']).json;
  assert.equal(st.commit, head);
  assert.deepEqual(st.last_verification.after_commit, []);
  // Idempotent: a second commit call neither commits nor runs the check again.
  const runs = acsOf(dir).runs.length;
  const again = cli(dir, ['task', 'commit', 'DEMO-001', '--cwd', wt]);
  assert.equal(again.code, 0, again.stdout);
  assert.equal(again.json.committed, false);
  assert.equal(acsOf(dir).runs.length, runs, 'no second check of the same commit');
  assert.equal(git(wt, 'rev-parse', 'HEAD'), head);
});

test('task commit: a failing after-commit criterion undoes the commit, keeps the changes, records the failure, and sends the task back', () => {
  const failing = { text: 'The committed revision contains src/missing.js (`git cat-file -e HEAD:src/missing.js`)', enumerate: 'git ls-tree --name-only HEAD src/missing.js | grep -q .', after: 'commit' };
  const { dir, wt, base } = verifiedTask(['src/health.js exports a function returning {"ok": true}', failing]);
  assert.equal(cli(dir, ['receipt', 'write', 'DEMO-001']).code, 0);
  const r = cli(dir, ['task', 'commit', 'DEMO-001', '--cwd', wt]);
  assert.equal(r.code, 1, r.stdout);
  assert.equal(r.json.ok, false);
  assert.match(r.json.reason, /AC2/);
  assert.deepEqual(r.json.after_commit.map((x) => [x.index, x.ok]), [[2, false]]);
  assert.equal(r.json.undone, true);
  assert.equal(git(wt, 'rev-parse', 'HEAD'), base, 'the commit is undone');
  assert.equal(fs.readFileSync(path.join(wt, 'src/health.js'), 'utf8'), 'module.exports = () => ({ ok: true });\n', 'never the work');
  assert.match(git(wt, 'status', '--porcelain'), /src\/health\.js/, 'the changes are still there');
  const st = cli(dir, ['task', 'state', 'DEMO-001']).json;
  assert.equal(st.step, 'implementing');
  assert.equal(st.commit, null);
  assert.deepEqual(st.last_verification.after_commit_failed, [2]);
  // A failure after the commit is a repair attempt like any failing criterion: the cap counts it.
  assert.equal(st.attempts, 1);
  assert.equal(r.json.attempts, 1);
  assert.equal(r.json.repair_cap, 3);
  const last = acsOf(dir).runs.at(-1);
  assert.equal(last.source, 'after-commit');
  const ac2 = last.results.find((x) => x.index === 2);
  assert.equal(ac2.verdict, 'FAIL');
  assert.equal(ac2.method, 'enumerate', 'an enumerate gate\'s verdict: the verification methods stay the four the floor pins');
  assert.ok(ac2.evidence.length > 0);
  assert.equal(receiptOf(dir).status, 'failed');
  assert.equal(task.parse(md(dir)).verified_on, null);
  // The fix, then the commit again (task finish writes the receipt, then commits): now it passes.
  fs.writeFileSync(path.join(wt, 'src/missing.js'), 'module.exports = 1;\n');
  assert.equal(cli(dir, ['receipt', 'write', 'DEMO-001']).code, 0);
  assert.equal(receiptOf(dir).status, 'verified', 'a FAIL from an undone commit no longer counts');
  const again = cli(dir, ['task', 'commit', 'DEMO-001', '--cwd', wt]);
  assert.equal(again.code, 0, again.stdout);
  assert.equal(again.json.after_commit[0].ok, true);
  assert.equal(git(wt, 'rev-parse', 'HEAD~1'), base, 'one task commit');
  assert.ok(task.parse(md(dir)).verified_on);
});

test('task commit: after-commit failures count toward verify.repair_cap; past it the refusal says to stop', () => {
  const failing = { text: 'The committed revision contains src/missing.js (`git cat-file -e HEAD:src/missing.js`)', enumerate: 'git ls-tree --name-only HEAD src/missing.js | grep -q .', after: 'commit' };
  const { dir, wt } = verifiedTask(['src/health.js exports a function returning {"ok": true}', failing]);
  let r;
  for (let n = 1; n <= 4; n++) {
    assert.equal(cli(dir, ['receipt', 'write', 'DEMO-001']).code, 0);
    r = cli(dir, ['task', 'commit', 'DEMO-001', '--cwd', wt]);
    assert.equal(r.code, 1, r.stdout);
    assert.equal(r.json.attempts, n);
  }
  assert.equal(r.json.exhausted, true);
  assert.match(r.json.reason, /out of repair attempts/);
});

test('task finish --commit stops at the commit when an after-commit criterion fails, before marking the task done', () => {
  const failing = { text: 'The committed revision contains src/missing.js (`git cat-file -e HEAD:src/missing.js`)', enumerate: 'git ls-tree --name-only HEAD src/missing.js | grep -q .', after: 'commit' };
  const { dir, wt } = verifiedTask(['src/health.js exports a function returning {"ok": true}', failing]);
  cli(dir, ['task', 'claim', 'DEMO-001', '--session', 's1']);
  const r = cli(dir, ['task', 'finish', 'DEMO-001', '--session', 's1', '--commit', '--cwd', wt]);
  assert.equal(r.code, 1, r.stdout);
  assert.equal(r.json.stopped_at, 'commit');
  assert.ok(!cli(dir, ['task', 'list']).json.find((e) => e.id === 'DEMO-001').done, 'not done');
});

// ------------------------------------------------------------------ docs: each rule has its check

test('the skills tell authors and verifiers about after-commit criteria', () => {
  const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
  for (const f of ['skills/task/SKILL.md', 'skills/plan/SKILL.md']) {
    assert.match(read(f), /- after: commit/, `${f} names the marker`);
    assert.match(read(f), /committed (revision|tree)|clean tree/i, `${f} says when to use it`);
  }
  const proc = read('skills/_shared/ac-verification.md');
  assert.match(proc, /`after-commit`/);
  assert.match(proc, /sir task commit/);
  for (const a of ['agents/ac-verifier.md', 'agents/ac-refuter.md']) assert.match(read(a), /after: commit/, `${a} is told not to judge one`);
  assert.match(read('skills/_shared/conventions.md'), /after-commit criteria[^\n]*sir task finish --commit/);
  const doSkill = read('skills/do/SKILL.md');
  assert.match(doSkill, /after_commit/);
  assert.match(doSkill, /--commit/);
});
