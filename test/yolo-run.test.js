'use strict';
// `sir yolo run <initiative>` (lib/yolo-run.js): a /sir:yolo run driven from a person's terminal, each build stage
// in a fresh headless session, so no stage re-reads the context of the ones before it. A /sir:yolo conducted in
// one session reached ~121k tokens mid-run, re-read on every turn of every later task. The unit tests inject the
// steps; the CLI test puts a stub `claude` on SIR_CLAUDE that only fires sir's SessionStart hook.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { initRepo, cli, git, hook, tmpdir, ROOT } = require('./helpers');
const runner = require('../lib/yolo-run');
const policy = require('../lib/policy');

const INIT = 'game';
const ok = (over = {}) => ({ exit: 0, error: null, usd: 1, permission_denials: [], session: null, seconds: 1, ...over });
const S = (next, extra = {}) => ({ ok: true, next, detail: extra.detail || null, slug: 'scaffold', brief: 'work/briefs/scaffold.md', started: true, merged: 0, total: 3, session: 'cur', ...extra });

function fake(statuses, { stages = [], merge = { ok: true, pr: 7 }, init = { ok: true, branch: 'build/board' }, traced = true, start = { ok: true, steps: [] } } = {}) {
  const calls = { stages: [], rotations: [], stops: [], merges: [], inits: [] };
  let i = 0;
  const step = () => { i++; };
  let n = 0;
  const deps = {
    start: (cwd, init_, o) => { calls.start = o; return start; },
    status: () => statuses[Math.min(i, statuses.length - 1)],
    merge: (cwd, init_, o) => { calls.merges.push(o); step(); return merge; },
    init: (cwd, init_, o) => { calls.inits.push(o); step(); return init; },
    stop: (cwd, init_, o) => calls.stops.push(o),
    rotate: (cwd, init_, s) => { calls.rotations.push(s); return { ok: true, session: s }; },
    buildStatus: () => ({ ok: true, budget: { used: { usd: 2 }, limits: { max_usd: 10 } } }),
    stage: (cwd, args) => { calls.stages.push(args); const r = stages[calls.stages.length - 1] || ok(); step(); return r; },
    traced: () => traced,
    log: () => {},
    say: () => {},
    uuid: () => `uuid-${++n}`,
  };
  return { deps, calls };
}

test('yolo run: each build stage runs in a fresh headless session it hands the run to first; merge and init run here', () => {
  const { deps, calls } = fake([
    S('build', { started: false, detail: 'start scaffold' }),
    S('build', { detail: 'resume scaffold at do' }),
    S('merge', { detail: 'scaffold: PR #7 is green' }),
    S('init', { slug: 'board', detail: 'scaffold merged' }),
    S('build', { slug: 'board', detail: 'resume board at do' }),
    S('done'),
  ]);
  const r = runner.run('/x', INIT, { deps });
  assert.equal(r.ok, true, r.reason);
  assert.deepEqual(calls.start, { terminal: true }, 'started as the terminal driver: no typed-session check');
  assert.equal(calls.stages.length, 3);
  assert.deepEqual(calls.rotations, ['uuid-1', 'uuid-2', 'uuid-3'], 'a new session per stage');
  const [first, second] = calls.stages;
  assert.deepEqual(first.slice(0, 2), ['-p', '/sir:build work/briefs/scaffold.md --once'], 'a build not started yet starts from its brief');
  assert.deepEqual(second.slice(0, 2), ['-p', '/sir:build scaffold --once'], 'a started one resumes by slug');
  for (const [k, a] of calls.stages.entries()) {
    assert.equal(a[a.indexOf('--session-id') + 1], calls.rotations[k], 'the session the run was handed to is the one that runs');
    assert.equal(a[a.indexOf('--permission-mode') + 1], 'auto');
    assert.equal(a[a.indexOf('--permission-prompts') + 1], 'none');
    assert.ok(!a.includes('--bare'), '--bare skips sir\'s hooks: the gate would be off');
  }
  assert.ok(!first.includes('--max-budget-usd'), 'no build yet, no build budget');
  assert.equal(second[second.indexOf('--max-budget-usd') + 1], '8', 'a started build caps the session at what is left of its budget');
  assert.deepEqual(calls.merges, [{ session: 'cur' }]);
  assert.deepEqual(calls.inits, [{ session: 'cur' }]);
  assert.equal(calls.stops.length, 0);
});

test('yolo run: a failed session, a session sir\'s hooks never traced, or no progress stops the run, without a retry', () => {
  const failed = fake([S('build', { detail: 'a' }), S('build', { detail: 'b' })], { stages: [ok({ exit: 1, error: 'usage limit reached' })] });
  const a = runner.run('/x', INIT, { deps: failed.deps });
  assert.equal(a.ok, false);
  assert.equal(failed.calls.stages.length, 1, 'no retry');
  assert.match(failed.calls.stops[0].reason, /stage session failed \(exit 1: usage limit reached\)/);
  assert.match(a.reason, /sir yolo run game resumes/);

  const untraced = fake([S('build', { detail: 'a' }), S('build', { detail: 'b' })], { traced: false });
  const b = runner.run('/x', INIT, { deps: untraced.deps });
  assert.equal(b.ok, false);
  assert.match(untraced.calls.stops[0].reason, /hooks did not run.*gate and done-gate were off/);

  const same = fake([S('build', { detail: 'a' })]);
  const c = runner.run('/x', INIT, { deps: same.deps });
  assert.equal(c.ok, false);
  assert.equal(same.calls.stages.length, 1);
  assert.deepEqual(same.calls.stops, [{ reason: 'no progress at build: a' }]);

  const many = fake([S('build', { detail: 'a' }), S('build', { detail: 'b' }), S('build', { detail: 'c' })]);
  assert.match(runner.run('/x', INIT, { deps: many.deps, maxSteps: 2 }).reason, /ran 2 steps/);
});

test('yolo run: a stopped run, a refused start and a refused merge end it; a refusal that did not stop the run stops it', () => {
  const stopped = fake([S('stopped', { detail: 'scaffold stopped: AC2 exhausted' })]);
  const a = runner.run('/x', INIT, { deps: stopped.deps });
  assert.equal(a.ok, false);
  assert.match(a.reason, /AC2 exhausted/);
  assert.equal(stopped.calls.stages.length + stopped.calls.stops.length, 0);

  const refused = fake([S('build')], { start: { ok: false, reason: 'gh cannot reach GitHub' } });
  assert.equal(runner.run('/x', INIT, { deps: refused.deps }).reason, 'gh cannot reach GitHub');

  const halted = fake([S('merge', { detail: 'm' })], { merge: { ok: false, stopped: true, reason: 'not green' } });
  assert.equal(runner.run('/x', INIT, { deps: halted.deps }).ok, false);
  assert.equal(halted.calls.stops.length, 0, 'sir yolo merge already stopped the run');
  const plain = fake([S('merge', { detail: 'm' })], { merge: { ok: false, reason: 'cannot run inside the OS sandbox' } });
  runner.run('/x', INIT, { deps: plain.deps });
  assert.match(plain.calls.stops[0].reason, /merge: cannot run inside the OS sandbox/);
});

// ---------------------------------------------------------------- the real run state, the gate and the hooks

const GH = path.join(__dirname, 'fixtures', 'gh-merge-stub');
const ROADMAP = '# Roadmap\n\n| Phase | Goal | Features | Exit criteria | Depends on |\n|---|---|---|---|---|\n| 1 | Skeleton | scaffold | checks run | |\n| 2 | Play | board | playable | 1 |\n';

function setup() {
  const dir = initRepo({ 'README.md': '# game\n' });
  fs.mkdirSync(path.join(dir, 'work/initiatives', INIT), { recursive: true });
  fs.writeFileSync(path.join(dir, 'work/initiatives', INIT, 'roadmap.md'), ROADMAP);
  fs.mkdirSync(path.join(dir, 'work/briefs'), { recursive: true });
  for (const b of ['scaffold', 'board']) fs.writeFileSync(path.join(dir, 'work/briefs', `${b}.md`), `# Brief: ${b}\n`);
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'sir and the initiative');
  const origin = path.join(tmpdir(), 'origin.git');
  git(path.dirname(origin), 'init', '-q', '--bare', '-b', 'main', origin);
  git(dir, 'remote', 'add', 'origin', origin);
  git(dir, 'push', '-q', '-u', 'origin', 'main');
  const env = { PATH: `${GH}:${process.env.PATH}`, GH_STUB_DIR: tmpdir('sir-gh-stub-'), GH_STUB_ORIGIN: origin };
  return { dir, env };
}
const marker = (dir) => JSON.parse(fs.readFileSync(path.join(dir, '.sir/runs/yolo-marker.json'), 'utf8'));
const runState = (dir) => JSON.parse(fs.readFileSync(path.join(dir, '.sir/runs/yolo', INIT, 'state.json'), 'utf8'));
const fire = (dir, event, session, extra = {}) => hook('sir-hook.js', { hook_event_name: event, session_id: session, cwd: dir, ...extra });

test('sir yolo run CLI: the stage session holds the marker, its hooks are checked, and a stage that changes nothing stops the run', () => {
  const s = setup();
  const stubDir = tmpdir('claude-stub-');
  const argsFile = path.join(stubDir, 'args.json');
  const stub = path.join(stubDir, 'claude');
  // The stub is a session that does nothing but start: sir's SessionStart hook traces the id it was given.
  fs.writeFileSync(stub, `#!/usr/bin/env node
const a = process.argv.slice(2);
require('fs').writeFileSync(${JSON.stringify(argsFile)}, JSON.stringify(a));
const id = a[a.indexOf('--session-id') + 1];
require('child_process').spawnSync(process.execPath, [${JSON.stringify(path.join(ROOT, 'hooks', 'bin', 'sir-hook.js'))}, 'session-start'], { input: JSON.stringify({ hook_event_name: 'SessionStart', source: 'startup', session_id: id, cwd: process.cwd() }) });
process.stdout.write(JSON.stringify({ type: 'result', is_error: false, total_cost_usd: 0.3, permission_denials: [], session_id: id }) + '\\n');
`);
  fs.chmodSync(stub, 0o755);
  assert.equal(cli(s.dir, ['yolo', 'run'], undefined, s.env).code, 2);
  const r = cli(s.dir, ['yolo', 'run', INIT], undefined, { ...s.env, SIR_CLAUDE: stub });
  assert.equal(r.code, 1, r.stdout + r.stderr);
  assert.match(r.json.reason, /no progress at build: start scaffold/);
  assert.equal(r.json.steps.length, 1);
  assert.equal(r.json.usd, 0.3);
  const args = JSON.parse(fs.readFileSync(argsFile, 'utf8'));
  assert.deepEqual(args.slice(0, 2), ['-p', '/sir:build work/briefs/scaffold.md --once']);
  const id = args[args.indexOf('--session-id') + 1];
  assert.match(id, /^[0-9a-f-]{36}$/, 'claude takes a UUID');
  const st = runState(s.dir);
  assert.equal(st.driver, 'run');
  assert.equal(st.session, id);
  assert.deepEqual(st.stage_sessions, [id]);
  assert.ok(st.stopped, 'no progress is a run stop');
  assert.equal(fs.readFileSync(path.join(s.dir, '.sir/runs/yolo', INIT, 'run.jsonl'), 'utf8').trim().split('\n').length, 1);

  // A stage session that never ran sir's hooks stops the run.
  const blind = path.join(stubDir, 'blind');
  fs.writeFileSync(blind, `#!/usr/bin/env node\nprocess.stdout.write(JSON.stringify({ type: 'result', is_error: false, total_cost_usd: 0.1, permission_denials: [] }) + '\\n');\n`);
  fs.chmodSync(blind, 0o755);
  const b = cli(s.dir, ['yolo', 'run', INIT], undefined, { ...s.env, SIR_CLAUDE: blind });
  assert.equal(b.code, 1);
  assert.match(b.json.reason, /hooks did not run/);
  assert.ok(b.json.steps[0].session, 'the step names the session it ran');
});

test('under sir yolo run the stage session is the run\'s: the gate exempts and guards it, the done-gate lets it end after its stage', () => {
  const s = setup();
  const yolo = require('../lib/yolo');
  const prev = process.env.PATH;
  process.env.PATH = s.env.PATH; Object.assign(process.env, { GH_STUB_DIR: s.env.GH_STUB_DIR, GH_STUB_ORIGIN: s.env.GH_STUB_ORIGIN });
  try {
    const st = yolo.start(s.dir, INIT, { terminal: true });
    assert.equal(st.ok, true, st.reason);
  } finally { process.env.PATH = prev; }
  assert.equal(yolo.rotateSession(s.dir, INIT, 'stage-1').ok, true);
  assert.equal(marker(s.dir).session_id, 'stage-1');
  assert.equal(marker(s.dir).branch, 'build/scaffold');
  assert.equal(fire(s.dir, 'SessionStart', 'stage-1', { source: 'startup' }).code, 0);
  assert.equal(fire(s.dir, 'Stop', 'stage-1', { stop_hook_active: false }).json, null, 'a stage session ends after its stage');
  // The secret guard binds to the stage session, and its denial still stops the run after the run moves on.
  const d = fire(s.dir, 'PreToolUse', 'stage-1', { tool_name: 'Bash', tool_input: { command: 'gh auth token' } });
  assert.equal(d.json.hookSpecificOutput.permissionDecision, 'deny');
  assert.equal(yolo.status(s.dir, INIT).next, 'stopped');
  const state = runState(s.dir);
  state.session = 'stage-2';
  fs.writeFileSync(path.join(s.dir, '.sir/runs/yolo', INIT, 'state.json'), JSON.stringify(state));
  assert.equal(yolo.status(s.dir, INIT).next, 'stopped', 'a guard denial in an earlier stage session still counts');
});

test('a typed /sir:yolo takes a terminal run back into its session; rotateSession refuses a run a session conducts', () => {
  const s = setup();
  const tx = path.join(tmpdir('sir-yolo-tx-'), 'session.jsonl');
  fs.writeFileSync(tx, JSON.stringify({ type: 'user', isSidechain: false, origin: { kind: 'human' }, message: { role: 'user', content: `<command-message>sir:yolo</command-message>\n<command-name>/sir:yolo</command-name>\n<command-args>${INIT}</command-args>` } }) + '\n');
  assert.equal(fire(s.dir, 'SessionStart', 'typed', { source: 'startup', transcript_path: tx }).code, 0);
  const r = cli(s.dir, ['yolo', 'start', INIT, '--session', 'typed'], undefined, s.env);
  assert.equal(r.code, 0, r.stdout);
  assert.equal(runState(s.dir).driver, null);
  assert.equal(require('../lib/yolo').rotateSession(s.dir, INIT, 'x').ok, false);
  assert.equal(fire(s.dir, 'Stop', 'typed', { stop_hook_active: false }).json.decision, 'block', 'a conducting session is still held to the run');
});

test('only a person starts sir yolo run: the gate refuses it from Claude', () => {
  const dir = initRepo();
  const d = policy.evaluate({ toolName: 'Bash', toolInput: { command: `node "${path.join(ROOT, 'bin', 'sir.js')}" yolo run shop` }, cwd: dir, sessionId: 's1' });
  assert.equal(d.decision, 'deny');
  assert.equal(d.rule, 'owner-only');
});
