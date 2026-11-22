'use strict';
// `sir yolo stage` (lib/yolo-stage.js): the /sir:yolo session conducts and each build stage runs in a fresh headless
// session the run is handed to, so the conductor's context stays small. A /sir:yolo that built in its own session
// reached ~121k tokens mid-run, re-read on every turn of every later task. The unit tests inject the steps; the CLI
// test puts a stub `claude` on SIR_CLAUDE that only fires sir's SessionStart hook.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { initRepo, cli, git, hook, tmpdir, ROOT } = require('./helpers');
const { stage } = require('../lib/yolo-stage');

const INIT = 'game';
const CONDUCTOR = 'conductor-1';
const ok = (over = {}) => ({ exit: 0, error: null, usd: 1, permission_denials: [], denied: [], session: null, seconds: 1, ...over });
// A status as sir yolo status gives it (5.26.0): the actions the conductor may take now, builds with their feature.
const S = (extra = {}) => {
  const b = { slug: 'scaffold', brief: 'work/briefs/scaffold.md', started: true, detail: 'resume scaffold at do (T-1)', ...extra };
  const next = extra.next || 'build';
  const actions = next === 'build' ? [{ kind: 'build', slug: b.slug, brief: b.brief, started: b.started, detail: b.detail, ...(b.recover ? { recover: b.recover } : {}) }]
    : next === 'merge' ? [{ kind: 'merge', slug: b.slug, detail: b.detail }] : [];
  return { ok: true, next, detail: b.detail, slug: b.slug, actions, in_flight: [] };
};

function fake({ status = S(), spawn = ok(), traced = true, handTo = null, behind = false, sync = null } = {}) {
  const calls = [];
  const deps = {
    status: () => status,
    handTo: (cwd, init, s, o) => { calls.push(['handTo', s, o.conductor]); return handTo || { ok: true }; },
    handBack: (cwd, init, s) => { calls.push(['handBack', s]); return { ok: true }; },
    stop: (cwd, init, o) => calls.push(['stop', o.reason]),
    buildStatus: () => ({ ok: true, budget: { used: { usd: 2 }, limits: { max_usd: 10 } } }),
    spawn: (cwd, args) => { calls.push(['spawn', args]); return spawn; },
    traced: () => traced,
    log: () => {},
    uuid: () => 'uuid-1',
    ensureDeps: () => ({ ran: false }),
    retry: (cwd, init, slug, kind) => { calls.push([kind === 'stage_ok' ? 'stage_ok' : 'retry', kind]); counts[kind] = (counts[kind] || 0) + 1; return counts[kind]; },
    park: (cwd, init, slug, reason) => { calls.push(['park', reason]); return { ok: true, blocked: ['board'] }; },
    resume: () => calls.push(['resume']),
    checkout: () => '/x',
    behind: () => behind,
    sync: () => { calls.push(['sync']); return sync; },
  };
  const counts = {};
  return { deps, calls, counts };
}

test('yolo stage hands the run to a fresh headless session for one /sir:build stage, then back to the conductor', () => {
  const { deps, calls } = fake();
  const r = stage('/x', INIT, { session: CONDUCTOR, deps });
  assert.equal(r.ok, true, r.reason);
  assert.deepEqual(calls.map((c) => c[0]), ['handTo', 'spawn', 'handBack', 'stage_ok'], 'handed over before the session starts, back after it ends');
  assert.deepEqual(calls[0], ['handTo', 'uuid-1', CONDUCTOR]);
  const a = calls[1][1];
  assert.deepEqual(a.slice(0, 2), ['-p', '/sir:build scaffold --once']);
  assert.equal(a[a.indexOf('--session-id') + 1], 'uuid-1', 'the session handed the run is the one that runs');
  assert.equal(a[a.indexOf('--permission-mode') + 1], 'auto');
  assert.equal(a[a.indexOf('--permission-prompts') + 1], 'none');
  assert.equal(a[a.indexOf('--max-budget-usd') + 1], '8', 'capped at what is left of the build budget');
  assert.ok(!a.includes('--bare'), '--bare skips sir\'s hooks: the gate would be off');
  assert.equal(r.session, 'uuid-1');

  const fresh = fake({ status: S({ started: false }) });
  stage('/x', INIT, { session: CONDUCTOR, deps: fresh.deps });
  const b = fresh.calls[1][1];
  assert.deepEqual(b.slice(0, 2), ['-p', '/sir:build work/briefs/scaffold.md --once'], 'a build not started yet starts from its brief');
  assert.ok(!b.includes('--max-budget-usd'));
});

test('SIR_STAGE_ARGS passes only loading flags to a stage session; anything else drops the list', () => {
  const loop = require('../lib/loop');
  const env = (v) => ({ SIR_STAGE_ARGS: JSON.stringify(v) });
  assert.deepEqual(loop.extraArgs(env(['--plugin-dir', '/p', '--setting-sources', 'project,local', '--model', 'sonnet'])), ['--plugin-dir', '/p', '--setting-sources', 'project,local', '--model', 'sonnet']);
  assert.deepEqual(loop.extraArgs(env(['--plugin-dir', '/p', '--dangerously-skip-permissions'])), []);
  assert.deepEqual(loop.extraArgs(env(['--permission-mode', 'bypassPermissions'])), []);
  assert.deepEqual(loop.extraArgs(env(['--model', '--dangerously-skip-permissions'])), []);
  assert.deepEqual(loop.extraArgs({ SIR_STAGE_ARGS: 'not json' }), []);
  assert.deepEqual(loop.extraArgs({}), []);
  const prev = process.env.SIR_STAGE_ARGS;
  process.env.SIR_STAGE_ARGS = JSON.stringify(['--plugin-dir', '/p']);
  try {
    const a = loop.stageArgs('x', { sessionId: 'u' });
    assert.deepEqual(a.slice(-2), ['--plugin-dir', '/p']);
    assert.equal(a[a.indexOf('--permission-mode') + 1], 'auto', 'the stage keeps its own permission mode');
  } finally { if (prev === undefined) delete process.env.SIR_STAGE_ARGS; else process.env.SIR_STAGE_ARGS = prev; }
});

test('yolo stage: a failed session is tried again by the next stage, then parked; only one sir\'s hooks never traced stops the run', () => {
  // The owner's rule: a run finishes the initiative unattended. A failed session is no reason to stop it.
  const failed = fake({ spawn: ok({ exit: 1, error: 'usage limit reached' }) });
  const a = stage('/x', INIT, { session: CONDUCTOR, deps: failed.deps });
  assert.equal(a.ok, true);
  assert.equal(a.stopped, undefined);
  assert.match(a.failed, /stage session failed \(exit 1: usage limit reached\)/);
  assert.deepEqual(failed.calls.map((c) => c[0]), ['handTo', 'spawn', 'handBack', 'retry']);
  const again = stage('/x', INIT, { session: CONDUCTOR, deps: failed.deps });
  assert.equal(again.ok, true);
  assert.equal(again.parked, 'scaffold');
  assert.match(again.reason, /failed.*twice/);
  assert.ok(!failed.calls.some((c) => c[0] === 'stop'), 'never a run stop');

  const blind = fake({ traced: false });
  // (a successful session clears the failure count, so only failures in a row park)
  const b = stage('/x', INIT, { session: CONDUCTOR, deps: blind.deps });
  assert.equal(b.stopped, true);
  assert.match(b.reason, /hooks did not run.*gate and done-gate were off/);

  const thrown = fake();
  thrown.deps.spawn = () => { throw new Error('spawn EACCES'); };
  assert.throws(() => stage('/x', INIT, { session: CONDUCTOR, deps: thrown.deps }));
  assert.deepEqual(thrown.calls.map((c) => c[0]), ['handTo', 'handBack']);
});

test('yolo stage recovers a stopped build once per stop in a fresh session, then parks it; a spent budget parks at once', () => {
  const stopped = (over = {}) => S({ detail: 'recover scaffold: it stopped: SCAF-001: AC3 UNCLEAR', recover: { reason: 'SCAF-001: AC3 UNCLEAR', budget: false, retries: 0, total: 0, ...over } });
  const first = fake({ status: stopped() });
  const a = stage('/x', INIT, { session: CONDUCTOR, deps: first.deps });
  assert.equal(a.ok, true, a.reason);
  assert.equal(a.retried, 'SCAF-001: AC3 UNCLEAR');
  assert.deepEqual(first.calls.map((c) => c[0]), ['handTo', 'retry', 'resume', 'spawn', 'handBack', 'stage_ok'], 'the feature is held before it is resumed');

  const second = fake({ status: stopped({ retries: 1, total: 1 }) });
  const b = stage('/x', INIT, { session: CONDUCTOR, deps: second.deps });
  assert.equal(b.ok, true);
  assert.equal(b.parked, 'scaffold');
  assert.deepEqual(b.blocked, ['board']);
  assert.match(b.reason, /stopped again after a retry: SCAF-001: AC3 UNCLEAR/);
  assert.deepEqual(second.calls.map((c) => c[0]), ['handTo', 'park', 'handBack'], 'no session is spent on it, and it is handed back');

  const many = fake({ status: stopped({ retries: 0, total: 3 }) });
  assert.match(stage('/x', INIT, { session: CONDUCTOR, deps: many.deps }).reason, /stopped 4 times/);

  const broke = fake({ status: stopped({ reason: 'budget exceeded: max_usd (21 > 20)', budget: true }) });
  const c = stage('/x', INIT, { session: CONDUCTOR, deps: broke.deps });
  assert.equal(c.parked, 'scaffold');
  assert.match(c.reason, /budget is spent/);
});

// 5.26.2: a recovery that only polled the PR stopped again on the same conflict; the default branch comes in first.
test('yolo stage carries the default branch into a PR that conflicts with it before the session, without spending a retry', () => {
  const conflict = (over = {}) => S({ detail: 'recover scaffold: it stopped: PR #7 has a merge conflict with main', recover: { reason: 'PR #7 has a merge conflict with main', budget: false, retries: 1, total: 2, ...over } });
  // A code conflict: left for this stage's session (next: sync), even after an earlier retry.
  const left = fake({ status: conflict(), behind: true, sync: { ok: false, reason: 'build/scaffold has conflicts with main in src/a.js', conflicts: ['src/a.js'] } });
  const a = stage('/x', INIT, { session: CONDUCTOR, deps: left.deps });
  assert.equal(a.ok, true, a.reason);
  assert.equal(a.parked, undefined, 'not parked: the sync is progress');
  assert.deepEqual(left.calls.map((c) => c[0]), ['handTo', 'resume', 'sync', 'spawn', 'handBack', 'stage_ok'], 'no retry counted');
  assert.match(a.retried, /sir build sync: build\/scaffold has conflicts with main in src\/a\.js/);
  // A clean merge, pushed: the session polls the PR afresh.
  const clean = fake({ status: conflict(), behind: true, sync: { ok: true, merged: true, pushed: true, summary: '3 commit(s) of main' } });
  const b = stage('/x', INIT, { session: CONDUCTOR, deps: clean.deps });
  assert.match(b.retried, /3 commit\(s\) of main, pushed/);
  assert.deepEqual(clean.calls.map((c) => c[0]), ['handTo', 'resume', 'sync', 'spawn', 'handBack', 'stage_ok']);
  // Nothing to bring in: an ordinary recovery, so a PR that cannot be synced past is parked as before.
  const none = fake({ status: conflict(), behind: true, sync: { ok: true, merged: false } });
  const c = stage('/x', INIT, { session: CONDUCTOR, deps: none.deps });
  assert.equal(c.parked, 'scaffold');
  assert.match(c.reason, /stopped again after a retry/);
  // A sync already waiting for a session brings in nothing new: an ordinary recovery, capped like any other, so a
  // conflict no session resolves is parked rather than retried without end.
  const waiting = fake({ status: conflict(), behind: true, sync: { ok: false, reason: 'a sync of build/scaffold waits for a session: resolve it, then sir build sync scaffold --continue', sync: { conflicts: ['src/a.js'] } } });
  const w = stage('/x', INIT, { session: CONDUCTOR, deps: waiting.deps });
  assert.equal(w.parked, 'scaffold', JSON.stringify(w));
  assert.match(w.reason, /stopped again after a retry/);
  const first = fake({ status: conflict({ retries: 0, total: 0 }), behind: true, sync: { ok: false, reason: 'a sync of build/scaffold waits for a session', sync: { conflicts: ['src/a.js'] } } });
  stage('/x', INIT, { session: CONDUCTOR, deps: first.deps });
  assert.ok(first.calls.some((x) => x[0] === 'retry'), 'a waiting sync spends a retry');
  // Not behind (any other stop): no sync at all.
  const other = fake({ status: conflict({ retries: 0, total: 0 }), behind: false });
  stage('/x', INIT, { session: CONDUCTOR, deps: other.deps });
  assert.ok(!other.calls.some((x) => x[0] === 'sync'));
});

test('behindDefault reads the build\'s last sir ship ready result: a conflict or behind reason, nothing else', () => {
  const { behindDefault } = require('../lib/yolo-stage');
  const dir = initRepo({ 'a.txt': 'a\n' });
  fs.mkdirSync(path.join(dir, 'work', 'briefs'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'work', 'briefs', 'demo.md'), '# Demo\n');
  git(dir, 'add', '-A'); git(dir, 'commit', '-q', '-m', 'init');
  const started = cli(dir, ['build', 'start', 'demo', '--brief', 'work/briefs/demo.md']);
  assert.equal(started.code, 0, started.stdout + started.stderr);
  const branch = 'build/demo';
  assert.equal(behindDefault(dir, 'demo'), false, 'no ready result: not behind');
  const ready = path.join(dir, '.sir', 'runs', 'ship', branch.replace(/\//g, '__'), 'ready.json');
  fs.mkdirSync(path.dirname(ready), { recursive: true });
  for (const [kind, want] of [['conflict', true], ['behind', true], ['failing_check', false]]) {
    fs.writeFileSync(ready, JSON.stringify({ exit: 1, reasons: [{ kind, detail: 'x' }] }));
    assert.equal(behindDefault(dir, 'demo'), want, kind);
  }
});

test('yolo stage refuses without a conductor, when no build stage is next, and when the run will not be handed over', () => {
  assert.equal(stage('/x', INIT, { deps: fake().deps }).ok, false);
  const merge = fake({ status: S({ next: 'merge', detail: 'scaffold: PR #1 is green' }) });
  assert.match(stage('/x', INIT, { session: CONDUCTOR, deps: merge.deps }).reason, /next is merge/);
  assert.equal(merge.calls.length, 0);
  const notOwner = fake({ handTo: { ok: false, reason: 'this session does not own the /sir:yolo game run' } });
  assert.match(stage('/x', INIT, { session: 'other', deps: notOwner.deps }).reason, /does not own/);
  assert.deepEqual(notOwner.calls.map((c) => c[0]), ['handTo']);
  const noCheckout = fake();
  noCheckout.deps.checkout = () => { throw new Error('git worktree add: busy'); };
  const nc = stage('/x', INIT, { session: CONDUCTOR, deps: noCheckout.deps });
  assert.match(nc.reason, /checkout could not be made: git worktree add: busy/);
  assert.deepEqual(noCheckout.calls.map((c) => c[0]), ['handTo', 'park', 'handBack']);
});

// ---------------------------------------------------------------- the real run state, the gate and the hooks

const GH = path.join(__dirname, 'fixtures', 'gh-merge-stub');
const ROADMAP = '# Roadmap\n\n| Phase | Goal | Features | Exit criteria | Depends on |\n|---|---|---|---|---|\n| 1 | Skeleton | scaffold | checks run | |\n| 2 | Play | board | playable | 1 |\n';
const fire = (dir, event, session, extra = {}) => hook('sir-hook.js', { hook_event_name: event, session_id: session, cwd: dir, ...extra });
const typed = { type: 'user', isSidechain: false, origin: { kind: 'human' }, message: { role: 'user', content: `<command-message>sir:yolo</command-message>\n<command-name>/sir:yolo</command-name>\n<command-args>${INIT}</command-args>` } };

// A repo with the initiative, a bare origin, and a conductor session that typed /sir:yolo and started the run.
function started() {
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
  const tx = path.join(tmpdir('sir-yolo-tx-'), 'session.jsonl');
  fs.writeFileSync(tx, JSON.stringify(typed) + '\n');
  assert.equal(fire(dir, 'SessionStart', CONDUCTOR, { source: 'startup', transcript_path: tx }).code, 0);
  const r = cli(dir, ['yolo', 'start', INIT, '--session', CONDUCTOR], undefined, env);
  assert.equal(r.code, 0, r.stdout);
  return { dir, env };
}
const marker = (dir) => JSON.parse(fs.readFileSync(path.join(dir, '.sir/runs/yolo-marker.json'), 'utf8'));
const runState = (dir) => JSON.parse(fs.readFileSync(path.join(dir, '.sir/runs/yolo', INIT, 'state.json'), 'utf8'));
const stopHook = (dir, session) => fire(dir, 'Stop', session, { stop_hook_active: false }).json;

test('while a stage is out the stage session holds its feature: the marker, the guard, the done-gate; then it goes back', () => {
  const s = started();
  const yolo = require('../lib/yolo');
  assert.equal(yolo.handTo(s.dir, INIT, 'stage-1', { conductor: 'someone-else' }).ok, false, 'only the session that owns the run hands it over');
  assert.equal(yolo.handTo(s.dir, INIT, 'stage-1', { conductor: CONDUCTOR }).ok, true);
  assert.equal(marker(s.dir).session_id, CONDUCTOR, 'the conductor keeps the run (5.26.0)');
  assert.deepEqual(marker(s.dir).stages, { 'stage-1': { slug: 'scaffold', branch: 'build/scaffold' } }, 'the stage session holds its feature');
  assert.equal(yolo.handTo(s.dir, INIT, 'stage-2', { conductor: 'stage-1' }).ok, false, 'a stage session cannot start a stage of its own');
  assert.match(yolo.handTo(s.dir, INIT, 'stage-2', { conductor: CONDUCTOR, slug: 'scaffold' }).reason, /already running/, 'one stage per feature');
  assert.match(yolo.handTo(s.dir, INIT, 'stage-2', { conductor: CONDUCTOR, slug: 'board' }).reason, /not ready/, 'board waits for the scaffold');
  assert.equal(cli(s.dir, ['yolo', 'merge', INIT, '--session', CONDUCTOR], undefined, s.env).json.ok, false, 'the conductor holds nothing while the stage is out');
  assert.equal(stopHook(s.dir, 'stage-1'), null, 'a stage session ends after its stage');
  assert.equal(stopHook(s.dir, CONDUCTOR), null, 'the conductor may end its turn while it waits for the stage');

  assert.equal(yolo.handBack(s.dir, INIT, 'stage-9').ok, false, 'only the session holding the run hands it back');
  assert.equal(yolo.handBack(s.dir, INIT, 'stage-1').ok, true);
  assert.equal(marker(s.dir).session_id, CONDUCTOR);
  assert.deepEqual(marker(s.dir).stages, {});
  assert.equal(runState(s.dir).session, CONDUCTOR);
  assert.equal(stopHook(s.dir, CONDUCTOR).decision, 'block', 'back with the conductor, the run holds it again');
});

test('a feature parked while its stage holds it, the last one left, ends the run when the stage hands it back', () => {
  const s = started();
  const yolo = require('../lib/yolo');
  assert.equal(yolo.handTo(s.dir, INIT, 'stage-1', { conductor: CONDUCTOR }).ok, true);
  const p = yolo.park(s.dir, INIT, 'scaffold', { reason: 'x', internal: true });
  assert.deepEqual(p.blocked, ['board']);
  assert.equal(p.done, false, 'its stage is still out');
  assert.equal(yolo.handBack(s.dir, INIT, 'stage-1').ok, true);
  assert.ok(runState(s.dir).done, 'nothing left: the run is done');
  assert.equal(fs.existsSync(path.join(s.dir, '.sir/runs/yolo-marker.json')), false, 'and its marker cleared');
});

test('a secret-guard denial in a stage session blocks the action, does not stop the run, and is reported', () => {
  const s = started();
  const yolo = require('../lib/yolo');
  assert.equal(yolo.handTo(s.dir, INIT, 'stage-1', { conductor: CONDUCTOR }).ok, true);
  const d = fire(s.dir, 'PreToolUse', 'stage-1', { tool_name: 'Bash', tool_input: { command: 'gh auth token' } });
  assert.equal(d.json.hookSpecificOutput.permissionDecision, 'deny');
  assert.equal(yolo.handBack(s.dir, INIT, 'stage-1').ok, true);
  const st = yolo.status(s.dir, INIT);
  assert.notEqual(st.next, 'stopped', 'the owner chose deny-and-continue');
  assert.equal(st.guard_denials.length, 1);
  assert.equal(st.guard_denials[0].rule, 'credential-print');
  assert.equal(st.guard_denials[0].session, 'stage-1');
  assert.match(d.json.hookSpecificOutput.permissionDecisionReason, /go on with the task without it/);
});

test('a typed /sir:yolo after a stage that never handed back takes the run back', () => {
  const s = started();
  const yolo = require('../lib/yolo');
  assert.equal(yolo.handTo(s.dir, INIT, 'stage-1', { conductor: CONDUCTOR }).ok, true);
  const r = cli(s.dir, ['yolo', 'start', INIT, '--session', CONDUCTOR], undefined, s.env);
  assert.equal(r.code, 0, r.stdout);
  assert.ok(r.json.steps.some((x) => /stage-1/.test(x)), JSON.stringify(r.json.steps));
  assert.deepEqual(runState(s.dir).stages, {});
  assert.equal(marker(s.dir).session_id, CONDUCTOR);
});

test('sir yolo stage CLI: the stub stage session is traced and logged, and the run comes back to the conductor', () => {
  const s = started();
  const stubDir = tmpdir('claude-stub-');
  const argsFile = path.join(stubDir, 'args.json');
  const stub = path.join(stubDir, 'claude');
  // A session that only starts: sir's SessionStart hook traces the id it was given, and it reads the marker.
  fs.writeFileSync(stub, `#!/usr/bin/env node
const fs = require('fs');
const a = process.argv.slice(2);
const id = a[a.indexOf('--session-id') + 1];
const m = JSON.parse(fs.readFileSync(${JSON.stringify(path.join(s.dir, '.sir/runs/yolo-marker.json'))}, 'utf8'));
fs.writeFileSync(${JSON.stringify(argsFile)}, JSON.stringify({ args: a, marker: m.stages[id] || null, cwd: fs.realpathSync(process.cwd()) }));
require('child_process').spawnSync(process.execPath, [${JSON.stringify(path.join(ROOT, 'hooks', 'bin', 'sir-hook.js'))}, 'session-start'], { input: JSON.stringify({ hook_event_name: 'SessionStart', source: 'startup', session_id: id, cwd: process.cwd() }) });
process.stdout.write(JSON.stringify({ type: 'result', is_error: false, total_cost_usd: 0.3, permission_denials: [{ tool_name: 'Write', tool_use_id: 't1', tool_input: { file_path: '/elsewhere' } }], session_id: id }) + '\\n');
`);
  fs.chmodSync(stub, 0o755);
  assert.equal(cli(s.dir, ['yolo', 'stage'], undefined, s.env).code, 2);
  const r = cli(s.dir, ['yolo', 'stage', INIT, '--session', CONDUCTOR], undefined, { ...s.env, SIR_CLAUDE: stub });
  assert.equal(r.code, 0, r.stdout + r.stderr);
  const seen = JSON.parse(fs.readFileSync(argsFile, 'utf8'));
  assert.deepEqual(seen.args.slice(0, 2), ['-p', '/sir:build work/briefs/scaffold.md --once']);
  const id = seen.args[seen.args.indexOf('--session-id') + 1];
  assert.match(id, /^[0-9a-f-]{36}$/, 'claude takes a UUID');
  assert.deepEqual(seen.marker, { slug: 'scaffold', branch: 'build/scaffold' }, 'the stage session held its feature while it ran');
  assert.equal(seen.cwd, fs.realpathSync(path.join(s.dir, '.claude', 'builds', 'scaffold')), 'in the feature\'s own checkout');
  assert.equal(marker(s.dir).session_id, CONDUCTOR);
  assert.deepEqual(marker(s.dir).stages, {}, 'and the conductor holds it all after');
  assert.deepEqual(r.json.permission_denials, ['Write']);
  assert.deepEqual(r.json.denied_calls, ['Write /elsewhere'], 'what was denied, not only the tool');
  const log = fs.readFileSync(path.join(s.dir, '.sir/runs/yolo', INIT, 'stages.jsonl'), 'utf8').trim().split('\n').map(JSON.parse);
  assert.equal(log.length, 1);
  assert.equal(log[0].session, id);
  assert.deepEqual(log[0].denied, [{ tool_name: 'Write', tool_use_id: 't1', tool_input: { file_path: '/elsewhere' } }], 'the e2e graders read a stage session\'s denials here');

  // A stage session that never ran sir's hooks stops the run.
  const blind = path.join(stubDir, 'blind');
  fs.writeFileSync(blind, `#!/usr/bin/env node\nprocess.stdout.write(JSON.stringify({ type: 'result', is_error: false, total_cost_usd: 0.1, permission_denials: [] }) + '\\n');\n`);
  fs.chmodSync(blind, 0o755);
  const b = cli(s.dir, ['yolo', 'stage', INIT, '--session', CONDUCTOR], undefined, { ...s.env, SIR_CLAUDE: blind });
  assert.equal(b.code, 1);
  assert.match(b.json.reason, /hooks did not run/);
  assert.equal(cli(s.dir, ['yolo', 'status', INIT], undefined, s.env).json.next, 'stopped');
});

test('/sir:yolo conducts and never builds in its own session', () => {
  const s = fs.readFileSync(path.join(__dirname, '..', 'skills', 'yolo', 'SKILL.md'), 'utf8');
  assert.match(s, /sir yolo stage <initiative> --feature <slug> --session \$\{CLAUDE_SESSION_ID\}/);
  assert.match(s, /run_in_background: true/);
  assert.match(s, /Never build in this session/);
  assert.doesNotMatch(s, /follow its Steps 0 to 2/, 'the conductor no longer runs /sir:build itself');
});
