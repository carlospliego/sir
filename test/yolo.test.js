'use strict';
// /sir:yolo: an initiative built feature by feature, each green PR merged, init re-run after the scaffold.
// The CLI is driven through bin/sir.js and the hooks through sir-hook.js; a gh stub merges on a bare origin.
// What a build's stages do is /sir:build's (test/e2e/build-lifecycle.test.js); here `build.status` is replaced
// in-process where a test needs a build at a given stage.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { initRepo, cli, git, hook, tmpdir, ROOT } = require('./helpers');
const yaml = require('../lib/yaml');
const fm = require('../lib/frontmatter');

const GH = path.join(__dirname, 'fixtures', 'gh-merge-stub');
const SIR = path.join(ROOT, 'bin', 'sir.js');
const SESSION = 'yolo-s1';
const INIT = 'game';

const ROADMAP = `# Roadmap

| Phase | Goal | Features | Exit criteria | Depends on |
|---|---|---|---|---|
| 1 | Skeleton | scaffold | checks run | |
| 2 | Play | board, moves | a game is playable | 1 |
`;

function transcript(dir, rows) {
  const f = path.join(tmpdir('sir-yolo-tx-'), 'session.jsonl');
  fs.writeFileSync(f, rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
  return f;
}
const typed = (args, extra = {}) => ({ type: 'user', isSidechain: false, origin: { kind: 'human' }, message: { role: 'user', content: `<command-message>sir:yolo</command-message>\n<command-name>/sir:yolo</command-name>\n<command-args>${args}</command-args>` }, ...extra });

function fire(dir, event, extra = {}) {
  const r = hook('sir-hook.js', { hook_event_name: event, session_id: SESSION, cwd: dir, ...extra });
  assert.equal(r.code, 0, r.stderr);
  return r;
}

// A sir repo with an initiative, its briefs, a bare origin, and a traced session whose transcript has the rows.
function setup({ rows = [typed(INIT)], briefs = ['scaffold', 'board', 'moves'], trace = true } = {}) {
  const dir = initRepo({ 'README.md': '# game\n' });
  fs.mkdirSync(path.join(dir, 'work/initiatives', INIT), { recursive: true });
  fs.writeFileSync(path.join(dir, 'work/initiatives', INIT, 'roadmap.md'), ROADMAP);
  for (const b of briefs) {
    fs.mkdirSync(path.join(dir, 'work/briefs'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'work/briefs', `${b}.md`), `# Brief: ${b}\n`);
  }
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'sir and the initiative');
  const origin = path.join(tmpdir(), 'origin.git');
  git(path.dirname(origin), 'init', '-q', '--bare', '-b', 'main', origin);
  git(dir, 'remote', 'add', 'origin', origin);
  git(dir, 'push', '-q', '-u', 'origin', 'main');
  const stub = tmpdir('sir-gh-stub-');
  if (trace) fire(dir, 'SessionStart', { source: 'startup', transcript_path: transcript(dir, rows) });
  const env = { PATH: `${GH}:${process.env.PATH}`, GH_STUB_DIR: stub, GH_STUB_ORIGIN: origin };
  return { dir, origin, stub, env };
}

const yolo = (s, args) => cli(s.dir, ['yolo', ...args], undefined, s.env);
const gate = (dir, command, extra = {}) => {
  const r = fire(dir, 'PreToolUse', { tool_name: 'Bash', tool_input: { command }, ...extra });
  return r.json && r.json.hookSpecificOutput ? r.json.hookSpecificOutput.permissionDecision : 'none';
};
const enforce = (dir) => fs.writeFileSync(path.join(dir, '.sir/policy.yaml'), fs.readFileSync(path.join(dir, '.sir/policy.yaml'), 'utf8').replace(/^mode: warn/m, 'mode: enforce'));

// Run fn with PATH and the stub env set in this process (lib/github spawns gh from process.env).
function withEnv(env, fn) {
  const saved = {};
  for (const k of Object.keys(env)) { saved[k] = process.env[k]; process.env[k] = env[k]; }
  try { return fn(); } finally { for (const k of Object.keys(env)) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; } }
}

// build.status replaced for the slugs given; other slugs keep the real one.
function withBuilds(fake, fn) {
  const build = require('../lib/build');
  const real = build.status;
  build.status = (cwd, slug) => (slug in fake ? { ok: true, slug, ...fake[slug] } : real(cwd, slug));
  try { return fn(); } finally { build.status = real; }
}

function writeBuild(dir, slug, state) {
  const f = path.join(dir, '.sir/runs/build', slug, 'state.json');
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, JSON.stringify({ slug, branch: `build/${slug}`, started: new Date().toISOString(), integrated: [], stopped: null, ...state }, null, 2));
}

// ---------------------------------------------------------------- start

test('yolo start queues every roadmap feature in phase order and writes the marker for the typing session', () => {
  const s = setup();
  const r = yolo(s, ['start', INIT, '--session', SESSION]);
  assert.equal(r.code, 0, r.stdout);
  assert.deepEqual(r.json.queue.map((q) => q.slug), ['scaffold', 'board', 'moves']);
  assert.equal(r.json.next, 'build');
  const m = JSON.parse(fs.readFileSync(path.join(s.dir, '.sir/runs/yolo-marker.json'), 'utf8'));
  assert.equal(m.session_id, SESSION);
  assert.equal(m.initiative, INIT);
  assert.equal(m.branch, 'build/scaffold');
  const st = yolo(s, ['status', INIT]);
  assert.equal(st.json.slug, 'scaffold');
  assert.equal(st.json.brief, 'work/briefs/scaffold.md');
  assert.equal(st.json.started, false);
});

test('yolo start refuses without an initiative, a brief, the hooks, or a /sir:yolo a person typed', () => {
  assert.match(yolo(setup(), ['start', 'nope', '--session', SESSION]).json.reason, /no initiative "nope"/);
  assert.match(yolo(setup({ briefs: ['scaffold'] }), ['start', INIT, '--session', SESSION]).json.reason, /briefs missing: work\/briefs\/board\.md, work\/briefs\/moves\.md/);
  assert.match(yolo(setup({ trace: false }), ['start', INIT, '--session', SESSION]).json.reason, /hooks are not running/);
  assert.match(yolo(setup(), ['start', INIT]).json.reason, /--session/);
  const refused = [
    [],                                                                         // nothing typed
    [typed('other')],                                                           // another initiative
    [typed(INIT, { isSidechain: true })],                                       // a subagent's row
    [typed(INIT, { origin: { kind: 'tool' } })],                                // not a person's turn
    [{ type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 't1', content: typed(INIT).message.content }] } }], // printed by a command the model ran
    [{ ...typed(INIT), toolUseResult: { stdout: 'x' } }],
    [{ type: 'assistant', message: { role: 'assistant', content: typed(INIT).message.content } }],
    [{ type: 'user', message: { role: 'user', content: `please run ${typed(INIT).message.content}` } }], // not the whole turn
  ];
  for (const rows of refused) {
    const r = yolo(setup({ rows }), ['start', INIT, '--session', SESSION]);
    assert.equal(r.code, 1, JSON.stringify(rows));
    assert.match(r.json.reason, /no \/sir:yolo game typed/, JSON.stringify(rows));
  }
  assert.equal(yolo(setup({ rows: [typed(`${INIT} --extra`)] }), ['start', INIT, '--session', SESSION]).code, 0, 'the first word is the initiative');
});

test('yolo start refuses a second active run and a main checkout on an unrelated branch', () => {
  const s = setup();
  assert.equal(yolo(s, ['start', INIT, '--session', SESSION]).code, 0);
  fs.mkdirSync(path.join(s.dir, '.sir/runs/yolo/other'), { recursive: true });
  fs.writeFileSync(path.join(s.dir, '.sir/runs/yolo/other/state.json'), JSON.stringify({ initiative: 'other', queue: [], stopped: null, done: null }));
  assert.match(yolo(s, ['start', INIT, '--session', SESSION]).json.reason, /another \/sir:yolo run \(other\)/);
  const t = setup();
  git(t.dir, 'checkout', '-q', '-b', 'feature/x');
  assert.match(yolo(t, ['start', INIT, '--session', SESSION]).json.reason, /main checkout is on feature\/x/);
});

test('yolo start sets up the sandbox exemptions before it asks gh anything', (t) => {
  // A real /sir:yolo run in a repo that commits sandbox.enabled: `sir yolo start` ran sandboxed, gh could not verify
  // TLS there (x509 OSStatus -26276) and reported its token invalid, and start refused on gh before it reached the
  // step that writes the exemptions. Every retry refused the same way; the session sent the person after the token.
  const s = setup();
  fs.mkdirSync(path.join(s.dir, '.claude'), { recursive: true });
  fs.writeFileSync(path.join(s.dir, '.claude', 'settings.json'), JSON.stringify({ sandbox: { enabled: true } }));
  const bad = tmpdir('sir-gh-bad-');
  fs.writeFileSync(path.join(bad, 'gh'), '#!/bin/sh\necho "X Failed to log in to github.com account x (keyring)" >&2\nexit 1\n', { mode: 0o755 });
  const readiness = require('../lib/readiness');
  const y = require('../lib/yolo');
  const env = { ...s.env, PATH: `${bad}:${process.env.PATH}` };
  t.mock.method(readiness, 'insideSandbox', () => true);
  const r = withEnv(env, () => y.start(s.dir, INIT, { session: SESSION }));
  assert.equal(r.ok, false);
  assert.doesNotMatch(r.reason, /gh cannot reach GitHub/, 'not blamed on gh: gh never ran outside the sandbox');
  assert.match(r.reason, /alone in its own Bash call/);
  const excluded = JSON.parse(fs.readFileSync(path.join(s.dir, '.claude', 'settings.local.json'), 'utf8')).sandbox.excludedCommands;
  assert.ok(excluded.includes('node "*/bin/sir.js" yolo *'), 'the exemptions are written, so the next call runs outside');
  assert.equal(fs.existsSync(path.join(s.dir, '.sir/runs/yolo', INIT, 'state.json')), false, 'nothing queued');
  t.mock.method(readiness, 'insideSandbox', () => false);
  assert.match(withEnv(env, () => y.start(s.dir, INIT, { session: SESSION })).reason, /gh cannot reach GitHub/, 'outside the sandbox a real gh failure still refuses');
});

// ---------------------------------------------------------------- the gate

test('the yolo marker lets only its session open the current build PR and merge, and only through sir', () => {
  const s = setup();
  enforce(s.dir);
  const pr = (b) => `node "${SIR}" ship pr --branch ${b} --base main --title t --body-file .sir/runs/b.md --session ${SESSION}`;
  const merge = `node "${SIR}" yolo merge ${INIT} --session ${SESSION}`;
  assert.equal(gate(s.dir, pr('build/scaffold')), 'ask', 'no run: the human gate asks');
  assert.equal(gate(s.dir, merge), 'ask', 'no run: a merge through sir asks');
  assert.equal(yolo(s, ['start', INIT, '--session', SESSION]).code, 0);
  assert.equal(gate(s.dir, pr('build/scaffold')), 'none', 'the run\'s current build branch');
  assert.equal(gate(s.dir, `node ${SIR} ship pr --branch=build/scaffold --title t`), 'none');
  assert.equal(gate(s.dir, merge), 'none');
  assert.equal(gate(s.dir, pr('build/board')), 'ask', 'not the current build branch');
  assert.equal(gate(s.dir, pr('main')), 'ask');
  assert.equal(gate(s.dir, merge, { session_id: 'other-session' }), 'ask', 'another session');
  assert.equal(gate(s.dir, merge, { agent_type: 'sir:fix-author', agent_id: 'a1' }), 'ask', 'a subagent');
  assert.equal(gate(s.dir, 'gh pr merge 1 --merge'), 'deny', 'during the run, gh pr merge directly is denied [yolo-direct-merge]');
  for (const c of ['echo {} > .sir/runs/yolo-marker.json', 'cp /tmp/m.json .sir/runs/yolo-marker.json', 'rm .sir/runs/yolo/game/state.json']) assert.equal(gate(s.dir, c), 'deny', c);
  for (const t of ['Write', 'Edit']) {
    const r = fire(s.dir, 'PreToolUse', { tool_name: t, tool_input: { file_path: path.join(s.dir, '.sir/runs/yolo-marker.json'), content: '{}', old_string: 'a', new_string: 'b' } });
    assert.equal(r.json.hookSpecificOutput.permissionDecision, 'deny', t);
  }
  assert.equal(fire(s.dir, 'PreToolUse', { tool_name: 'Read', tool_input: { file_path: path.join(s.dir, '.sir/runs/yolo-marker.json') } }).json, null, 'reading the marker is fine');
  // Expired, or the run stopped (the marker is cleared): asks again.
  const mf = path.join(s.dir, '.sir/runs/yolo-marker.json');
  const m = JSON.parse(fs.readFileSync(mf, 'utf8'));
  fs.writeFileSync(mf, JSON.stringify({ ...m, expires: new Date(Date.now() - 1000).toISOString() }));
  assert.equal(gate(s.dir, merge), 'ask', 'expired');
  fs.writeFileSync(mf, JSON.stringify(m));
  assert.equal(yolo(s, ['stop', INIT, '--reason', 'enough']).code, 0);
  assert.equal(fs.existsSync(mf), false);
  assert.equal(gate(s.dir, merge), 'ask', 'stopped');
});

// Parallel features (5.26.0): a stage session works in its feature's checkout, reads the run's marker from the main
// checkout, and holds the run only for its own feature's branch. The run's state stays protected from there.
test('a stage session in a feature checkout holds the run for its feature only, and the run state stays protected', () => {
  const s = setup();
  assert.equal(yolo(s, ['start', INIT, '--session', SESSION]).code, 0);
  const y = mergedScaffold(s);
  const F = withEnv(s.env, () => require('../lib/yolo-stage').checkoutOf(s.dir, 'board'));
  enforce(F);
  assert.equal(y.handTo(s.dir, INIT, 'stage-b', { conductor: SESSION, slug: 'board' }).ok, true);
  const pr = (b, sess) => `node "${SIR}" ship pr --branch ${b} --base main --title t --body-file .sir/runs/b.md --session ${sess}`;
  assert.equal(gate(F, pr('build/board', 'stage-b'), { session_id: 'stage-b' }), 'none', 'its own feature\'s PR');
  assert.equal(gate(F, pr('build/moves', 'stage-b'), { session_id: 'stage-b' }), 'ask', 'not another feature\'s');
  assert.equal(gate(F, pr('build/board', 'stage-x'), { session_id: 'stage-x' }), 'ask', 'a session the run was not handed to');
  for (const t of ['Write', 'Edit']) {
    const r = fire(F, 'PreToolUse', { session_id: 'stage-b', tool_name: t, tool_input: { file_path: path.join(s.dir, '.sir/runs/yolo-marker.json'), content: '{}', old_string: 'a', new_string: 'b' } });
    assert.equal(r.json.hookSpecificOutput.permissionDecision, 'deny', `${t} of the main checkout's marker from a feature checkout`);
  }
  const w = fire(F, 'PreToolUse', { session_id: 'stage-b', tool_name: 'Write', tool_input: { file_path: path.join(s.dir, '.sir/runs/yolo', INIT, 'state.json'), content: '{}' } });
  assert.equal(w.json.hookSpecificOutput.permissionDecision, 'deny');
  // A path inside the feature checkout is judged by its path there, never as .claude/builds/<slug>/… of the main one.
  const pf = path.join(F, '.sir/policy.yaml');
  fs.writeFileSync(pf, fs.readFileSync(pf, 'utf8').replace(/^protected_paths: \[\].*$/m, 'protected_paths:\n  - { path: ".claude/**", class: protected, reason: "project rule" }'));
  assert.match(fs.readFileSync(pf, 'utf8'), /\.claude\/\*\*/);
  const own = fire(F, 'PreToolUse', { session_id: 'stage-b', tool_name: 'Write', tool_input: { file_path: path.join(F, 'src', 'board.js'), content: 'x' } });
  assert.notEqual(own.json && own.json.hookSpecificOutput && own.json.hookSpecificOutput.permissionDecision, 'deny', JSON.stringify(own.json));
  y.handBack(s.dir, INIT, 'stage-b');
  assert.equal(gate(F, pr('build/board', 'stage-b'), { session_id: 'stage-b' }), 'ask', 'handed back: no longer');
});

test('a merged feature\'s checkout is folded into the main checkout\'s records, then removed', () => {
  const s = setup();
  const features = require('../lib/features');
  const r = features.ensure(s.dir, 'board', { base: 'main' });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(features.ensure(s.dir, 'board', { base: 'main' }).created, false, 'made once');
  assert.equal(features.ensure(s.dir, '../x', { base: 'main' }).ok, false);
  const runs = path.join(r.root, '.sir', 'runs');
  fs.mkdirSync(path.join(runs, 'receipts', 'B-1'), { recursive: true });
  fs.writeFileSync(path.join(runs, 'receipts', 'B-1', 'r.json'), '{}');
  fs.writeFileSync(path.join(runs, 'gate.jsonl'), '{"from":"feature"}\n');
  fs.mkdirSync(path.join(s.dir, '.sir', 'runs'), { recursive: true });
  fs.writeFileSync(path.join(s.dir, '.sir', 'runs', 'gate.jsonl'), '{"from":"main"}\n');
  assert.deepEqual(Object.keys(features.list(s.dir)), ['board']);
  const rm = features.remove(s.dir, 'board');
  assert.equal(rm.ok, true, JSON.stringify(rm));
  assert.equal(fs.existsSync(r.root), false);
  assert.ok(fs.existsSync(path.join(s.dir, '.sir/runs/receipts/B-1/r.json')));
  assert.equal(fs.readFileSync(path.join(s.dir, '.sir/runs/gate.jsonl'), 'utf8'), '{"from":"main"}\n{"from":"feature"}\n');
  assert.deepEqual(features.list(s.dir), {});
});

// ---------------------------------------------------------------- status

test('yolo status walks build → merge → build (the features of a phase at once) → … → done', () => {
  const s = setup();
  assert.equal(yolo(s, ['start', INIT, '--session', SESSION]).code, 0);
  const st = (fake) => withBuilds(fake, () => require('../lib/yolo').status(s.dir, INIT));
  assert.equal(st({}).next, 'build');
  writeBuild(s.dir, 'scaffold', {});
  let r = st({ scaffold: { next: 'do', detail: 'DEMO-001' } });
  assert.equal(r.next, 'build');
  assert.equal(r.started, true);
  assert.match(r.detail, /resume scaffold at do/);
  r = st({ scaffold: { next: 'done', shipped: { pr: 1, url: 'u' } } });
  assert.equal(r.next, 'merge');
  // A stopped build is not a run stop: the next stage recovers it (lib/yolo-stage.js).
  r = st({ scaffold: { next: 'stopped', detail: 'repair cap' } });
  assert.equal(r.next, 'build');
  assert.match(r.detail, /recover scaffold: it stopped: repair cap/);
  assert.deepEqual(r.recover, { reason: 'repair cap', budget: false, retries: 0, total: 0 });
  // Recorded merges, as sir yolo merge writes them. Board and moves wait only for the scaffold: both build now.
  const sf = path.join(s.dir, '.sir/runs/yolo', INIT, 'state.json');
  const state = JSON.parse(fs.readFileSync(sf, 'utf8'));
  r = st({});
  assert.deepEqual(r.queue.slice(1).map((q) => q.state), ['waiting', 'waiting'], 'nothing builds before the scaffold merges');
  assert.deepEqual(r.queue[1].waiting_on, ['scaffold']);
  state.merged = { scaffold: { pr: 1 } };
  fs.writeFileSync(sf, JSON.stringify(state));
  r = st({});
  assert.equal(r.next, 'build');
  assert.equal(r.slug, 'board');
  assert.deepEqual(r.actions.map((a) => a.slug), ['board', 'moves']);
  assert.equal(r.slots, 2, 'yolo.parallel defaults to 2');
  state.stages = { board: { session: 'stage-b', at: 'x' } };
  fs.writeFileSync(sf, JSON.stringify(state));
  r = st({});
  assert.deepEqual(r.actions.map((a) => a.slug), ['moves'], 'one slot left');
  assert.deepEqual(r.in_flight.map((x) => x.slug), ['board']);
  state.stages = { board: { session: 'stage-b', at: 'x' }, moves: { session: 'stage-m', at: 'x' } };
  fs.writeFileSync(sf, JSON.stringify(state));
  assert.equal(st({}).next, 'wait', 'every slot is taken: wait for a stage');
  state.stages = {};
  state.merged = { scaffold: { pr: 1 }, board: { pr: 2 }, moves: { pr: 3 } };
  fs.writeFileSync(sf, JSON.stringify(state));
  r = st({});
  assert.equal(r.next, 'done');
  assert.deepEqual(r.queue.map((q) => q.state), ['merged', 'merged', 'merged']);
});

test('a roadmap with no Depends on column builds phase after phase; within a phase the features build at once', () => {
  const s = setup();
  fs.writeFileSync(path.join(s.dir, 'work/initiatives', INIT, 'roadmap.md'), '# Roadmap\n\n| Phase | Goal | Features | Exit criteria |\n|---|---|---|---|\n| 1 | Skeleton | scaffold | checks run |\n| 2 | Play | board, moves | playable |\n| 3 | Polish | score | done |\n');
  fs.writeFileSync(path.join(s.dir, 'work/briefs/score.md'), '# Brief: score\n');
  git(s.dir, 'add', '-A');
  git(s.dir, 'commit', '-q', '-m', 'roadmap');
  assert.equal(yolo(s, ['start', INIT, '--session', SESSION]).code, 0);
  const sf = path.join(s.dir, '.sir/runs/yolo', INIT, 'state.json');
  const state = JSON.parse(fs.readFileSync(sf, 'utf8'));
  assert.deepEqual(state.queue.map((q) => [q.slug, q.deps]), [['scaffold', []], ['board', ['scaffold']], ['moves', ['scaffold']], ['score', ['scaffold', 'board', 'moves']]]);
  state.merged = { scaffold: {}, board: {} };
  fs.writeFileSync(sf, JSON.stringify(state));
  const r = withBuilds({}, () => require('../lib/yolo').status(s.dir, INIT));
  assert.deepEqual(r.actions.map((a) => a.slug), ['moves'], 'score waits for all of phase 2');
  assert.deepEqual(r.queue.find((q) => q.slug === 'score').waiting_on, ['moves']);
});

test('a build that began in the main checkout before 5.26.0 finishes there, alone', () => {
  const s = setup();
  assert.equal(yolo(s, ['start', INIT, '--session', SESSION]).code, 0);
  const sf = path.join(s.dir, '.sir/runs/yolo', INIT, 'state.json');
  const state = JSON.parse(fs.readFileSync(sf, 'utf8'));
  state.merged = { scaffold: {} };
  fs.writeFileSync(sf, JSON.stringify(state));
  git(s.dir, 'checkout', '-q', '-b', 'build/board');
  writeBuild(s.dir, 'board', {});
  const r = withBuilds({}, () => require('../lib/yolo').status(s.dir, INIT));
  assert.equal(r.legacy, 'board');
  assert.equal(r.width, 1);
  assert.deepEqual(r.actions.map((a) => a.slug), ['board']);
  assert.match(r.queue.find((q) => q.slug === 'moves').why, /builds in the main checkout/);
  assert.equal(require('../lib/yolo-stage').checkoutOf(s.dir, 'board', { legacy: 'board' }), require('../lib/repo').repoMain(s.dir));
  assert.equal(fs.existsSync(path.join(s.dir, '.claude', 'builds')), false, 'no feature checkout is made for it');
});

test('sir build status names the yolo run a build belongs to', () => {
  const s = setup();
  const yl = require('../lib/yolo');
  const ctx = require('../lib/work').context(s.dir);
  assert.equal(require('../lib/yolo').runFor(ctx, 'board'), null);
  assert.equal(yolo(s, ['start', INIT, '--session', SESSION]).code, 0);
  assert.equal(yl.runFor(ctx, 'board'), INIT);
  assert.equal(yl.runFor(ctx, 'unrelated'), null);
  assert.ok(fs.readFileSync(path.join(ROOT, 'lib/build.js'), 'utf8').includes("require('./yolo').runFor(ctx, slug)"));
});

// ---------------------------------------------------------------- merge

// The scaffold's build: its branch pushed and its PR open and green in the stub.
function shippedScaffold(s, { prOverrides = {} } = {}) {
  git(s.dir, 'checkout', '-q', '-b', 'build/scaffold');
  fs.writeFileSync(path.join(s.dir, 'package.json'), JSON.stringify({ name: 'game', version: '0.1.0', scripts: { test: 'node --test', lint: 'node -e 0' } }));
  git(s.dir, 'add', 'package.json');
  git(s.dir, 'commit', '-q', '-m', 'scaffold');
  git(s.dir, 'push', '-q', '-u', 'origin', 'build/scaffold');
  const head = git(s.dir, 'rev-parse', 'HEAD');
  fs.writeFileSync(path.join(s.stub, 'pr-1.json'), JSON.stringify({ number: 1, url: 'https://github.com/stub/repo/pull/1', state: 'OPEN', headRefOid: head, headRefName: 'build/scaffold', baseRefName: 'main', mergeable: 'MERGEABLE', mergeStateStatus: 'CLEAN', commits: [], ...prOverrides }));
  writeBuild(s.dir, 'scaffold', { shipped: { pr: 1, url: 'https://github.com/stub/repo/pull/1' } });
  return head;
}

test('yolo merge merges the green PR, fast-forwards the default branch and moves the marker to the next build', () => {
  const s = setup();
  assert.equal(yolo(s, ['start', INIT, '--session', SESSION]).code, 0);
  const head = shippedScaffold(s);
  const r = withEnv(s.env, () => withBuilds({ scaffold: { next: 'done', shipped: { pr: 1, url: 'u' } } }, () => require('../lib/yolo').merge(s.dir, INIT, { session: SESSION })));
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(git(s.dir, 'rev-parse', '--abbrev-ref', 'HEAD'), 'main');
  assert.equal(git(s.dir, 'merge-base', '--is-ancestor', head, 'main'), '', 'main holds the build');
  assert.equal(git(s.dir, 'rev-parse', 'main'), git(s.origin, 'rev-parse', 'main'), 'local main = origin main');
  assert.match(fs.readFileSync(path.join(s.stub, 'merges.log'), 'utf8'), new RegExp(`pr merge 1 --merge --match-head-commit ${head}`));
  const st = withBuilds({}, () => require('../lib/yolo').status(s.dir, INIT));
  assert.equal(st.next, 'build', 'the scaffold merged: the features after it build');
  assert.deepEqual(st.actions.map((a) => a.slug), ['board', 'moves']);
  assert.equal(JSON.parse(fs.readFileSync(path.join(s.dir, '.sir/runs/yolo-marker.json'), 'utf8')).branch, 'build/board');
});

// Project A: `sir build assume` run after ship rewrote the build's tracked assumptions record, and git refused the
// switch back to main ("would be overwritten by checkout"), so the run stopped. sir state is the run's own: the
// change is carried across the switch.
test('yolo merge carries a changed sir-state file across the switch to the default branch', () => {
  const s = setup();
  assert.equal(yolo(s, ['start', INIT, '--session', SESSION]).code, 0);
  shippedScaffold(s);
  const rec = path.join(s.dir, 'work', 'specs', 'scaffold', 'assumptions.md');
  fs.mkdirSync(path.dirname(rec), { recursive: true });
  fs.writeFileSync(rec, '# Assumptions\n- one\n');
  git(s.dir, 'add', 'work/specs/scaffold/assumptions.md');
  git(s.dir, 'commit', '-q', '-m', 'assumptions');
  git(s.dir, 'push', '-q', 'origin', 'build/scaffold');
  const head = git(s.dir, 'rev-parse', 'HEAD');
  const pf = path.join(s.stub, 'pr-1.json');
  fs.writeFileSync(pf, JSON.stringify({ ...JSON.parse(fs.readFileSync(pf, 'utf8')), headRefOid: head }));
  fs.writeFileSync(rec, '# Assumptions\n- one\n- two, after ship\n');
  const r = withEnv(s.env, () => withBuilds({ scaffold: { next: 'done', shipped: { pr: 1, url: 'u' } } }, () => require('../lib/yolo').merge(s.dir, INIT, { session: SESSION })));
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(git(s.dir, 'rev-parse', '--abbrev-ref', 'HEAD'), 'main');
  assert.equal(git(s.dir, 'merge-base', '--is-ancestor', head, 'main'), '');
  assert.equal(fs.readFileSync(rec, 'utf8'), '# Assumptions\n- one\n- two, after ship\n', 'the newer record is kept');
});

// Inside the OS sandbox a checkout that changes .claude/skills exits 0 and leaves the old file on disk.
test('yolo merge stops the run when the main checkout does not match the default branch after the pull', () => {
  const s = setup();
  assert.equal(yolo(s, ['start', INIT, '--session', SESSION]).code, 0);
  shippedScaffold(s);
  const bin = tmpdir('sir-git-shim-');
  const real = require('child_process').execFileSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).trim();
  fs.writeFileSync(path.join(bin, 'git'), `#!/bin/sh\n"${real}" "$@"; c=$?\nif [ "$1" = pull ]; then echo stale > README.md; fi\nexit $c\n`);
  fs.chmodSync(path.join(bin, 'git'), 0o755);
  const env = { ...s.env, PATH: `${bin}:${s.env.PATH}` };
  const r = withEnv(env, () => withBuilds({ scaffold: { next: 'done', shipped: { pr: 1, url: 'u' } } }, () => require('../lib/yolo').merge(s.dir, INIT, { session: SESSION })));
  assert.equal(r.ok, false, JSON.stringify(r));
  assert.equal(r.stopped, true);
  assert.match(r.reason, /does not match main after the pull: README\.md/);
  const st = JSON.parse(fs.readFileSync(path.join(s.dir, '.sir/runs/yolo', INIT, 'state.json'), 'utf8'));
  assert.ok(st.merged.scaffold, 'the merge that happened stays on record');
});

test('yolo merge never merges a PR that is not safe: it parks the feature and goes on, and stops only for what GitHub refuses', () => {
  const cases = [
    [{ headRefOid: '0'.repeat(40) }, /still running/, 'pending'], // the PR head lags the pushed branch: wait
    [{ baseRefName: 'release' }, /targets release/, 'parked'],
    [{ mergeStateStatus: 'BEHIND' }, /behind/, 'parked'],
    [{ checks: [{ name: 'ci', state: 'FAILURE', bucket: 'fail', link: '' }] }, /ci failed/, 'parked'],
    [{ state: 'CLOSED' }, /closed/, 'parked'],
    [{ refuse: 'At least 1 approving review is required by reviewers with write access.' }, /approving review/, 'stopped'],
  ];
  for (const [over, re, outcome] of cases) {
    const s = setup();
    assert.equal(yolo(s, ['start', INIT, '--session', SESSION]).code, 0);
    shippedScaffold(s, { prOverrides: over });
    const r = withEnv(s.env, () => withBuilds({ scaffold: { next: 'done', shipped: { pr: 1, url: 'u' } } }, () => require('../lib/yolo').merge(s.dir, INIT, { session: SESSION })));
    assert.equal(r.ok, false, JSON.stringify(over));
    assert.match(r.reason, re, JSON.stringify(over));
    assert.equal(fs.existsSync(path.join(s.stub, 'merges.log')), false, `no merge: ${JSON.stringify(over)}`);
    assert.equal(git(s.dir, 'rev-parse', '--abbrev-ref', 'HEAD'), 'build/scaffold', 'the checkout stays put');
    const st = withBuilds({ scaffold: { next: 'done', shipped: { pr: 1, url: 'u' } } }, () => require('../lib/yolo').status(s.dir, INIT));
    if (outcome === 'stopped') { assert.equal(r.stopped, true); assert.equal(st.next, 'stopped'); }
    if (outcome === 'pending') { assert.equal(r.pending, true); assert.equal(st.next, 'merge', 'nothing changed: merge again'); }
    if (outcome === 'parked') {
      assert.equal(r.stopped, undefined);
      assert.equal(r.parked, 'scaffold');
      assert.deepEqual(r.blocked, ['board', 'moves'], 'nothing builds on a parked scaffold');
      assert.equal(st.next, 'done');
      assert.deepEqual(st.parked.map((p) => p.slug), ['scaffold']);
      assert.match(st.parked[0].reason, re);
    }
  }
});

test('yolo merge refuses another session, and a build that is not done', () => {
  const s = setup();
  assert.equal(yolo(s, ['start', INIT, '--session', SESSION]).code, 0);
  shippedScaffold(s);
  const y = require('../lib/yolo');
  const other = withEnv(s.env, () => withBuilds({ scaffold: { next: 'done', shipped: { pr: 1, url: 'u' } } }, () => y.merge(s.dir, INIT, { session: 'intruder' })));
  assert.match(other.reason, /does not own/);
  const early = withEnv(s.env, () => withBuilds({ scaffold: { next: 'ready', detail: 'x' } }, () => y.merge(s.dir, INIT, { session: SESSION })));
  assert.match(early.reason, /nothing to merge: next is build/);
  assert.equal(fs.existsSync(path.join(s.stub, 'merges.log')), false);
});

// ---------------------------------------------------------------- init after the scaffold

// The scaffold merged: init re-runs in each feature's own checkout when its build starts (5.26.0), so the PR of
// every feature after it carries what init detects, and nothing is committed on the default branch.
function mergedScaffold(s) {
  shippedScaffold(s);
  const y = require('../lib/yolo');
  const m = withEnv(s.env, () => withBuilds({ scaffold: { next: 'done', shipped: { pr: 1, url: 'u' } } }, () => y.merge(s.dir, INIT, { session: SESSION })));
  assert.equal(m.ok, true, JSON.stringify(m));
  return y;
}

// Two features built at once: the second's PR is behind once the first merges. sir yolo merge brings it up to date
// first (sir build sync), pushes it so CI runs on what will merge, and merges it on the next call.
test('yolo merge brings a PR behind the default branch up to date first, then merges it once CI has run on it', () => {
  const s = setup();
  assert.equal(yolo(s, ['start', INIT, '--session', SESSION]).code, 0);
  const y = mergedScaffold(s);
  const shipFeature = (slug, n) => {
    const F = withEnv(s.env, () => require('../lib/yolo-stage').checkoutOf(s.dir, slug));
    const b = cli(F, ['build', 'start', slug, '--brief', `work/briefs/${slug}.md`], undefined, s.env);
    assert.equal(b.code, 0, b.stdout + b.stderr);
    fs.writeFileSync(path.join(F, `${slug}.js`), `exports.${slug} = 1;\n`);
    git(F, 'add', `${slug}.js`);
    git(F, 'commit', '-q', '-m', slug);
    git(F, 'push', '-q', '-u', 'origin', `build/${slug}`);
    const sf = path.join(F, '.sir/runs/build', slug, 'state.json');
    fs.writeFileSync(sf, JSON.stringify({ ...JSON.parse(fs.readFileSync(sf, 'utf8')), shipped: { pr: n, url: `u${n}` } }));
    const pr = (head) => fs.writeFileSync(path.join(s.stub, `pr-${n}.json`), JSON.stringify({ number: n, url: `u${n}`, state: 'OPEN', headRefOid: head, headRefName: `build/${slug}`, baseRefName: 'main', mergeable: 'MERGEABLE', mergeStateStatus: 'CLEAN', commits: [] }));
    pr(git(F, 'rev-parse', 'HEAD'));
    return { F, pr };
  };
  const board = shipFeature('board', 2);
  const moves = shipFeature('moves', 3);
  const green = { board: { next: 'done', shipped: { pr: 2 } }, moves: { next: 'done', shipped: { pr: 3 } } };
  const merge = (slug) => withEnv(s.env, () => withBuilds(green, () => y.merge(s.dir, INIT, { session: SESSION, feature: slug })));
  const a = merge('board');
  assert.equal(a.ok, true, JSON.stringify(a));
  assert.equal(fs.existsSync(board.F), false, 'the merged feature\'s checkout is removed');
  assert.equal(git(s.dir, 'rev-parse', '--abbrev-ref', 'HEAD'), 'main');
  const b = merge('moves');
  assert.equal(b.ok, false);
  assert.equal(b.pending, true, JSON.stringify(b));
  assert.equal(b.synced, true);
  const head = git(moves.F, 'rev-parse', 'HEAD');
  assert.equal(git(s.origin, 'rev-parse', 'build/moves'), head, 'the update is pushed: CI runs on it');
  assert.equal(git(moves.F, 'merge-base', '--is-ancestor', 'origin/main', 'HEAD'), '', 'it holds board');
  moves.pr(head);
  const c = merge('moves');
  assert.equal(c.ok, true, JSON.stringify(c));
  assert.ok(fs.existsSync(path.join(s.dir, 'board.js')) && fs.existsSync(path.join(s.dir, 'moves.js')));
  assert.equal(git(s.dir, 'rev-parse', 'main'), git(s.origin, 'rev-parse', 'main'));
});

test('init after the scaffold fails: the build goes on with the checks it had, and the run records why', () => {
  const s = setup();
  assert.equal(yolo(s, ['start', INIT, '--session', SESSION]).code, 0);
  const y = mergedScaffold(s);
  const F = withEnv(s.env, () => require('../lib/yolo-stage').checkoutOf(s.dir, 'board'));
  const initLib = require('../lib/init');
  const real = initLib.apply;
  initLib.apply = () => { throw new Error('simulated'); };
  let b;
  try { b = require('../lib/build').start(F, 'board', { brief: 'work/briefs/board.md' }); } finally { initLib.apply = real; }
  assert.equal(b.ok, true, JSON.stringify(b));
  assert.ok(b.warnings.some((w) => /init after the scaffold failed: init apply: simulated/.test(w)), JSON.stringify(b.warnings));
  const st = withBuilds({}, () => y.status(s.dir, INIT));
  assert.notEqual(st.next, 'stopped');
  assert.match(st.init.failed, /simulated/);
});

test('every feature after the scaffold re-runs init in its own checkout: same files on each branch, nothing on main', () => {
  const s = setup();
  assert.equal(yolo(s, ['start', INIT, '--session', SESSION]).code, 0);
  const y = mergedScaffold(s);
  assert.equal(yaml.parse(fs.readFileSync(path.join(s.dir, '.sir/config.yaml'), 'utf8')).checks.test, null, 'before: unset');
  const st0 = withBuilds({}, () => y.status(s.dir, INIT));
  assert.deepEqual(st0.actions.map((a) => [a.kind, a.slug]), [['build', 'board'], ['build', 'moves']], 'the features of one phase build at once');
  const start = (slug) => {
    const F = withEnv(s.env, () => require('../lib/yolo-stage').checkoutOf(s.dir, slug));
    const r = cli(F, ['build', 'start', slug, '--brief', `work/briefs/${slug}.md`], undefined, s.env);
    assert.equal(r.code, 0, r.stdout + r.stderr);
    return F;
  };
  const F = start('board');
  assert.equal(fs.realpathSync(F), fs.realpathSync(path.join(s.dir, '.claude', 'builds', 'board')));
  // Claude Code asks before entering a task worktree nested in a feature checkout: /sir:do works on it by its path.
  assert.equal(cli(F, ['build', 'status', 'board'], undefined, s.env).json.enter_worktree, false);
  assert.match(fs.readFileSync(path.join(ROOT, 'skills/do/SKILL.md'), 'utf8'), /reports `enter_worktree: false`[^\n]*do not call it: stay where you are and work on the worktree by its path/);
  assert.equal(git(F, 'rev-parse', '--abbrev-ref', 'HEAD'), 'build/board');
  const committed = git(F, 'show', '--name-only', '--format=%s', 'HEAD').split('\n');
  assert.equal(committed[0], 'Re-run init after scaffold: pick up its checks');
  assert.ok(committed.includes('.sir/config.yaml') && committed.includes('.claude/settings.json'), committed.join(','));
  const cfg = yaml.parse(git(F, 'show', 'HEAD:.sir/config.yaml'));
  assert.equal(cfg.checks.test, 'npm test');
  assert.equal(cfg.models.check, 'sonnet');
  const settings = JSON.parse(git(F, 'show', 'HEAD:.claude/settings.json'));
  assert.equal(settings.sandbox, undefined, 'an unattended run does not turn the OS sandbox on (5.18.0)');
  assert.ok(settings.permissions.deny.includes('Bash(git reset --hard*)'));
  const M = start('moves');
  assert.equal(git(M, 'show', 'HEAD:.sir/config.yaml'), git(F, 'show', 'HEAD:.sir/config.yaml'), 'the same files on every branch: their PRs merge cleanly');
  assert.equal(git(s.dir, 'rev-parse', '--abbrev-ref', 'HEAD'), 'main', 'the main checkout stays on main');
  assert.equal(git(s.dir, 'rev-parse', 'main'), git(s.origin, 'rev-parse', 'main'), 'nothing committed on main');
  const st = withBuilds({}, () => y.status(s.dir, INIT));
  assert.equal(st.init.checks.test, 'npm test');
  assert.deepEqual(st.init.branches.sort(), ['build/board', 'build/moves']);
  assert.deepEqual(st.actions.map((a) => [a.slug, a.started]), [['board', true], ['moves', true]], 'their builds are started: /sir:build <slug> resumes each');
});

test('yolo init keeps a models choice a person already made', () => {
  const dir = initRepo({});
  const f = path.join(dir, '.sir/config.yaml');
  fs.writeFileSync(f, fs.readFileSync(f, 'utf8') + 'models:\n  check: haiku\n');
  const r = require('../lib/init').recommendModels(dir);
  assert.equal(r.written, false);
  assert.equal(yaml.parse(fs.readFileSync(f, 'utf8')).models.check, 'haiku');
});

// ---------------------------------------------------------------- the Stop hook

test('the done-gate blocks one stop while this session\'s run is active, and never another session\'s', () => {
  const s = setup();
  const stopHook = (extra = {}) => fire(s.dir, 'Stop', { stop_hook_active: false, ...extra }).json;
  assert.equal(stopHook(), null, 'no run');
  assert.equal(yolo(s, ['start', INIT, '--session', SESSION]).code, 0);
  const b = stopHook();
  assert.equal(b.decision, 'block');
  assert.match(b.reason, /\/sir:yolo game is mid-run \(0\/3 merged; building scaffold\)/);
  assert.doesNotMatch(b.reason, /yolo stop/, 'the done-gate never offers a way to stop the run');
  assert.match(b.reason, /sir yolo park game <slug> --session/);
  assert.equal(stopHook({ stop_hook_active: true }), null, 'at most once');
  assert.equal(stopHook({ session_id: 'other' }), null);
  writeBuild(s.dir, 'scaffold', { stopped: { reason: 'repair cap' } });
  assert.equal(stopHook().decision, 'block', 'a stopped build does not end the run: the next stage recovers it');
  writeBuild(s.dir, 'scaffold', {});
  assert.equal(yolo(s, ['stop', INIT, '--reason', 'enough']).code, 0);
  assert.equal(stopHook(), null, 'a stopped run');
});

test('yolo start resumes a stopped run and its stopped build', () => {
  const s = setup();
  assert.equal(yolo(s, ['start', INIT, '--session', SESSION]).code, 0);
  writeBuild(s.dir, 'scaffold', { stopped: { reason: 'repair cap' } });
  assert.equal(yolo(s, ['stop', INIT, '--reason', 'build stopped']).code, 0);
  const r = yolo(s, ['start', INIT, '--session', SESSION]);
  assert.equal(r.code, 0, r.stdout);
  assert.equal(r.json.resumed, true);
  assert.ok(r.json.steps.some((x) => /cleared the stop: build stopped/.test(x)));
  assert.ok(r.json.steps.some((x) => /resumed build scaffold: repair cap/.test(x)));
  assert.equal(JSON.parse(fs.readFileSync(path.join(s.dir, '.sir/runs/build/scaffold/state.json'), 'utf8')).stopped, null);
});

test('a parked feature skips what depends on it and the rest go on; typing /sir:yolo again unparks it', () => {
  const s = setup();
  const sf = path.join(s.dir, '.sir/runs/yolo', INIT, 'state.json');
  assert.equal(yolo(s, ['start', INIT, '--session', SESSION]).code, 0);
  const st = (fake = {}) => withBuilds(fake, () => require('../lib/yolo').status(s.dir, INIT));
  // board and moves are both in phase 2; neither depends on the other.
  const state = JSON.parse(fs.readFileSync(sf, 'utf8'));
  state.merged = { scaffold: { pr: 1 } };
  state.init = { at: 'x' };
  fs.writeFileSync(sf, JSON.stringify(state));
  const r = yolo(s, ['park', INIT, 'board', '--session', SESSION, '--reason', 'AC2 judged FAIL after the repair cap']);
  assert.equal(r.code, 0, r.stdout);
  assert.deepEqual(r.json.blocked, []);
  let now = st();
  assert.equal(now.next, 'build');
  assert.equal(now.slug, 'moves', 'the independent feature goes on');
  assert.deepEqual(now.queue.map((q) => q.state), ['merged', 'parked', 'ready']);
  // Another session cannot park, and a reason is required.
  assert.notEqual(yolo(s, ['park', INIT, 'moves', '--session', 'other', '--reason', 'x']).code, 0);
  assert.notEqual(yolo(s, ['park', INIT, 'moves', '--session', SESSION]).code, 0);
  // The scaffold parked blocks everything after it.
  const s2 = setup();
  assert.equal(yolo(s2, ['start', INIT, '--session', SESSION]).code, 0);
  const p = yolo(s2, ['park', INIT, '--session', SESSION, '--reason', 'no progress at build']);
  assert.equal(p.json.parked, 'scaffold', 'the current feature when no slug is given');
  assert.deepEqual(p.json.blocked, ['board', 'moves']);
  assert.equal(p.json.done, true, 'nothing is left: the run is done, with its report');
  const done = withBuilds({}, () => require('../lib/yolo').status(s2.dir, INIT));
  assert.equal(done.next, 'done');
  assert.deepEqual(done.blocked, [{ slug: 'board', by: 'scaffold' }, { slug: 'moves', by: 'scaffold' }]);
  const again = yolo(s2, ['start', INIT, '--session', SESSION]);
  assert.equal(again.code, 0, again.stdout);
  assert.ok(again.json.steps.some((x) => /unparked scaffold: no progress at build/.test(x)), JSON.stringify(again.json.steps));
  now = withBuilds({}, () => require('../lib/yolo').status(s2.dir, INIT));
  assert.equal(now.next, 'build');
  assert.equal(now.slug, 'scaffold');
});

test('a phase that depends on a parked one is blocked; a feature in an independent phase is not', () => {
  const yolo = require('../lib/yolo');
  const q = [
    { slug: 'scaffold', deps: [] }, { slug: 'api', deps: ['scaffold'] }, { slug: 'ui', deps: ['api'] }, { slug: 'docs', deps: ['scaffold'] },
  ];
  const state = { queue: q, merged: { scaffold: {} }, parked: { api: { reason: 'r' } } };
  assert.equal(yolo.openItem(state).slug, 'docs', 'ui needs api (parked): blocked; docs goes on');
});

// ---------------------------------------------------------------- the skill

test('/sir:yolo runs only when a person types it, and merges only through sir yolo merge', () => {
  const skill = fs.readFileSync(path.join(ROOT, 'skills/yolo/SKILL.md'), 'utf8');
  const { data } = fm.split(skill);
  assert.equal(data['disable-model-invocation'], true);
  assert.equal(data['argument-hint'], '<initiative>');
  const tools = String(data['allowed-tools']);
  assert.doesNotMatch(tools, /gh pr merge|gh api|Bash\(gh \*|Bash\(git checkout|Bash\(git merge/);
  for (const c of ['sir yolo start', 'sir yolo status', 'sir yolo stage', 'sir yolo merge', 'sir yolo park']) assert.ok(skill.includes(c), c);
  // Several features at once (5.26.0): every build action starts its own background stage, then the conductor waits.
  assert.match(skill, /Start one for every `build` action, all in this turn/);
  assert.match(skill, /sir yolo merge <initiative> --feature <slug> --wait/);
  assert.doesNotMatch(skill, /sir yolo init/, 'init re-runs in each feature checkout; there is no step for it');
  assert.match(skill, /Never merge with gh or the GitHub API yourself/);
  assert.match(skill, /never ask the user anything/i);
  assert.match(fs.readFileSync(path.join(ROOT, 'skills/plan/SKILL.md'), 'utf8'), /Under \/sir:yolo\*\* \(`sir build status` has `yolo` set\): there is no question round/);
});
