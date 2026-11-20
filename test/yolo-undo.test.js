'use strict';
// What a person needs after an unattended run, and what the macOS sandbox still blocks. From a real project's report:
// a hook rewrote .claude/settings.local.json and nothing undid it; undoing a run meant deleting branches by hand,
// editing gated state under .sir/runs/ and fixing the review ledger. And a sandboxed live run found browsers cannot
// start under the macOS sandbox (bootstrap_check_in … Permission denied): only Chromium with --single-process does.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { initRepo, cli, git, hook, tmpdir } = require('./helpers');
const readiness = require('../lib/readiness');
const policy = require('../lib/policy');
const stack = require('../lib/stack');

const put = (f, o) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, typeof o === 'string' ? o : JSON.stringify(o)); };
const read = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const localFile = (dir) => path.join(dir, '.claude', 'settings.local.json');

// ---------------------------------------------------------------- browsers under the macOS sandbox

test('a check that fails because the macOS sandbox blocks a browser says what to change', () => {
  const chromium = 'Error: browserType.launch: Target page, context or browser has been closed\n[pid=1] bootstrap_check_in org.chromium.crashpad.child_port_handshake.1: Permission denied (1100)';
  const h = stack.sandboxHint(chromium, { platform: 'darwin', env: { SANDBOX_RUNTIME: '1' } });
  assert.match(h, /--single-process/);
  assert.match(h, /SANDBOX_RUNTIME/);
  assert.match(h, /npx playwright test --project=firefox/, 'Firefox and WebKit run outside it, by name');
  assert.equal(stack.sandboxHint(chromium, { platform: 'darwin', env: {} }), null, 'outside the sandbox it is a real failure');
  assert.equal(stack.sandboxHint(chromium, { platform: 'linux', env: { SANDBOX_RUNTIME: '1' } }), null);
  assert.equal(stack.sandboxHint('1 failing: expected 2 to equal 3', { platform: 'darwin', env: { SANDBOX_RUNTIME: '1' } }), null);
  const firefox = 'firefox: browser.newPage: Target crashed';
  assert.match(stack.sandboxHint(firefox, { platform: 'darwin', env: { SANDBOX_RUNTIME: '1' } }), /cannot run inside/);
});

test('sir checks attaches the hint to a failing check', () => {
  const dir = initRepo();
  const checks = require('../lib/checks');
  const prev = process.env.SANDBOX_RUNTIME;
  process.env.SANDBOX_RUNTIME = '1';
  try {
    const res = checks.run({ name: 'test', command: "echo 'bootstrap_check_in org.chromium.x: Permission denied (1100)' >&2; exit 1", cwd: dir, logsDir: tmpdir(), platform: 'darwin' });
    assert.equal(res.result, 'fail');
    assert.match(res.sandbox_hint || '', /--single-process/);
  } finally { if (prev === undefined) delete process.env.SANDBOX_RUNTIME; else process.env.SANDBOX_RUNTIME = prev; }
});

test('Firefox and WebKit test runs, and only those, leave the sandbox', () => {
  const x = readiness.SANDBOX_EXCLUDED;
  for (const p of ['npx playwright test --project=firefox', 'npx playwright test --project=firefox *', 'npx playwright test --project=webkit', 'npx playwright test --project=webkit *']) assert.ok(x.includes(p), p);
  assert.ok(!x.some((p) => /--project=chromium|^npx playwright test( \*)?$/.test(p)), 'Chromium runs inside');
});

// ---------------------------------------------------------------- undoing sir's run settings

test('sir policy sandbox --undo removes exactly what sir added to settings.local.json', () => {
  const dir = initRepo();
  put(localFile(dir), { statusLine: { type: 'command' }, sandbox: { excludedCommands: ['docker *'], network: { allowedDomains: ['internal.example.com'] } } });
  assert.equal(readiness.sandboxLocal(dir, { write: true, platform: 'linux' }).written, true);
  assert.ok(read(localFile(dir)).sandbox.network.allowedDomains.includes('*'));
  const r = cli(dir, ['policy', 'sandbox', '--undo']);
  assert.equal(r.code, 0, r.stdout);
  assert.deepEqual(read(localFile(dir)), { statusLine: { type: 'command' }, sandbox: { excludedCommands: ['docker *'], network: { allowedDomains: ['internal.example.com'] } } });
  assert.equal(cli(dir, ['policy', 'sandbox', '--undo']).json.changed, false, 'twice is a no-op');
  const fresh = initRepo();
  readiness.sandboxLocal(fresh, { write: true, platform: 'linux' });
  cli(fresh, ['policy', 'sandbox', '--undo']);
  assert.ok(!fs.existsSync(localFile(fresh)), 'a file sir created is removed');
});

test('the session-start hook says how to undo the settings it writes', () => {
  const dir = initRepo();
  put(path.join(dir, '.claude', 'settings.json'), { sandbox: { enabled: true } });
  const r = hook('sir-hook.js', { hook_event_name: 'SessionStart', session_id: 's1', cwd: dir, source: 'startup' });
  assert.match(r.json.hookSpecificOutput.additionalContext, /policy sandbox --undo/);
});

// ---------------------------------------------------------------- abandoning a run

const SESSION = 'yolo-ab1';
const INIT = 'shop';
const ROADMAP = '# Roadmap\n\n| Phase | Goal | Features | Exit criteria | Depends on |\n|---|---|---|---|---|\n| 1 | Skeleton | scaffold | runs | |\n| 2 | Catalog | catalog | browsable | 1 |\n';
const GH = path.join(__dirname, 'fixtures', 'gh-merge-stub');
const typed = (args) => ({ type: 'user', isSidechain: false, origin: { kind: 'human' }, message: { role: 'user', content: `<command-message>sir:yolo</command-message>\n<command-name>/sir:yolo</command-name>\n<command-args>${args}</command-args>` } });

function started() {
  const dir = initRepo({ 'README.md': '# shop\n' });
  put(path.join(dir, 'work/initiatives', INIT, 'roadmap.md'), ROADMAP);
  for (const b of ['scaffold', 'catalog']) put(path.join(dir, 'work/briefs', `${b}.md`), `# Brief: ${b}\n`);
  git(dir, 'add', '-A'); git(dir, 'commit', '-q', '-m', 'initiative');
  const origin = path.join(tmpdir(), 'origin.git');
  git(path.dirname(origin), 'init', '-q', '--bare', '-b', 'main', origin);
  git(dir, 'remote', 'add', 'origin', origin);
  git(dir, 'push', '-q', '-u', 'origin', 'main');
  const tx = path.join(tmpdir('sir-yolo-tx-'), 'session.jsonl');
  fs.writeFileSync(tx, JSON.stringify(typed(INIT)) + '\n');
  hook('sir-hook.js', { hook_event_name: 'SessionStart', session_id: SESSION, cwd: dir, source: 'startup', transcript_path: tx });
  const env = { PATH: `${GH}:${process.env.PATH}`, GH_STUB_DIR: tmpdir('sir-gh-stub-'), GH_STUB_ORIGIN: origin };
  const start = git(dir, 'rev-parse', 'HEAD');
  assert.equal(cli(dir, ['yolo', 'start', INIT, '--session', SESSION], undefined, env).code, 0);
  assert.equal(cli(dir, ['build', 'start', 'scaffold', '--brief', 'work/briefs/scaffold.md', '--session', SESSION], undefined, env).code, 0);
  // What a build leaves: an imported task with a worktree, a commit on the branch, a review run and its ledger rows.
  put(path.join(dir, 'work/specs/scaffold/tasks.json'), { tasks: [{ id: 'T1', imported_as: 'DEMO-001' }] });
  fs.writeFileSync(path.join(dir, 'app.js'), 'module.exports = 1;\n');
  git(dir, 'add', '-A'); git(dir, 'commit', '-q', '-m', 'scaffold work');
  const wt = path.join(dir, '.claude/worktrees/demo-001');
  git(dir, 'worktree', 'add', '-q', '-b', 'worktree-demo-001', wt);
  put(path.join(dir, '.sir/runs/tasks/DEMO-001/state.json'), { task_id: 'DEMO-001', worktree: wt, branch: 'worktree-demo-001' });
  put(path.join(dir, '.sir/runs/review/code/r-build/run.json'), { run_id: 'r-build', branch: 'build/scaffold' });
  put(path.join(dir, '.sir/runs/review/code/r-other/run.json'), { run_id: 'r-other', branch: 'feature/x' });
  fs.writeFileSync(path.join(dir, '.sir/runs/review/code/known-findings.jsonl'), [{ root_issue: 'a', file: 'app.js', first_seen_run: 'r-build' }, { root_issue: 'b', file: 'x.js', first_seen_run: 'r-other' }].map((o) => JSON.stringify(o)).join('\n') + '\n');
  return { dir, env, start };
}

test('sir yolo abandon removes the run: its branches, task worktrees, run state and review leftovers', () => {
  const s = started();
  const r = cli(s.dir, ['yolo', 'abandon', INIT], undefined, s.env);
  assert.equal(r.code, 0, r.stdout);
  assert.equal(git(s.dir, 'rev-parse', '--abbrev-ref', 'HEAD'), 'main');
  assert.equal(git(s.dir, 'branch', '--list', 'build/scaffold', 'worktree-demo-001'), '');
  assert.ok(!fs.existsSync(path.join(s.dir, '.claude/worktrees/demo-001')));
  for (const p of ['.sir/runs/yolo/shop', '.sir/runs/yolo-marker.json', '.sir/runs/build/scaffold', '.sir/runs/tasks/DEMO-001', '.sir/runs/review/code/r-build']) assert.ok(!fs.existsSync(path.join(s.dir, p)), p);
  assert.ok(fs.existsSync(path.join(s.dir, '.sir/runs/review/code/r-other')), 'another branch\'s review is kept');
  const ledger = fs.readFileSync(path.join(s.dir, '.sir/runs/review/code/known-findings.jsonl'), 'utf8');
  assert.doesNotMatch(ledger, /r-build/);
  assert.match(ledger, /r-other/);
  assert.equal(git(s.dir, 'rev-parse', 'HEAD'), s.start, 'nothing merged: main is where the run started');
});

test('sir yolo abandon --reset puts the default branch back where the run started, only when nothing merged', () => {
  const s = started();
  git(s.dir, 'checkout', '-q', 'main');
  fs.writeFileSync(path.join(s.dir, 'later.txt'), 'x\n');
  git(s.dir, 'add', '-A'); git(s.dir, 'commit', '-q', '-m', 'a commit on main after the run started');
  const f = path.join(s.dir, '.sir/runs/yolo', INIT, 'state.json');
  const st = read(f);
  st.merged = { scaffold: { pr: 7 } };
  fs.writeFileSync(f, JSON.stringify(st));
  assert.match(cli(s.dir, ['yolo', 'abandon', INIT, '--reset'], undefined, s.env).json.reason, /PR #7\) merged.*Revert those PRs/);
  delete st.merged.scaffold;
  fs.writeFileSync(f, JSON.stringify(st));
  const r = cli(s.dir, ['yolo', 'abandon', INIT, '--reset'], undefined, s.env);
  assert.equal(r.code, 0, r.stdout);
  assert.equal(git(s.dir, 'rev-parse', 'HEAD'), s.start);
});

test('only the owner abandons a run: the gate refuses it from Claude', () => {
  const dir = initRepo();
  const sir = path.join(__dirname, '..', 'bin', 'sir.js');
  const d = policy.evaluate({ toolName: 'Bash', toolInput: { command: `node "${sir}" yolo abandon shop --reset` }, cwd: dir, sessionId: 's1' });
  assert.equal(d.decision, 'deny');
  assert.equal(d.rule, 'owner-only');
});
