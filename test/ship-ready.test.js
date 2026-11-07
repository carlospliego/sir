'use strict';
// `sir ship ready --pr N`: is an open PR ready to merge? Exit 0 ready, 1 not ready (reasons), 3 still running,
// 4 the PR cannot be read. Every case runs against a scenario gh stub on PATH; nothing touches the network.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { mkRepo, cli, git, tmpdir } = require('./helpers');

const STUB = path.join(__dirname, 'fixtures', 'gh-ready-stub');

function setup() {
  const dir = mkRepo({ 'a.txt': 'a\n' });
  return { dir, head: git(dir, 'rev-parse', 'HEAD') };
}

const PASS = { name: 'test', state: 'SUCCESS', bucket: 'pass', link: 'https://github.com/o/r/actions/runs/11/job/21' };

function scenario(head, over = {}) {
  return {
    pr: { number: 7, url: 'https://github.com/o/r/pull/7', headRefOid: head, headRefName: 'task/x', mergeable: 'MERGEABLE', mergeStateStatus: 'CLEAN', baseRefName: 'main', ...(over.pr || {}) },
    checks: [PASS],
    ...Object.fromEntries(Object.entries(over).filter(([k]) => k !== 'pr')),
  };
}

function ready(dir, sc, args = [], env = {}) {
  const f = path.join(tmpdir('gh-scenario-'), 'scenario.json');
  fs.writeFileSync(f, JSON.stringify(sc));
  const r = cli(dir, ['ship', 'ready', '--pr', '7', ...args], undefined, { PATH: `${STUB}:${process.env.PATH}`, GH_READY_SCENARIO: f, ...env });
  const calls = fs.existsSync(`${f}.calls`) ? fs.readFileSync(`${f}.calls`, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
  return { ...r, calls };
}

// ------------------------------------------------------------------ exit 0

test('exit 0: every check passed, no conflict, not behind, PR head = local HEAD', () => {
  const { dir, head } = setup();
  const skip = { name: 'docs', state: 'SKIPPED', bucket: 'skipping', link: '' };
  const r = ready(dir, scenario(head, { checks: [PASS, skip] }));
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.equal(r.json.ok, true);
  assert.equal(r.json.exit, 0);
  assert.equal(r.json.pr, 7);
  assert.equal(r.json.url, 'https://github.com/o/r/pull/7');
  assert.deepEqual(r.json.head, { pr: head, local: head });
  assert.deepEqual(r.json.reasons, []);
  assert.deepEqual(r.json.checks.map((c) => [c.name, c.bucket]), [['test', 'pass'], ['docs', 'skipping']]);
  assert.equal(r.json.polls, 1);
});

test('exit 0: a PR with no checks is ready, with a note that no checks ran', () => {
  const { dir, head } = setup();
  const r = ready(dir, scenario(head, { checks: [] }));
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.deepEqual(r.json.checks, []);
  assert.ok(r.json.notes.some((n) => /no checks ran/i.test(n)), JSON.stringify(r.json.notes));
});

// ------------------------------------------------------------------ exit 1

test('exit 1 lists every cause that applies: failing check, conflict, behind base, head mismatch', () => {
  const { dir, head } = setup();
  const failing = { name: 'lint', state: 'FAILURE', bucket: 'fail', link: 'https://github.com/o/r/actions/runs/11/job/22' };
  const r = ready(dir, scenario(head, {
    pr: { headRefOid: 'f'.repeat(40), mergeable: 'CONFLICTING', mergeStateStatus: 'BEHIND' },
    checks: [PASS, failing], logs: { 22: 'boom\n' },
  }));
  assert.equal(r.code, 1, r.stdout + r.stderr);
  assert.equal(r.json.ok, false);
  assert.equal(r.json.exit, 1);
  const kinds = r.json.reasons.map((x) => x.kind).sort();
  assert.deepEqual(kinds, ['behind', 'conflict', 'failing_check', 'head_mismatch']);
  const fc = r.json.reasons.find((x) => x.kind === 'failing_check');
  assert.equal(fc.check, 'lint');
  assert.equal(fc.link, failing.link);
  assert.match(r.json.reasons.find((x) => x.kind === 'head_mismatch').detail, new RegExp(head.slice(0, 12)));
});

test('exit 1 for each cause on its own', () => {
  const { dir, head } = setup();
  const cases = {
    failing_check: { checks: [PASS, { name: 'build', state: 'FAILURE', bucket: 'fail', link: 'https://github.com/o/r/actions/runs/12' }] },
    cancelled_check: { checks: [{ name: 'build', state: 'CANCELLED', bucket: 'cancel', link: 'https://github.com/o/r/actions/runs/12' }] },
    conflict: { pr: { mergeable: 'CONFLICTING', mergeStateStatus: 'DIRTY' } },
    behind: { pr: { mergeStateStatus: 'BEHIND' } },
    head_mismatch: { pr: { headRefOid: '0'.repeat(40) } },
  };
  for (const [name, over] of Object.entries(cases)) {
    const r = ready(dir, scenario(head, over));
    assert.equal(r.code, 1, `${name}: ${r.stdout}${r.stderr}`);
    const want = name === 'cancelled_check' ? 'failing_check' : name;
    assert.deepEqual(r.json.reasons.map((x) => x.kind), [want], name);
  }
});

test('each failing check carries a log_tail (last 200 lines of gh run view --log-failed), or a note', () => {
  const { dir, head } = setup();
  const log = Array.from({ length: 300 }, (_, i) => `line ${i + 1}`).join('\n') + '\n';
  const withJob = { name: 'test', state: 'FAILURE', bucket: 'fail', link: 'https://github.com/o/r/actions/runs/11/job/22' };
  const runOnly = { name: 'e2e', state: 'FAILURE', bucket: 'fail', link: 'https://github.com/o/r/actions/runs/33' };
  const noLog = { name: 'lint', state: 'FAILURE', bucket: 'fail', link: 'https://github.com/o/r/actions/runs/44/job/45' };
  const external = { name: 'ci/other', state: 'FAILURE', bucket: 'fail', link: 'https://ci.example.com/build/9' };
  const r = ready(dir, scenario(head, { checks: [withJob, runOnly, noLog, external], logs: { 22: log, 33: 'e2e broke\n' } }));
  assert.equal(r.code, 1, r.stdout + r.stderr);
  const by = Object.fromEntries(r.json.checks.map((c) => [c.name, c]));
  const tail = by.test.log_tail.split('\n');
  assert.equal(tail.length, 200);
  assert.equal(tail[0], 'line 101');
  assert.equal(tail[199], 'line 300');
  assert.equal(by.e2e.log_tail, 'e2e broke');
  for (const n of ['lint', 'ci/other']) {
    assert.equal(by[n].log_tail, null, n);
    assert.match(by[n].log_note, /could not/i, n);
  }
  assert.equal(by['ci/other'].log_note.includes('no GitHub Actions run'), true);
  assert.ok(r.calls.some((c) => c.join(' ') === 'run view --job 22 --log-failed'), JSON.stringify(r.calls));
  assert.ok(r.calls.some((c) => c.join(' ') === 'run view 33 --log-failed'), JSON.stringify(r.calls));
  assert.equal(r.json.exit, 1, 'a log that cannot be fetched does not change the exit code');
});

// ------------------------------------------------------------------ exit 3 and --wait

test('exit 3 without --wait while a check is pending or mergeable is UNKNOWN', () => {
  const { dir, head } = setup();
  const pending = { name: 'test', state: 'IN_PROGRESS', bucket: 'pending', link: 'https://github.com/o/r/actions/runs/11/job/21' };
  let r = ready(dir, scenario(head, { checks: [PASS, pending] }));
  assert.equal(r.code, 3, r.stdout + r.stderr);
  assert.equal(r.json.exit, 3);
  assert.equal(r.json.polls, 1);
  r = ready(dir, scenario(head, { pr: { mergeable: 'UNKNOWN', mergeStateStatus: 'UNKNOWN' } }));
  assert.equal(r.code, 3, r.stdout + r.stderr);
});

test('exit 1 takes precedence over a pending check', () => {
  const { dir, head } = setup();
  const pending = { name: 'slow', state: 'IN_PROGRESS', bucket: 'pending', link: '' };
  const failing = { name: 'fast', state: 'FAILURE', bucket: 'fail', link: '' };
  const r = ready(dir, scenario(head, { checks: [pending, failing] }));
  assert.equal(r.code, 1, r.stdout + r.stderr);
});

test('--wait defaults to a 30 s interval and a 30 min cap, and returns at once when nothing is pending', () => {
  const { dir, head } = setup();
  const r = ready(dir, scenario(head), ['--wait']);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.deepEqual(r.json.wait, { interval_sec: 30, timeout_sec: 1800 });
  assert.equal(r.json.polls, 1);
});

test('--wait polls until the checks finish: exit 0 or 1', () => {
  const { dir, head } = setup();
  const pending = { ...PASS, state: 'IN_PROGRESS', bucket: 'pending' };
  let r = ready(dir, scenario(head, { checks_seq: [[pending], [pending], [PASS]] }), ['--wait', '--interval', '0', '--timeout', '5']);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.equal(r.json.polls, 3);
  assert.deepEqual(r.json.wait, { interval_sec: 0, timeout_sec: 5 });
  r = ready(dir, scenario(head, { checks_seq: [[pending], [{ ...PASS, state: 'FAILURE', bucket: 'fail' }]] }), ['--wait', '--interval', '0', '--timeout', '5']);
  assert.equal(r.code, 1, r.stdout + r.stderr);
  assert.equal(r.json.polls, 2);
});

test('--wait exits 3 at the cap, and honours --interval', () => {
  const { dir, head } = setup();
  const pending = { ...PASS, state: 'IN_PROGRESS', bucket: 'pending' };
  const t0 = Date.now();
  let r = ready(dir, scenario(head, { checks: [pending] }), ['--wait', '--interval', '0', '--timeout', '1']);
  assert.equal(r.code, 3, r.stdout + r.stderr);
  assert.ok(Date.now() - t0 >= 1000, 'waited for the 1 s cap');
  assert.ok(r.json.polls > 1, `polled ${r.json.polls} times`);
  assert.ok(r.json.notes.some((n) => /still running after 1 s/.test(n)), JSON.stringify(r.json.notes));
  r = ready(dir, scenario(head, { checks: [pending] }), ['--wait', '--interval', '1', '--timeout', '1']);
  assert.equal(r.code, 3, r.stdout + r.stderr);
  assert.ok(r.json.polls >= 2 && r.json.polls <= 3, `a 1 s interval over a 1 s cap polls 2 times, got ${r.json.polls}`);
});

// ------------------------------------------------------------------ exit 4

test('exit 4 when gh is missing', () => {
  const { dir, head } = setup();
  const bin = tmpdir('only-git-');
  const gitPath = spawnSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).stdout.trim();
  fs.symlinkSync(gitPath, path.join(bin, 'git'));
  const r = ready(dir, scenario(head), [], { PATH: bin });
  assert.equal(r.code, 4, r.stdout + r.stderr);
  assert.equal(r.json.exit, 4);
  assert.match(r.json.reasons[0].detail, /gh is not installed/);
});

test('exit 4 when gh auth fails or the PR does not exist', () => {
  const { dir, head } = setup();
  let r = ready(dir, { ...scenario(head), auth: false });
  assert.equal(r.code, 4, r.stdout + r.stderr);
  assert.equal(r.json.reasons[0].kind, 'unreadable');
  assert.match(r.json.reasons[0].detail, /auth/i);
  r = ready(dir, { ...scenario(head), pr: null });
  assert.equal(r.code, 4, r.stdout + r.stderr);
  assert.match(r.json.reasons[0].detail, /PR #7/);
});

// ------------------------------------------------------------------ review threads

test('unresolved review threads are listed and do not change the exit code', () => {
  const { dir, head } = setup();
  const threads = [
    { isResolved: false, path: 'lib/a.js', line: 3, author: 'rev', body: 'Please rename this.' },
    { isResolved: true, path: 'lib/b.js', line: 9, author: 'rev', body: 'Done already.' },
  ];
  let r = ready(dir, scenario(head, { threads }));
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.deepEqual(r.json.review_threads, [{ path: 'lib/a.js', line: 3, author: 'rev', body: 'Please rename this.' }]);
  r = ready(dir, scenario(head, { threads, checks: [{ ...PASS, bucket: 'fail' }] }));
  assert.equal(r.code, 1);
  assert.equal(r.json.review_threads.length, 1);
  r = ready(dir, scenario(head, { threads_error: true }));
  assert.equal(r.code, 0, 'a failed review-thread read is a note, not a failure');
  assert.ok(r.json.notes.some((n) => /review threads/i.test(n)));
});

test('missing --pr is a usage error, not a readiness verdict', () => {
  const { dir } = setup();
  const r = cli(dir, ['ship', 'ready']);
  assert.equal(r.code, 2);
  assert.match(r.json.error, /--pr/);
});
