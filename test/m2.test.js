'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { initRepo, cli, git, hook, tmpdir, logReturns } = require('./helpers');
const checks = require('../lib/checks');
const doneGate = require('../hooks/bin/done-gate');
const returnValidator = require('../hooks/bin/return-validator');

const pkg = { 'package.json': JSON.stringify({ name: 'x', version: '1.0.0', scripts: { test: 'node --test' } }) };
const contract = (over = {}) => ({
  title: 'Add subtract', goal: 'Export subtract(a, b) from src/math.js for callers.',
  plan: '1. add function\n2. add test',
  acceptance_criteria: ['subtract(5, 3) returns 2', { text: 'src/math.js exports subtract', enumerate: "grep -q 'subtract' src/math.js" }],
  ...over,
});

function setup(files = {}, answers) {
  const dir = initRepo({ ...pkg, 'src/math.js': 'module.exports = { add: (a, b) => a + b };\n', ...files }, answers);
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'sir init');
  assert.equal(cli(dir, ['task', 'add', '--json', JSON.stringify(contract())]).code, 0);
  return dir;
}

test('checks run: pass, fail, skipped, logs persisted and output trimmed', () => {
  const dir = setup();
  const cfg = path.join(dir, '.sir/config.yaml');
  fs.writeFileSync(cfg, fs.readFileSync(cfg, 'utf8')
    .replace(/test: .*/, 'test: "node -e \\"for(let i=0;i<500;i++)console.log(\'line \'+i);console.error(\'AssertionError: expected 2\');process.exitCode=1\\""')
    .replace(/lint: .*/, 'lint: "echo lint-ok"'));
  const r = cli(dir, ['checks', 'run', 'test', 'lint', 'build', '--task', 'DEMO-001']);
  assert.equal(r.code, 1, r.stdout);
  const [t, l, b] = r.json.results;
  assert.equal(t.result, 'fail');
  assert.ok(t.summary.some((x) => x.includes('AssertionError')));
  assert.ok(t.summary.length <= 40);
  assert.ok(t.total_lines > 500);
  assert.ok(fs.readFileSync(t.log, 'utf8').includes('line 250'), 'full log kept on disk');
  assert.equal(l.result, 'pass');
  assert.equal(b.result, 'skipped');
  const state = cli(dir, ['task', 'state', 'DEMO-001']).json;
  assert.deepEqual(state.checks.map((c) => [c.name, c.result]), [['test', 'fail'], ['lint', 'pass']]);
});

test('enumerate: exit codes map to PASS/FAIL/UNCLEAR and only contract commands run', () => {
  const dir = setup();
  let r = cli(dir, ['enumerate', 'DEMO-001', '2']);
  assert.equal(r.json.verdict, 'FAIL');
  fs.writeFileSync(path.join(dir, 'src/math.js'), 'module.exports = { add: (a,b)=>a+b, subtract: (a,b)=>a-b };\n');
  r = cli(dir, ['enumerate', 'DEMO-001', '2']);
  assert.equal(r.json.verdict, 'PASS');
  assert.equal(cli(dir, ['enumerate', 'DEMO-001', '1']).code, 1, 'AC without enumerate line is refused');
  const u = checks.enumerate({ command: 'exit 7', cwd: dir, logsDir: tmpdir(), label: 'x' });
  assert.equal(u.verdict, 'UNCLEAR');
  const p = checks.enumerate({ command: 'false | true', cwd: dir, logsDir: tmpdir(), label: 'y' });
  assert.equal(p.verdict, 'FAIL', 'pipefail applies');
});

test('verify plan: methods, changed files from base, trivial predicate', () => {
  const dir = setup();
  const base = git(dir, 'rev-parse', 'HEAD');
  cli(dir, ['task', 'state', 'DEMO-001', '--json', JSON.stringify({ step: 'verifying', base_commit: base })]);
  fs.writeFileSync(path.join(dir, 'README.md'), '# docs\n');
  let p = cli(dir, ['verify', 'plan', 'DEMO-001']).json;
  assert.equal(p.trivial, true);
  assert.deepEqual(p.acs.map((a) => a.method), ['trivial', 'enumerate']);
  fs.writeFileSync(path.join(dir, 'src/math.js'), 'module.exports = { subtract: (a,b)=>a-b };\n');
  p = cli(dir, ['verify', 'plan', 'DEMO-001']).json;
  assert.equal(p.trivial, false);
  assert.deepEqual(p.acs.map((a) => a.method), ['verifier+refuter', 'enumerate']);
  assert.ok(p.changed.files.includes('src/math.js'));
});

test('verify record: enforces evidence + refuter rules, merges partial runs, stamps only on all PASS', () => {
  const dir = setup();
  const rec = (body) => { logReturns(dir, 'DEMO-001', body.results); return cli(dir, ['verify', 'record', 'DEMO-001', '--json', JSON.stringify(body)]); };
  assert.match(rec({ results: [{ index: 1, verdict: 'PASS', method: 'verifier+refuter', evidence: 'x' }] }).json.error, /no verdict for AC2/);
  assert.match(rec({ results: [{ index: 1, verdict: 'PASS', method: 'verifier+refuter', evidence: 'x' }, { index: 2, verdict: 'PASS', method: 'enumerate', evidence: 'exit 0' }] }).json.error, /refuter outcome/);
  assert.match(rec({ results: [{ index: 1, verdict: 'PASS', method: 'verifier+refuter', refuter: 'refuted', evidence: 'x' }, { index: 2, verdict: 'PASS', method: 'enumerate', evidence: 'e' }] }).json.error, /refutation was upheld/);
  assert.match(rec({ results: [{ index: 1, verdict: 'PASS', method: 'verifier+refuter', refuter: 'confirmed', evidence: '' }, { index: 2, verdict: 'PASS', method: 'enumerate', evidence: 'e' }] }).json.error, /evidence is required/);

  let r = rec({ results: [
    { index: 1, verdict: 'FAIL', method: 'verifier+refuter', refuter: 'refuted', evidence: 'returns 8', file: 'src/math.js', line: 1 },
    { index: 2, verdict: 'PASS', method: 'enumerate', refuter: null, evidence: 'exit 0' },
  ] });
  assert.equal(r.code, 3);
  assert.deepEqual(r.json.failing, [1]);
  let md = fs.readFileSync(path.join(dir, 'work/tasks/DEMO-001.md'), 'utf8');
  assert.match(md, /- \[ \] subtract\(5, 3\)/);
  assert.match(md, /- \[x\] src\/math.js exports subtract/);
  assert.doesNotMatch(md, /All criteria verified/);

  r = rec({ partial: true, results: [{ index: 1, verdict: 'PASS', method: 'verifier+refuter', refuter: 'rejected', evidence: 'refuter misread: test asserts 2 (test/m.test.js:4)', attempts: 1 }] });
  assert.equal(r.code, 0, r.stdout);
  assert.equal(r.json.all_pass, true);
  md = fs.readFileSync(path.join(dir, 'work/tasks/DEMO-001.md'), 'utf8');
  assert.match(md, /All criteria verified \d{4}-\d{2}-\d{2}\./);
  const hist = cli(dir, ['verify', 'history', 'DEMO-001']).json;
  assert.equal(hist.runs.length, 2);
  assert.equal(hist.runs[1].results.length, 2, 'partial run carries forward AC2');
});

test('receipt: built from run state + verdicts, schema-valid, evidence block renders', () => {
  const dir = setup();
  const base = git(dir, 'rev-parse', 'HEAD');
  cli(dir, ['task', 'state', 'DEMO-001', '--json', JSON.stringify({ step: 'verifying', base_commit: base, attempts: 1 })]);
  fs.writeFileSync(path.join(dir, 'src/math.js'), 'module.exports = { subtract: (a,b)=>a-b };\n');
  const verified = { results: [
    { index: 1, verdict: 'PASS', method: 'verifier+refuter', refuter: 'confirmed', evidence: 'e1' },
    { index: 2, verdict: 'PASS', method: 'enumerate', evidence: 'e2' }] };
  logReturns(dir, 'DEMO-001', verified.results);
  cli(dir, ['verify', 'record', 'DEMO-001', '--json', JSON.stringify(verified)]);
  const w = cli(dir, ['receipt', 'write', 'DEMO-001', '--json', JSON.stringify({ decisions: ['kept add() untouched'] })]);
  assert.equal(w.code, 0, w.stdout);
  assert.equal(w.json.receipt.status, 'verified');
  assert.ok(w.json.receipt.files_changed.includes('src/math.js'));
  assert.equal(w.json.receipt.rollback_point.base_commit, base);
  const md = cli(dir, ['receipt', 'show', 'DEMO-001', '--md']).stdout;
  assert.match(md, /AC1: \*\*PASS\*\* \(verifier\+refuter\)/);
  assert.match(md, /kept add\(\) untouched/);
});

test('return check validates agent JSON (fenced or bare)', () => {
  const dir = setup();
  const ok = cli(dir, ['return', 'check', 'ac-verifier', '--json', 'Here:\n```json\n{"task_id":"DEMO-001","ac_index":1,"verdict":"PASS","evidence":"t","file":null,"line":null,"confidence":"high"}\n```']);
  assert.equal(ok.code, 0, ok.stdout);
  const bad = cli(dir, ['return', 'check', 'ac-verifier', '--json', '{"ac_index":1,"verdict":"YES"}']);
  assert.equal(bad.code, 1);
  assert.ok(bad.json.errors.length >= 2);
  assert.equal(cli(dir, ['return', 'check', 'ac-verifier', '--json', 'not json at all']).code, 1);
});

test('done-gate: blocks only mid-run, for this session, once', () => {
  const dir = setup();
  assert.equal(doneGate.decide({ cwd: dir, session_id: 's1' }), null, 'no active task');
  cli(dir, ['task', 'active', 'DEMO-001', '--session', 's1']);
  cli(dir, ['task', 'state', 'DEMO-001', '--json', '{"step":"implementing"}']);
  const d = doneGate.decide({ cwd: dir, session_id: 's1' });
  assert.equal(d.decision, 'block');
  assert.match(d.reason, /DEMO-001 is mid-run at step "implementing"/);
  assert.equal(doneGate.decide({ cwd: dir, session_id: 's1', stop_hook_active: true }), null);
  assert.equal(doneGate.decide({ cwd: dir, session_id: 'other' }), null);
  cli(dir, ['task', 'state', 'DEMO-001', '--json', '{"step":"awaiting-user"}']);
  assert.equal(doneGate.decide({ cwd: dir, session_id: 's1' }), null);
  cli(dir, ['task', 'state', 'DEMO-001', '--json', '{"step":"verifying"}']);
  assert.equal(doneGate.decide({ cwd: dir, session_id: 's1' }, Date.now() + 13 * 3600e3), null, 'stale run');
  const viaHook = hook('done-gate.js', { cwd: dir, session_id: 's1', hook_event_name: 'Stop' });
  assert.equal(viaHook.json.decision, 'block');
});

test('return-validator: blocks malformed sir agent returns once, ignores other agents', () => {
  const good = '```json\n{"task_id":"DEMO-001","ac_index":1,"result":"CONFIRMED","evidence":"x","file":null,"line":null}\n```';
  assert.equal(returnValidator.decide({ agent_type: 'sir:ac-refuter', last_assistant_message: good }), null);
  const bad = returnValidator.decide({ agent_type: 'sir:ac-refuter', last_assistant_message: 'I think it passes.' });
  assert.equal(bad.decision, 'block');
  assert.equal(returnValidator.decide({ agent_type: 'sir:ac-refuter', last_assistant_message: 'nope', stop_hook_active: true }), null);
  assert.equal(returnValidator.decide({ agent_type: 'Explore', last_assistant_message: 'free text' }), null);
  assert.equal(returnValidator.decide({ agent_type: 'other:ac-refuter', last_assistant_message: 'free text' }), null);
});

test('worktree: CLI run from a linked worktree writes sir state to the main checkout', () => {
  const dir = setup();
  git(dir, 'add', '-A'); git(dir, 'commit', '-q', '-m', 'add task');
  const wt = path.join(dir, '.claude', 'worktrees', 'demo-001');
  git(dir, 'worktree', 'add', '-q', wt, '-b', 'sir/demo-001');
  assert.ok(fs.existsSync(path.join(wt, 'work/tasks/DEMO-001.md')), 'committed copy exists in worktree');
  const r = cli(wt, ['task', 'state', 'DEMO-001', '--json', JSON.stringify({ step: 'implementing', worktree: wt })]);
  assert.equal(r.code, 0, r.stdout);
  assert.ok(fs.existsSync(path.join(dir, '.sir/runs/tasks/DEMO-001/state.json')));
  cli(wt, ['task', 'done', 'DEMO-001']);
  assert.match(fs.readFileSync(path.join(dir, 'work/todo.md'), 'utf8'), /- \[x\] `DEMO-001`/);
  assert.match(fs.readFileSync(path.join(wt, 'work/todo.md'), 'utf8'), /- \[ \] `DEMO-001`/, 'worktree copy untouched');
  fs.writeFileSync(path.join(wt, 'src/math.js'), 'module.exports = { subtract: (a,b)=>a-b };\n');
  const e = cli(wt, ['enumerate', 'DEMO-001', '2']);
  assert.equal(e.json.verdict, 'PASS', 'enumerate runs in the worktree recorded in run state');
});

test('git preflight: up_to_date / behind / ahead / no_upstream and sir-owned dirt', () => {
  const remote = path.join(tmpdir(), 'remote.git');
  git(path.dirname(remote), 'init', '-q', '--bare', '-b', 'main', remote);
  const dir = setup();
  git(dir, 'remote', 'add', 'origin', remote);
  let p = cli(dir, ['git', 'preflight']).json;
  assert.equal(p.state, 'no_upstream');
  git(dir, 'push', '-q', '-u', 'origin', 'main');
  p = cli(dir, ['git', 'preflight']).json;
  assert.equal(p.state, 'up_to_date');
  assert.equal(p.on_default_branch, true);
  const other = path.join(tmpdir(), 'clone');
  git(path.dirname(other), 'clone', '-q', remote, other);
  fs.writeFileSync(path.join(other, 'x.txt'), 'x');
  git(other, 'add', '-A'); git(other, 'commit', '-q', '-m', 'remote change'); git(other, 'push', '-q');
  cli(dir, ['task', 'done', 'DEMO-001']);
  p = cli(dir, ['git', 'preflight']).json;
  assert.equal(p.state, 'behind');
  assert.deepEqual(p.dirty_outside_sir, []);
  assert.equal(p.can_fast_forward, true, 'only sir-owned files are dirty');
  fs.writeFileSync(path.join(dir, 'src/math.js'), '// local edit\n');
  assert.equal(cli(dir, ['git', 'preflight']).json.can_fast_forward, false);
});

test('estimate recommends a split for large tasks', () => {
  const dir = setup();
  const small = cli(dir, ['estimate', 'DEMO-001']).json;
  assert.equal(small.recommend_split, false);
  const big = cli(dir, ['estimate', 'DEMO-001', '--json', '{"files": 60, "explore": true}']).json;
  assert.equal(big.recommend_split, true);
});

test('regression (found live in V2): no base commit or an empty change set is never "trivial"', () => {
  const verify = require('../lib/verify');
  assert.equal(verify.trivialPredicate({ files: [], added: 0, removed: 0 }), false);
  assert.equal(verify.trivialPredicate({ files: ['README.md'], added: 2, removed: 0 }, { baseKnown: false }), false);
  assert.equal(verify.trivialPredicate({ files: ['README.md'], added: 2, removed: 0 }), true);
  const dir = setup();
  const p = cli(dir, ['verify', 'plan', 'DEMO-001']).json;
  assert.equal(p.trivial, false);
  assert.deepEqual(p.acs.map((a) => a.method), ['verifier+refuter', 'enumerate']);
});
