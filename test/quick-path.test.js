'use strict';
// GAPS.md G6: the small-change path. A local, short task (`sir task begin` reports `quick.eligible`) skips the
// surveyor and the size check in an interactive /sir:do; verification is unchanged. A session that already
// holds a large context is told so before the task starts, because every turn of the task re-reads it
// (project A, 2026-11-09: a one-AC task started at 291K tokens and its main session cost $1.03 of $1.43).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { initRepo, git, cli } = require('./helpers');

const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

function setup(contract, files = { 'src/math.js': 'module.exports = {};\n' }) {
  const dir = initRepo(files);
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'init');
  const r = cli(dir, ['task', 'add', '--json', JSON.stringify(contract)]);
  assert.equal(r.code, 0, r.stdout);
  return dir;
}
const addConfig = (dir, yaml) => fs.appendFileSync(path.join(dir, '.sir', 'config.yaml'), yaml);
const small = { title: 'subtract', goal: 'Export subtract from src/math.js for callers.', inputs: '`src/math.js`', plan: '1. add it\n2. test it', acceptance_criteria: ['subtract(5, 3) returns 2'] };

test('quick: a short task naming existing files is eligible, and begin records it in run state', () => {
  const dir = setup(small);
  const r = cli(dir, ['task', 'begin', 'DEMO-001', '--session', 's1']);
  assert.equal(r.code, 0, r.stdout);
  assert.equal(r.json.quick.eligible, true, JSON.stringify(r.json.quick));
  assert.deepEqual(r.json.quick.files, ['src/math.js']);
  assert.equal(cli(dir, ['task', 'state', 'DEMO-001']).json.quick, true);
});

test('quick: a file named with a line number or in prose still counts', () => {
  const dir = setup({ ...small, inputs: 'See src/math.js:1 and the caller in src/use.js.' }, { 'src/math.js': 'x\n', 'src/use.js': 'y\n' });
  const q = cli(dir, ['task', 'begin', 'DEMO-001', '--session', 's1']).json.quick;
  assert.equal(q.eligible, true, JSON.stringify(q));
  assert.deepEqual(q.files.sort(), ['src/math.js', 'src/use.js']);
});

test('quick: each limit makes a task full-path, with the reason', () => {
  const cases = [
    [{ ...small, inputs: 'none' }, /no file named/],
    [{ ...small, inputs: 'src/missing.js' }, /not found: src\/missing\.js/],
    [{ ...small, inputs: 'src/math.js ../outside.js' }, /outside the repo: \.\.\/outside\.js/],
    [{ ...small, inputs: 'src' }, /no file named/],
    [{ ...small, inputs: 'src/a.js src/b.js src/c.js src/math.js' }, /4 files/],
    [{ ...small, plan: '1. a\n2. b\n3. c\n4. d' }, /4 plan steps/],
    [{ ...small, acceptance_criteria: ['f(1) returns 1', 'f(2) returns 2', 'f(3) returns 3', 'f(4) returns 4', 'f(5) returns 5'] }, /5 ACs/],
  ];
  for (const [c, why] of cases) {
    const dir = setup(c, { 'src/math.js': 'x\n', 'src/a.js': 'a\n', 'src/b.js': 'b\n', 'src/c.js': 'c\n' });
    const r = cli(dir, ['task', 'begin', 'DEMO-001', '--session', 's1']);
    assert.equal(r.code, 0, r.stdout);
    assert.equal(r.json.quick.eligible, false, JSON.stringify(c));
    assert.match(r.json.quick.reasons.join('; '), why);
    assert.notEqual(cli(dir, ['task', 'state', 'DEMO-001']).json.quick, true);
  }
});

test('quick: do.quick false turns the path off', () => {
  const dir = setup(small);
  addConfig(dir, 'do:\n  quick: false\n');
  const q = cli(dir, ['task', 'begin', 'DEMO-001', '--session', 's1']).json.quick;
  assert.equal(q.eligible, false);
  assert.match(q.reasons.join('; '), /do\.quick is false/);
});

function withTranscript(dir, session, used) {
  const runs = path.join(dir, '.sir', 'runs');
  fs.mkdirSync(runs, { recursive: true });
  const t = path.join(dir, '.sir', `transcript-${session}.jsonl`);
  const turn = (u, sidechain) => JSON.stringify({ isSidechain: sidechain, timestamp: new Date().toISOString(), message: { id: `m${Math.random()}`, model: 'claude-opus', usage: u } });
  fs.writeFileSync(t, [
    turn({ input_tokens: 10, cache_read_input_tokens: 1000, cache_creation_input_tokens: 0, output_tokens: 5 }, false),
    turn({ input_tokens: 2, cache_read_input_tokens: used - 2, cache_creation_input_tokens: 0, output_tokens: 50 }, false),
    turn({ input_tokens: 1, cache_read_input_tokens: 999999, cache_creation_input_tokens: 0, output_tokens: 1 }, true),
  ].join('\n') + '\n');
  fs.appendFileSync(path.join(runs, 'traces.jsonl'), JSON.stringify({ ts: new Date().toISOString(), session, event: 'session_start', transcript: t }) + '\n');
}

test('fresh session: task show --session reports the context this session already holds, and advises a fresh one above the threshold', () => {
  const dir = setup(small);
  withTranscript(dir, 'big', 291000);
  withTranscript(dir, 'lean', 40000);
  const big = cli(dir, ['task', 'show', 'DEMO-001', '--session', 'big']).json.session;
  assert.equal(big.context_tokens, 291050, 'the last main-session turn, sidechains skipped');
  assert.equal(big.fresh_advised, true);
  const lean = cli(dir, ['task', 'show', 'DEMO-001', '--session', 'lean']).json.session;
  assert.equal(lean.fresh_advised, false);
  const unknown = cli(dir, ['task', 'show', 'DEMO-001', '--session', 'none']).json.session;
  assert.deepEqual(unknown, { context_tokens: null, fresh_advised: false, threshold: 100000 });
  addConfig(dir, 'context:\n  fresh_session_tokens: 0\n');
  assert.equal(cli(dir, ['task', 'show', 'DEMO-001', '--session', 'big']).json.session.fresh_advised, false, '0 turns the advice off');
});

test('skill: /sir:do skips only the surveyor and size check on quick, never in build mode, and keeps verification', () => {
  const s = read('skills/do/SKILL.md');
  assert.match(s, /quick\.eligible/);
  assert.match(s, /`sir task show <ID> --session \$\{CLAUDE_SESSION_ID\}`/);
  assert.match(s, /fresh_advised[^\n]*it is not a question/, 'a notice: a headless run must never stall on it');
  assert.match(s, /Build mode[\s\S]*never takes the quick path/);
  const quickLine = s.split('\n').find((l) => /quick\.eligible/.test(l));
  assert.doesNotMatch(quickLine, /verif|refut/i, 'the quick path names no change to verification');
  assert.match(s, /## Step 6 — Verify independently\nCheckpoint `verifying` and follow \[the AC verification procedure\]/);
});

test('docs: PDLC.md documents the small-change path and architecture.md decides the two specs', () => {
  const p = read('PDLC.md');
  assert.match(p, /### Small Change/);
  assert.match(p, /`\/sir:task add[^`]*`[\s\S]*`\/sir:do <ID>`[\s\S]*`\/sir:ship`/);
  assert.match(read('docs/architecture.md'), /\*\*Two specs per feature \(G6\):\*\*/);
});
