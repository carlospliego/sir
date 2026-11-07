'use strict';
// `sir ship ready` reads the PR through lib/github.js: the REST API first (origin is a github.com URL),
// `gh pr` when REST fails or there is no github.com origin. Failing checks are compared with the base
// commit's checks (pre_existing). lib/ship.js has no gh wrapper of its own.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { mkRepo, cli, git, tmpdir, ROOT } = require('./helpers');

const STUB = path.join(__dirname, 'fixtures', 'gh-ready-stub');
const BASE = 'b'.repeat(40);

function setup({ origin = true } = {}) {
  const dir = mkRepo({ 'a.txt': 'a\n' });
  if (origin) git(dir, 'remote', 'add', 'origin', 'https://github.com/o/r.git');
  return { dir, head: git(dir, 'rev-parse', 'HEAD') };
}

const PASS = { name: 'test', state: 'SUCCESS', bucket: 'pass', link: 'https://github.com/o/r/actions/runs/11/job/21' };
const FAIL = { name: 'test', state: 'FAILURE', bucket: 'fail', link: 'https://github.com/o/r/actions/runs/11/job/22' };

function scenario(head, over = {}) {
  return {
    pr: { number: 7, url: 'https://github.com/o/r/pull/7', state: 'OPEN', headRefOid: head, headRefName: 'task/x', mergeable: 'MERGEABLE', mergeStateStatus: 'CLEAN', baseRefName: 'main', baseRefOid: BASE, ...(over.pr || {}) },
    checks: [PASS],
    ...Object.fromEntries(Object.entries(over).filter(([k]) => k !== 'pr')),
  };
}

function ready(dir, sc, args = []) {
  const f = path.join(tmpdir('gh-scenario-'), 'scenario.json');
  fs.writeFileSync(f, JSON.stringify(sc));
  const r = cli(dir, ['ship', 'ready', '--pr', '7', ...args], undefined, { PATH: `${STUB}:${process.env.PATH}`, GH_READY_SCENARIO: f });
  const calls = fs.existsSync(`${f}.calls`) ? fs.readFileSync(`${f}.calls`, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
  return { ...r, calls };
}

const ghPr = (calls) => calls.filter((c) => c[0] === 'pr');
const rest = (calls) => calls.filter((c) => c[0] === 'api' && c[1] !== 'graphql').map((c) => c[1]);

test('REST first: with a github.com origin the PR and its checks are read over REST, never `gh pr`', () => {
  const { dir, head } = setup();
  const r = ready(dir, scenario(head));
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.equal(r.json.url, 'https://github.com/o/r/pull/7');
  assert.deepEqual(r.json.head, { pr: head, local: head });
  assert.deepEqual(r.json.checks.map((c) => [c.name, c.bucket]), [['test', 'pass']]);
  assert.deepEqual(ghPr(r.calls), [], JSON.stringify(r.calls));
  assert.ok(rest(r.calls).includes('repos/o/r/pulls/7'), JSON.stringify(r.calls));
  assert.ok(rest(r.calls).some((e) => e.startsWith(`repos/o/r/commits/${head}/check-runs`)), JSON.stringify(r.calls));
});

test('REST: a failing check exits 1 with its log tail; MERGED, CLOSED, conflict and behind map like gh pr', () => {
  const { dir, head } = setup();
  let r = ready(dir, scenario(head, { checks: [FAIL], logs: { 22: 'step 1\nError: boom\n' } }));
  assert.equal(r.code, 1, r.stdout + r.stderr);
  assert.deepEqual(r.json.reasons.map((x) => [x.kind, x.check]), [['failing_check', 'test']]);
  assert.equal(r.json.checks[0].link, FAIL.link);
  assert.match(r.json.checks[0].log_tail, /Error: boom/);
  r = ready(dir, scenario(head, { pr: { state: 'MERGED' } }));
  assert.equal(r.code, 0);
  assert.deepEqual(r.json.notes, ['merged']);
  r = ready(dir, scenario(head, { pr: { state: 'CLOSED' } }));
  assert.equal(r.code, 1);
  assert.deepEqual(r.json.reasons.map((x) => x.kind), ['closed']);
  r = ready(dir, scenario(head, { pr: { mergeable: 'CONFLICTING', mergeStateStatus: 'DIRTY' } }));
  assert.deepEqual(r.json.reasons.map((x) => x.kind), ['conflict']);
  r = ready(dir, scenario(head, { pr: { mergeStateStatus: 'BEHIND' } }));
  assert.deepEqual(r.json.reasons.map((x) => x.kind), ['behind']);
  r = ready(dir, scenario(head, { pr: { mergeable: 'UNKNOWN', mergeStateStatus: 'UNKNOWN' } }));
  assert.equal(r.code, 3, 'mergeable still being computed: running');
  assert.deepEqual(ghPr(r.calls), []);
});

test('REST: a pending check run is still running; a commit status counts as a check', () => {
  const { dir, head } = setup();
  const pending = { ...PASS, state: 'IN_PROGRESS', bucket: 'pending' };
  let r = ready(dir, scenario(head, { checks: [pending] }));
  assert.equal(r.code, 3, r.stdout + r.stderr);
  r = ready(dir, scenario(head, { checks: [PASS, { name: 'ci/legacy', bucket: 'fail', link: 'https://ci.example/1', status: true }] }));
  assert.equal(r.code, 1, r.stdout + r.stderr);
  assert.deepEqual(r.json.reasons.map((x) => x.check), ['ci/legacy']);
});

test('REST: no checks within 120 s of the head commit push is still running (the commit time is read over REST)', () => {
  const { dir, head } = setup();
  const ago = (sec) => new Date(Date.now() - sec * 1000).toISOString();
  let r = ready(dir, scenario(head, { checks: [], pr: { updatedAt: ago(600), commits: [{ oid: head, committedDate: ago(10) }] } }));
  assert.equal(r.code, 3, r.stdout + r.stderr);
  assert.ok(rest(r.calls).includes(`repos/o/r/commits/${head}`), JSON.stringify(r.calls));
  r = ready(dir, scenario(head, { checks: [], pr: { updatedAt: ago(600), commits: [{ oid: head, committedDate: ago(900) }] } }));
  assert.equal(r.code, 0, r.stdout + r.stderr);
});

test('REST failing (502) falls back to `gh pr view` and `gh pr checks`', () => {
  const { dir, head } = setup();
  const r = ready(dir, scenario(head, { rest_error: 'HTTP 502: Bad Gateway' }));
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.ok(ghPr(r.calls).some((c) => c[1] === 'view'), JSON.stringify(r.calls));
  assert.ok(ghPr(r.calls).some((c) => c[1] === 'checks'), JSON.stringify(r.calls));
});

test('a failing check is pre_existing when the same check also failed on the base commit', () => {
  const { dir, head } = setup();
  const other = { name: 'lint', state: 'FAILURE', bucket: 'fail', link: 'https://github.com/o/r/actions/runs/11/job/23' };
  let r = ready(dir, scenario(head, { checks: [FAIL, other], base_checks: [{ name: 'test', bucket: 'fail' }, { name: 'lint', bucket: 'pass' }] }));
  assert.equal(r.code, 1, r.stdout + r.stderr);
  assert.deepEqual(r.json.reasons.map((x) => [x.check, x.pre_existing]), [['test', true], ['lint', false]]);
  assert.deepEqual(r.json.checks.map((x) => [x.name, x.pre_existing]), [['test', true], ['lint', false]]);
  assert.ok(rest(r.calls).some((e) => e.startsWith(`repos/o/r/commits/${BASE}/check-runs`)));
  // The base check is missing, or the base checks cannot be read: unknown (null), with a note.
  r = ready(dir, scenario(head, { checks: [FAIL], base_checks: [] }));
  assert.equal(r.json.reasons[0].pre_existing, null);
  r = ready(dir, scenario(head, { checks: [FAIL], base_checks: 'HTTP 502: Bad Gateway' }));
  assert.equal(r.json.reasons[0].pre_existing, null);
  assert.ok(r.json.notes.some((n) => /base/i.test(n)), JSON.stringify(r.json.notes));
  // Passing checks are not compared: no base read.
  r = ready(dir, scenario(head));
  assert.ok(!rest(r.calls).some((e) => e.includes(BASE)), JSON.stringify(r.calls));
});

test('without a github.com origin, `gh pr` is used and pre_existing is null', () => {
  const { dir, head } = setup({ origin: false });
  const r = ready(dir, scenario(head, { checks: [FAIL], base_checks: [{ name: 'test', bucket: 'fail' }] }));
  assert.equal(r.code, 1, r.stdout + r.stderr);
  assert.deepEqual(rest(r.calls), []);
  assert.equal(r.json.reasons[0].pre_existing, null);
});

test('lib/ship.js has no gh wrapper of its own: every gh call goes through lib/github.js', () => {
  const src = fs.readFileSync(path.join(ROOT, 'lib', 'ship.js'), 'utf8');
  assert.doesNotMatch(src, /spawnSync\(\s*['"]gh['"]/);
  assert.doesNotMatch(src, /function gh\(/);
  assert.doesNotMatch(src, /\bexecFileSync\(\s*['"]gh['"]/);
  const gh = fs.readFileSync(path.join(ROOT, 'lib', 'github.js'), 'utf8');
  for (const fn of ['viewPr', 'prChecks', 'commitChecks', 'runLog', 'reviewThreads', 'authStatus']) assert.match(gh, new RegExp(`function ${fn}\\(`), fn);
});
