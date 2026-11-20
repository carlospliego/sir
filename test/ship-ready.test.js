'use strict';
// `sir ship ready --pr N`: is an open PR ready to merge? Exit 0 ready, 1 not ready (reasons), 3 still running,
// 4 the PR cannot be read. Every case runs against a scenario gh stub on PATH; nothing touches the network.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { mkRepo, cli, git, gitEnv, tmpdir, ROOT } = require('./helpers');
const ship = require('../lib/ship');

const STUB = path.join(__dirname, 'fixtures', 'gh-ready-stub');
const SHIP = path.join(__dirname, '..', 'lib', 'ship.js');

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
  return { ...r, calls: readCalls(f) };
}

function readCalls(f) {
  return fs.existsSync(`${f}.calls`) ? fs.readFileSync(`${f}.calls`, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
}

// lib/ship.js ready() in a child process with the stub on PATH. The CLI refuses an --interval below 5 s;
// the library takes any interval, so --wait timing tests run here without real 5 s sleeps.
function readyLib(dir, sc, opts = {}) {
  const f = path.join(tmpdir('gh-scenario-'), 'scenario.json');
  fs.writeFileSync(f, JSON.stringify(sc));
  const code = `const r = require(${JSON.stringify(SHIP)}).ready(process.cwd(), ${JSON.stringify({ pr: 7, wait: true, ...opts })}); process.stdout.write(JSON.stringify(r)); process.exitCode = r.exit;`;
  const t0 = Date.now();
  const r = spawnSync(process.execPath, ['-e', code], { cwd: dir, encoding: 'utf8', env: { ...gitEnv(), PATH: `${STUB}:${process.env.PATH}`, GH_READY_SCENARIO: f } });
  const ms = Date.now() - t0;
  let json = null;
  try { json = JSON.parse(r.stdout); } catch { /* not JSON */ }
  return { code: r.status, stdout: r.stdout, stderr: r.stderr, json, calls: readCalls(f), ms };
}

const runViews = (calls) => calls.filter((c) => c[0] === 'run' && c[1] === 'view').map((c) => c.join(' '));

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

const ago = (sec) => new Date(Date.now() - sec * 1000).toISOString();

test('exit 0: a PR with no checks 120 s after its last push and update is ready, with a note that no checks ran', () => {
  const { dir, head } = setup();
  const r = ready(dir, scenario(head, { checks: [], pr: { updatedAt: ago(600), commits: [{ oid: head, committedDate: ago(900) }] } }));
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.deepEqual(r.json.checks, []);
  assert.ok(r.json.notes.some((n) => /no checks ran/i.test(n)), JSON.stringify(r.json.notes));
  // A stage session once refused to merge this as "vacuous" green: the output says plainly that it is ready.
  assert.equal(r.json.ci, 'none');
  assert.ok(r.json.notes.some((n) => /ready to merge/.test(n)), JSON.stringify(r.json.notes));
});

test('exit 3: a PR with no checks within 120 s of its head commit push or its last update is still running', () => {
  const { dir, head } = setup();
  const cases = {
    'head commit pushed 10 s ago': { updatedAt: ago(600), commits: [{ oid: head, committedDate: ago(10) }] },
    'PR updated 10 s ago': { updatedAt: ago(10), commits: [{ oid: head, committedDate: ago(900) }] },
  };
  for (const [name, pr] of Object.entries(cases)) {
    const r = ready(dir, scenario(head, { checks: [], pr }));
    assert.equal(r.code, 3, `${name}: ${r.stdout}${r.stderr}`);
    assert.equal(r.json.exit, 3, name);
    assert.deepEqual(r.json.reasons, [], name);
    assert.ok(r.json.notes.some((n) => /no checks yet/i.test(n) && /120 s/.test(n)), `${name}: ${JSON.stringify(r.json.notes)}`);
  }
  assert.ok(ready(dir, scenario(head, { checks: [], pr: cases['PR updated 10 s ago'] })).calls
    .some((c) => c[0] === 'pr' && c[1] === 'view' && /updatedAt/.test(c.join(' ')) && /commits/.test(c.join(' '))), 'pr view asks for updatedAt and commits');
});

test('--wait: a PR with no checks keeps polling until the 120 s window has passed, then is ready', () => {
  const { dir, head } = setup();
  const r = readyLib(dir, scenario(head, { checks: [], pr: { updatedAt: ago(119), commits: [{ oid: head, committedDate: ago(900) }] } }), { intervalSec: 1, timeoutSec: 10 });
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.ok(r.json.polls >= 2, `polled ${r.json.polls} times`);
  assert.ok(r.json.notes.some((n) => /no checks ran/i.test(n)), JSON.stringify(r.json.notes));
});

// A bare origin whose branch task/x is at `sha`.
function withOrigin(dir, sha) {
  const remote = path.join(tmpdir('sir-origin-'), 'origin.git');
  git(path.dirname(remote), 'init', '-q', '--bare', '-b', 'main', remote);
  git(dir, 'remote', 'add', 'origin', remote);
  git(dir, 'push', '-q', 'origin', `${sha}:refs/heads/task/x`);
}

test('exit 3, not 1: the PR head lags local HEAD while the remote branch already equals local HEAD', () => {
  const { dir, head: old } = setup();
  fs.writeFileSync(path.join(dir, 'b.txt'), 'b\n');
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'fix');
  const head = git(dir, 'rev-parse', 'HEAD');
  withOrigin(dir, head);
  let r = ready(dir, scenario(head, { pr: { headRefOid: old } }));
  assert.equal(r.code, 3, r.stdout + r.stderr);
  assert.deepEqual(r.json.reasons, []);
  assert.ok(r.json.notes.some((n) => /not caught up/i.test(n)), JSON.stringify(r.json.notes));

  // The remote branch is still at the old commit: a real mismatch, exit 1.
  const lagging = setup();
  fs.writeFileSync(path.join(lagging.dir, 'b.txt'), 'b\n');
  git(lagging.dir, 'add', '-A');
  git(lagging.dir, 'commit', '-q', '-m', 'unpushed');
  withOrigin(lagging.dir, lagging.head);
  r = ready(lagging.dir, scenario(git(lagging.dir, 'rev-parse', 'HEAD'), { pr: { headRefOid: lagging.head } }));
  assert.equal(r.code, 1, r.stdout + r.stderr);
  assert.deepEqual(r.json.reasons.map((x) => x.kind), ['head_mismatch']);
});

// ------------------------------------------------------------------ PR state

test('a CLOSED PR exits 1 with the reason `closed`; a MERGED PR exits 0 with the note `merged`', () => {
  const { dir, head } = setup();
  let r = ready(dir, scenario(head, { pr: { state: 'CLOSED' } }));
  assert.equal(r.code, 1, r.stdout + r.stderr);
  assert.deepEqual(r.json.reasons.map((x) => x.kind), ['closed']);
  r = ready(dir, scenario(head, { pr: { state: 'CLOSED', mergeable: 'UNKNOWN', mergeStateStatus: 'UNKNOWN' } }));
  assert.equal(r.code, 1, 'a closed PR is not "still running" when GitHub stops computing mergeability');
  assert.deepEqual(r.json.reasons.map((x) => x.kind), ['closed']);

  r = ready(dir, scenario(head, { pr: { state: 'MERGED' } }));
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.equal(r.json.ok, true);
  assert.ok(r.json.notes.includes('merged'), JSON.stringify(r.json.notes));
  r = ready(dir, scenario(head, { pr: { state: 'MERGED', mergeable: 'UNKNOWN', mergeStateStatus: 'UNKNOWN', headRefOid: '0'.repeat(40) } }));
  assert.equal(r.code, 0, 'a merged PR is done, whatever its mergeability or head');
  assert.ok(r.json.notes.includes('merged'));

  r = ready(dir, scenario(head, { pr: { state: 'OPEN' } }));
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.ok(ready(dir, scenario(head)).calls.some((c) => c[0] === 'pr' && c[1] === 'view' && /\bstate\b/.test(c.join(' '))), 'pr view asks for state');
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

test('failed-check logs are fetched once per distinct run or job id', () => {
  const { dir, head } = setup();
  const f = (name, link) => ({ name, state: 'FAILURE', bucket: 'fail', link });
  const checks = [
    f('e2e (a)', 'https://github.com/o/r/actions/runs/33'), f('e2e (b)', 'https://github.com/o/r/actions/runs/33'),
    f('test', 'https://github.com/o/r/actions/runs/11/job/22'), f('test (retry)', 'https://github.com/o/r/actions/runs/11/job/22'),
    f('lint', 'https://github.com/o/r/actions/runs/11/job/24'),
  ];
  const r = ready(dir, scenario(head, { checks, logs: { 33: 'e2e broke\n', 22: 'test broke\n', 24: 'lint broke\n' } }));
  assert.equal(r.code, 1, r.stdout + r.stderr);
  assert.deepEqual(runViews(r.calls).sort(), ['run view --job 22 --log-failed', 'run view --job 24 --log-failed', 'run view 33 --log-failed']);
  assert.deepEqual(r.json.checks.map((c) => c.log_tail), ['e2e broke', 'e2e broke', 'test broke', 'test broke', 'lint broke']);
});

test('at most 5 failing checks get a log_tail; the rest are named in notes', () => {
  const { dir, head } = setup();
  assert.equal(ship.LOG_TAIL_MAX_CHECKS, 5);
  const checks = Array.from({ length: 7 }, (_, i) => ({ name: `job-${i + 1}`, state: 'FAILURE', bucket: 'fail', link: `https://github.com/o/r/actions/runs/9/job/${101 + i}` }));
  const logs = Object.fromEntries(checks.map((_, i) => [101 + i, `job ${i + 1} broke\n`]));
  const r = ready(dir, scenario(head, { checks, logs }));
  assert.equal(r.code, 1, r.stdout + r.stderr);
  assert.equal(r.json.reasons.length, 7, 'every failing check is still a reason');
  assert.equal(runViews(r.calls).length, 5, JSON.stringify(runViews(r.calls)));
  assert.deepEqual(r.json.checks.slice(0, 5).map((c) => c.log_tail), [1, 2, 3, 4, 5].map((n) => `job ${n} broke`));
  for (const c of r.json.checks.slice(5)) {
    assert.equal(c.log_tail, null, c.name);
    assert.match(c.log_note, /not fetched/i, c.name);
  }
  assert.ok(r.json.notes.some((n) => /job-6/.test(n) && /job-7/.test(n) && !/job-5\b/.test(n)), JSON.stringify(r.json.notes));
});

test('tailLines keeps the last n lines without splitting the whole log', () => {
  assert.equal(ship.tailLines('a\nb\nc\n', 200), 'a\nb\nc');
  assert.equal(ship.tailLines('\n\n  a\nb  \n\n', 200), 'a\nb');
  assert.equal(ship.tailLines('only', 200), 'only');
  assert.equal(ship.tailLines('', 200), '');
  const big = Array.from({ length: 100000 }, (_, i) => `line ${i + 1}`).join('\n') + '\n';
  const split = String.prototype.split;
  let splitBig = 0;
  // Count split() calls on (nearly) the whole log while tailLines runs.
  String.prototype.split = function (...a) { if (this.length >= big.length - 1) splitBig += 1; return split.apply(this, a); };
  let tail;
  try { tail = ship.tailLines(big, 200); } finally { String.prototype.split = split; }
  assert.equal(splitBig, 0, 'the whole log is never split');
  const lines = tail.split('\n');
  assert.equal(lines.length, 200);
  assert.equal(lines[0], 'line 99801');
  assert.equal(lines[199], 'line 100000');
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

test('--wait defaults to the exported interval and cap (30 s, 30 min), and returns at once when nothing is pending', () => {
  assert.equal(ship.READY_INTERVAL_SEC, 30);
  assert.equal(ship.READY_TIMEOUT_SEC, 1800);
  const { dir, head } = setup();
  const r = ready(dir, scenario(head), ['--wait']);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.deepEqual(r.json.wait, { interval_sec: ship.READY_INTERVAL_SEC, timeout_sec: ship.READY_TIMEOUT_SEC });
  assert.equal(r.json.polls, 1);
});

test('the CLI takes the documented defaults from lib/ship.js, not its own literals', () => {
  const src = fs.readFileSync(path.join(ROOT, 'bin', 'commands', 'ship.js'), 'utf8');
  const cmd = src.slice(src.indexOf("cmd('ship ready'"), src.indexOf("cmd('ship pr'"));
  assert.match(cmd, /ship\.READY_INTERVAL_SEC/);
  assert.match(cmd, /ship\.READY_TIMEOUT_SEC/);
  assert.doesNotMatch(cmd, /\b(30|1800)\b/, 'no hard-coded interval or cap in the ship ready command');
});

test('skills/ship/SKILL.md states the same default interval and cap as lib/ship.js', () => {
  const skill = fs.readFileSync(path.join(ROOT, 'skills', 'ship', 'SKILL.md'), 'utf8');
  assert.ok(skill.includes(`polls every ${ship.READY_INTERVAL_SEC} s`), `SKILL.md says it polls every ${ship.READY_INTERVAL_SEC} s`);
  assert.ok(skill.includes(`default cap is ${ship.READY_TIMEOUT_SEC} s`), `SKILL.md says the default cap is ${ship.READY_TIMEOUT_SEC} s`);
  assert.ok(skill.includes(`up to ${ship.READY_TIMEOUT_SEC / 60} minutes in total`), `SKILL.md budgets ${ship.READY_TIMEOUT_SEC / 60} minutes in total`);
});

test('--wait polls until the checks finish: exit 0 or 1', () => {
  const { dir, head } = setup();
  const pending = { ...PASS, state: 'IN_PROGRESS', bucket: 'pending' };
  let r = readyLib(dir, scenario(head, { checks_seq: [[pending], [pending], [PASS]] }), { intervalSec: 0, timeoutSec: 5 });
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.equal(r.json.polls, 3);
  assert.deepEqual(r.json.wait, { interval_sec: 0, timeout_sec: 5 });
  r = readyLib(dir, scenario(head, { checks_seq: [[pending], [{ ...PASS, state: 'FAILURE', bucket: 'fail' }]] }), { intervalSec: 0, timeoutSec: 5 });
  assert.equal(r.code, 1, r.stdout + r.stderr);
  assert.equal(r.json.polls, 2);
});

test('--wait keeps polling while a check is pending even when another has failed, then lists every failing check', () => {
  const { dir, head } = setup();
  const lintFail = { name: 'lint', state: 'FAILURE', bucket: 'fail', link: 'https://github.com/o/r/actions/runs/11/job/22' };
  const testPending = { name: 'test', state: 'IN_PROGRESS', bucket: 'pending', link: 'https://github.com/o/r/actions/runs/11/job/23' };
  const testFail = { ...testPending, state: 'FAILURE', bucket: 'fail' };
  const r = readyLib(dir, scenario(head, { checks_seq: [[lintFail, testPending], [lintFail, testPending], [lintFail, testFail]], logs: { 22: 'lint broke\n', 23: 'test broke\n' } }), { intervalSec: 0, timeoutSec: 10 });
  assert.equal(r.code, 1, r.stdout + r.stderr);
  assert.equal(r.json.polls, 3, 'stopped only when no check was pending');
  assert.deepEqual(r.json.reasons.map((x) => [x.kind, x.check]), [['failing_check', 'lint'], ['failing_check', 'test']]);
  assert.deepEqual(r.json.checks.map((c) => c.log_tail), ['lint broke', 'test broke']);
});

test('--wait at the cap with a failing check and a pending one exits 1 listing the failing check', () => {
  const { dir, head } = setup();
  const lintFail = { name: 'lint', state: 'FAILURE', bucket: 'fail', link: '' };
  const testPending = { name: 'test', state: 'IN_PROGRESS', bucket: 'pending', link: '' };
  const r = readyLib(dir, scenario(head, { checks: [lintFail, testPending] }), { intervalSec: 0, timeoutSec: 1 });
  assert.equal(r.code, 1, r.stdout + r.stderr);
  assert.ok(r.ms >= 1000, `kept polling until the 1 s cap (${r.ms} ms)`);
  assert.deepEqual(r.json.reasons.map((x) => [x.kind, x.check]), [['failing_check', 'lint']]);
  assert.ok(r.json.notes.some((n) => /still running after 1 s/.test(n) && /test/.test(n)), JSON.stringify(r.json.notes));
});

test('--wait stops at once for a reason waiting cannot fix, even while a check is pending', () => {
  const { dir, head } = setup();
  const pending = { ...PASS, state: 'IN_PROGRESS', bucket: 'pending' };
  const r = readyLib(dir, scenario(head, { checks: [pending], pr: { mergeable: 'CONFLICTING', mergeStateStatus: 'DIRTY' } }), { intervalSec: 0, timeoutSec: 5 });
  assert.equal(r.code, 1, r.stdout + r.stderr);
  assert.equal(r.json.polls, 1);
  assert.deepEqual(r.json.reasons.map((x) => x.kind), ['conflict']);
});

// The cap is checked against the clock, so it must hold however long one poll takes (a loaded runner, a slow gh).
test('--wait exits 3 at the cap, however long one poll takes', () => {
  const { dir, head } = setup();
  const pending = { ...PASS, state: 'IN_PROGRESS', bucket: 'pending' };
  for (const delay of [0, 1100]) {
    const r = readyLib(dir, scenario(head, { checks: [pending], delay_ms: delay }), { intervalSec: 0, timeoutSec: 1 });
    assert.equal(r.code, 3, `poll delay ${delay} ms: ${r.stdout}${r.stderr}`);
    assert.ok(r.ms >= 1000, `poll delay ${delay} ms: waited for the 1 s cap (${r.ms} ms)`);
    assert.ok(r.json.polls >= 1, `poll delay ${delay} ms: polled ${r.json.polls} times`);
    assert.ok(r.json.notes.some((n) => /still running after 1 s/.test(n)), `poll delay ${delay} ms: ${JSON.stringify(r.json.notes)}`);
  }
});

test('--wait honours the interval: never more than one poll per interval, plus the last', () => {
  const { dir, head } = setup();
  const pending = { ...PASS, state: 'IN_PROGRESS', bucket: 'pending' };
  // A 1 s interval over a 2 s cap polls at about 0, 1 and 2 s: at most 3 polls; slow polls only make it fewer.
  const r = readyLib(dir, scenario(head, { checks: [pending] }), { intervalSec: 1, timeoutSec: 2 });
  assert.equal(r.code, 3, r.stdout + r.stderr);
  assert.ok(r.json.polls >= 1 && r.json.polls <= 3, `polled ${r.json.polls} times`);
  assert.ok(r.ms >= 2000, `waited for the 2 s cap (${r.ms} ms)`);
});

// ------------------------------------------------------------------ usage errors (exit 2)

test('bad --pr, --interval or --timeout values exit 2 with a usage error, before gh is called and with no stack trace', () => {
  const { dir, head } = setup();
  const cases = {
    'interval below 5': ['--wait', '--interval', '4'],
    'interval 0': ['--wait', '--interval', '0'],
    'interval -1': ['--wait', '--interval', '-1'],
    'interval with no value (last)': ['--wait', '--interval'],
    'interval with no value (before a flag)': ['--interval', '--wait'],
    'interval not a number': ['--wait', '--interval', 'abc'],
    'interval empty': ['--wait', '--interval='],
    'timeout x': ['--wait', '--timeout', 'x'],
    'timeout -1': ['--wait', '--timeout', '-1'],
    'timeout with no value': ['--wait', '--timeout'],
  };
  for (const [name, args] of Object.entries(cases)) {
    const r = ready(dir, scenario(head), args);
    assert.equal(r.code, 2, `${name}: ${r.stdout}${r.stderr}`);
    assert.match(r.json.error, /^usage: ship ready/, name);
    assert.match(r.json.error, name.startsWith('interval') ? /--interval/ : /--timeout/, name);
    assert.doesNotMatch(r.stdout + r.stderr, /\n\s+at /, `${name}: no stack trace`);
    assert.equal(r.json.reasons, undefined, `${name}: a usage error is not a readiness verdict`);
    assert.deepEqual(r.calls, [], `${name}: gh is never called`);
  }
  for (const pr of ['abc', '-1', '7x']) {
    const r = cli(dir, ['ship', 'ready', '--pr', pr]);
    assert.equal(r.code, 2, `--pr ${pr}: ${r.stdout}${r.stderr}`);
    assert.match(r.json.error, /^usage: ship ready --pr N/, `--pr ${pr}`);
    assert.doesNotMatch(r.stdout + r.stderr, /\n\s+at /, `--pr ${pr}: no stack trace`);
  }
});

test('--interval 5 (the minimum) and --timeout 0 are accepted', () => {
  const { dir, head } = setup();
  assert.equal(ship.READY_MIN_INTERVAL_SEC, 5);
  const r = ready(dir, scenario(head), ['--wait', '--interval', '5', '--timeout', '0']);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.deepEqual(r.json.wait, { interval_sec: 5, timeout_sec: 0 });
});

test('the help text and the lib/ship.js exit-code comment list exit 2 (usage error)', () => {
  const r = cli(ROOT, []); // no command prints the help
  const line = `${r.stdout}`.split('\n').find((l) => /^\s*ship ready\s/.test(l)) || '';
  assert.match(line, /\b2 usage error\b/, line);
  for (const n of [0, 1, 3, 4]) assert.match(line, new RegExp(`\\b${n} `), `help lists exit ${n}`);
  const src = fs.readFileSync(SHIP, 'utf8');
  const comment = src.split('\n').find((l) => /^\/\/ Exit codes:/.test(l)) || '';
  assert.match(comment, /\b2 usage error\b/, comment);
});

test('skills/ship/SKILL.md: exit 1 without a `reasons` array is an error, not a repair trigger', () => {
  const skill = fs.readFileSync(path.join(ROOT, 'skills', 'ship', 'SKILL.md'), 'utf8');
  assert.match(skill, /exit 1 without a `reasons` array[^\n]*is an error, not a repair trigger/i);
  assert.match(skill, /\*\*exit 2\*\*/, 'exit 2 (usage error) has its own branch');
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

test('exit 4 when `pr view` succeeds but `pr checks` fails with an error other than "no checks reported"', () => {
  const { dir, head } = setup();
  for (const err of ['GraphQL: API rate limit exceeded', 'HTTP 502: Bad Gateway']) {
    const r = ready(dir, scenario(head, { checks_error: err }));
    assert.equal(r.code, 4, `${err}: ${r.stdout}${r.stderr}`);
    assert.equal(r.json.ok, false);
    assert.deepEqual(r.json.reasons.map((x) => x.kind), ['unreadable']);
    assert.match(r.json.reasons[0].detail, /checks for PR #7 could not be read/);
    assert.ok(r.calls.some((c) => c[0] === 'pr' && c[1] === 'view'), 'pr view ran first');
  }
});

test('--wait retries an unreadable poll after a successful one; exit 4 only on the first poll or 3 unreadable polls in a row', () => {
  const { dir, head } = setup();
  const pending = { ...PASS, state: 'IN_PROGRESS', bucket: 'pending' };
  const e = 'HTTP 502: Bad Gateway';
  const opts = { intervalSec: 0, timeoutSec: 20 };
  // pr checks fails twice, then the checks pass.
  let r = readyLib(dir, scenario(head, { checks_seq: [[pending], e, e, [PASS]] }), opts);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.equal(r.json.polls, 4);
  assert.ok(r.json.notes.some((n) => /could not be read/i.test(n) && /retried/i.test(n)), JSON.stringify(r.json.notes));
  // pr view fails twice (polls 2 and 3), then the checks pass.
  r = readyLib(dir, scenario(head, { checks_seq: [[pending], [PASS]], view_fail_calls: [2, 3] }), opts);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.equal(r.json.polls, 4);
  // A good poll resets the count: 2 + 2 unreadable polls never reach 3 in a row.
  r = readyLib(dir, scenario(head, { checks_seq: [[pending], e, e, [pending], e, e, [PASS]] }), opts);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.equal(r.json.polls, 7);
  // 3 unreadable polls in a row: exit 4.
  r = readyLib(dir, scenario(head, { checks_seq: [[pending], e, e, e, [PASS]] }), opts);
  assert.equal(r.code, 4, r.stdout + r.stderr);
  assert.equal(r.json.polls, 4);
  assert.deepEqual(r.json.reasons.map((x) => x.kind), ['unreadable']);
  assert.match(r.json.reasons[0].detail, /502/);
  // The first poll unreadable: exit 4 at once, from pr view or from pr checks.
  for (const sc of [{ view_fail_calls: [1] }, { checks_seq: [e, [PASS]] }]) {
    r = readyLib(dir, scenario(head, sc), opts);
    assert.equal(r.code, 4, `${JSON.stringify(sc)}: ${r.stdout}${r.stderr}`);
    assert.equal(r.json.polls, 1, JSON.stringify(sc));
  }
});

test('--wait reaching the cap during unreadable polls reports the last readable state, not exit 4', () => {
  const { dir, head } = setup();
  const pending = { ...PASS, state: 'IN_PROGRESS', bucket: 'pending' };
  // A 1 s interval over a 1.5 s cap leaves room for at most 2 polls after the first: never 3 unreadable in a row.
  const r = readyLib(dir, scenario(head, { checks_seq: [[pending], 'HTTP 502: Bad Gateway'] }), { intervalSec: 1, timeoutSec: 1.5 });
  assert.equal(r.code, 3, r.stdout + r.stderr);
  assert.deepEqual(r.json.reasons, []);
  assert.deepEqual(r.json.checks.map((c) => c.bucket), ['pending']);
  assert.ok(r.json.notes.some((n) => /could not be read/i.test(n)), JSON.stringify(r.json.notes));
});

// ------------------------------------------------------------------ review threads

test('unresolved review threads are listed as path, line and author only, and do not change the exit code', () => {
  const { dir, head } = setup();
  const threads = [
    { isResolved: false, path: 'lib/a.js', line: 3, author: 'rev', body: 'Please rename this.' },
    { isResolved: true, path: 'lib/b.js', line: 9, author: 'rev', body: 'Done already.' },
  ];
  let r = ready(dir, scenario(head, { threads }));
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.deepEqual(r.json.review_threads, [{ path: 'lib/a.js', line: 3, author: 'rev' }]);
  assert.ok(!r.stdout.includes('Please rename this.'), 'the comment body is never in the output');
  const query = r.calls.find((c) => c[0] === 'api' && c[1] === 'graphql').find((x) => x.startsWith('query='));
  assert.doesNotMatch(query, /\bbody\b/, 'the comment body is not even fetched');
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
