'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { initRepo, cli, git, tmpdir, gitEnv, CLI } = require('./helpers');
const journal = require('../lib/journal');
const lease = require('../lib/lease');

const contract = (t) => ({ title: t, goal: 'A goal that is long enough.', acceptance_criteria: ['returns 2 for subtract(5, 3)'] });

test('journal: done replays, in-progress blocks, failures may retry', () => {
  const runs = path.join(tmpdir(), 'runs');
  let n = 0;
  const r1 = journal.once(runs, 'k1', 'op', () => ({ ok: true, v: ++n }));
  const r2 = journal.once(runs, 'k1', 'op', () => ({ ok: true, v: ++n }));
  assert.deepEqual([r1.replayed, r2.replayed, r2.result.v, n], [false, true, 1, 1]);
  fs.appendFileSync(path.join(runs, 'journal.jsonl'), JSON.stringify({ key: 'k2', op: 'op', status: 'claimed', at: new Date().toISOString() }) + '\n');
  assert.throws(() => journal.once(runs, 'k2', 'op', () => ({ ok: true })), /in progress/);
  assert.equal(journal.once(runs, 'k2', 'op', () => ({ ok: true }), { now: Date.now() + 3600e3 }).replayed, false, 'stale claim can be retried');
  assert.throws(() => journal.once(runs, 'k3', 'op', () => { throw new Error('boom'); }), /boom/);
  assert.equal(journal.latest(runs, 'k3').status, 'failed');
  assert.equal(journal.once(runs, 'k3', 'op', () => ({ ok: true })).replayed, false, 'failed op may retry');
});

test('task add --idempotency-key: retries replay instead of creating duplicates', () => {
  const dir = initRepo();
  const a = cli(dir, ['task', 'add', '--idempotency-key', 'abc', '--json', JSON.stringify(contract('One task'))]).json;
  const b = cli(dir, ['task', 'add', '--idempotency-key', 'abc', '--json', JSON.stringify(contract('One task'))]).json;
  assert.equal(a.id, 'DEMO-001');
  assert.equal(b.id, 'DEMO-001');
  assert.equal(b.replayed, true);
  assert.equal(cli(dir, ['task', 'list']).json.length, 1);
});

test('leases: N parallel claims → exactly one winner; renew, release, expiry takeover; next hides leased', async () => {
  const dir = initRepo();
  cli(dir, ['task', 'add', '--json', JSON.stringify(contract('Leased task'))]);
  const results = await Promise.all(Array.from({ length: 8 }, (_, i) => new Promise((resolve) => {
    const p = spawn(process.execPath, [CLI, 'task', 'claim', 'DEMO-001', '--session', `s${i}`], { cwd: dir });
    let o = '';
    p.stdout.on('data', (d) => { o += d; });
    p.on('close', () => resolve(JSON.parse(o)));
  })));
  const winners = results.filter((r) => r.ok);
  assert.equal(winners.length, 1, JSON.stringify(results));
  const holder = winners[0].lease.session;
  const other = holder === 's0' ? 's1' : 's0';
  assert.equal(cli(dir, ['task', 'claim', 'DEMO-001', '--session', holder]).json.renewed, true);
  const n = cli(dir, ['task', 'next', '--session', other]).json;
  assert.deepEqual(n.pick, []);
  assert.equal(n.leased[0].id, 'DEMO-001');
  assert.deepEqual(cli(dir, ['task', 'next', '--session', holder]).json.pick, ['DEMO-001'], 'the holder still sees it');
  assert.equal(cli(dir, ['task', 'release', 'DEMO-001', '--session', other]).code, 1, 'only the holder releases');
  assert.equal(cli(dir, ['task', 'release', 'DEMO-001', '--session', holder]).json.released, true);
  const runs = path.join(dir, '.sir/runs');
  lease.claim(runs, 'DEMO-001', { session: 'old', ttlSec: 1, now: Date.now() - 5000 });
  const take = lease.claim(runs, 'DEMO-001', { session: 'new' });
  assert.equal(take.ok, true);
  assert.equal(take.took_over, true);
});

test('ship pr: idempotent — a second call reuses the PR; the gate still asks for it in enforce mode', () => {
  const STUB = path.join(__dirname, 'fixtures', 'gh-stub');
  const env = { ...gitEnv(), PATH: `${STUB}:${process.env.PATH}` };
  const dir = initRepo();
  git(dir, 'checkout', '-q', '-b', 'task/x');
  const args = ['ship', 'pr', '--branch', 'task/x', '--title', 'T'];
  const a = cli(dir, args, undefined, env).json;
  const b = cli(dir, args, undefined, env).json;
  assert.equal(a.created, true);
  assert.equal(b.url, a.url);
  assert.equal(b.replayed, true);
  const stubDir = path.join(dir, '.git', 'gh-stub');
  assert.equal(fs.readdirSync(stubDir).length, 1, 'exactly one PR');
  fs.writeFileSync(path.join(dir, '.sir/policy.yaml'), 'version: 1\nmode: enforce\n');
  const policy = require('../lib/policy');
  assert.equal(policy.evaluate({ toolName: 'Bash', toolInput: { command: `node "${CLI}" ship pr --branch task/x --title T` }, cwd: dir }).decision, 'ask');
});

test('github: REST-first PR create/find (origin on github.com), reused by ship pr', () => {
  const STUB = path.join(__dirname, 'fixtures', 'gh-stub');
  const env = { ...gitEnv(), PATH: `${STUB}:${process.env.PATH}` };
  const dir = initRepo();
  git(dir, 'remote', 'add', 'origin', 'git@github.com:acme/widgets.git');
  git(dir, 'checkout', '-q', '-b', 'task/rest-1');
  const a = cli(dir, ['ship', 'pr', '--branch', 'task/rest-1', '--title', 'T'], undefined, env).json;
  assert.equal(a.ok, true, JSON.stringify(a));
  assert.equal(a.via, 'rest');
  const r = require('child_process').spawnSync(process.execPath, ['-e', `const g=require(${JSON.stringify(path.join(__dirname, '..', 'lib', 'github.js'))});console.log(JSON.stringify(g.findPr(process.argv[1],'task/rest-1')))`, dir], { encoding: 'utf8', env });
  const found = JSON.parse(r.stdout);
  assert.equal(found.via, 'rest');
  assert.equal(found.pr.url, a.url);
  assert.equal(found.pr.headRefName, 'task/rest-1');
});

test('regression: a half-written (unreadable) lease is never treated as expired and taken over', () => {
  const runs = path.join(tmpdir(), 'runs');
  fs.mkdirSync(path.join(runs, 'leases'), { recursive: true });
  fs.writeFileSync(path.join(runs, 'leases', 'T-1.json'), '');
  const r = lease.claim(runs, 'T-1', { session: 'late' });
  assert.equal(r.ok, false);
  assert.equal(fs.readFileSync(path.join(runs, 'leases', 'T-1.json'), 'utf8'), '', 'the other claimer\'s file was left alone');
  assert.ok(!fs.readdirSync(path.join(runs, 'leases')).some((f) => f.endsWith('.tmp')), 'temp files cleaned up');
});
