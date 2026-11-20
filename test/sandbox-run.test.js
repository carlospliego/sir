'use strict';
// A run stays inside Claude Code's OS sandbox. In a real /sir:yolo run the main session could not write sir's state from
// a task worktree, so it re-ran sir with the sandbox off, then everything else: 64% of its commands, the project's tests
// among them. sir now writes the settings a run needs, and the gate refuses to leave the sandbox during a run.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { initRepo, cli, git, tmpdir } = require('./helpers');
const readiness = require('../lib/readiness');
const policy = require('../lib/policy');
const { sandboxNeeds } = require('../lib/stack');

const localFile = (dir) => path.join(dir, '.claude', 'settings.local.json');
const local = (dir) => JSON.parse(fs.readFileSync(localFile(dir), 'utf8'));
const put = (f, o) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, typeof o === 'string' ? o : JSON.stringify(o)); };
// A registry beyond the git host: a run whose sandbox reaches only GitHub is refused (test/sandbox-network.test.js).
const sandboxOn = (dir) => put(path.join(dir, '.claude', 'settings.json'), { sandbox: { enabled: true, network: { allowedDomains: ['github.com', 'registry.npmjs.org'] } } });
const bash = (dir, command, extra = {}, who = {}) => policy.evaluate({ toolName: 'Bash', toolInput: { command, ...extra }, cwd: dir, sessionId: 's1', ...who });
const OFF = { dangerouslyDisableSandbox: true };

function onBuild(dir, state = {}) {
  git(dir, 'checkout', '-q', '-b', 'build/feat');
  put(path.join(dir, '.sir/runs/build/feat/state.json'), { slug: 'feat', branch: 'build/feat', started: '2026-01-01T00:00:00.000Z', integrated: [], stopped: null, ...state });
}

test('sandboxLocal makes sir state writable by absolute path and nothing else in the main checkout', () => {
  const dir = initRepo();
  const r = readiness.sandboxLocal(dir, { write: true, platform: 'linux' });
  assert.equal(r.written, true, JSON.stringify(r));
  const real = fs.realpathSync(dir);
  const inRepo = local(dir).sandbox.filesystem.allowWrite.filter((p) => p.startsWith(real));
  assert.deepEqual(inRepo, [path.join(real, '.sir', 'runs'), path.join(real, 'work')]);
  assert.equal(readiness.sandboxLocal(dir, { write: true, platform: 'linux' }).written, false, 'a second run changes nothing');
  assert.equal(git(dir, 'status', '--short', '--', '.claude/settings.local.json'), '', 'the machine-specific file never shows as a change');
});

test('sandboxLocal keeps what the owner set, and works from a task worktree', () => {
  const dir = initRepo();
  git(dir, 'add', '-A'); git(dir, 'commit', '-q', '--allow-empty', '-m', 'x');
  put(localFile(dir), { statusLine: { type: 'command' }, sandbox: { allowUnsandboxedCommands: false, excludedCommands: ['docker *'], filesystem: { allowWrite: ['/data'] } } });
  git(dir, 'worktree', 'add', '-q', '-b', 'wt', path.join(dir, '.claude/worktrees/wt'));
  assert.equal(readiness.sandboxLocal(path.join(dir, '.claude/worktrees/wt'), { write: true, platform: 'linux' }).written, true);
  const s = local(dir);
  assert.deepEqual(s.statusLine, { type: 'command' });
  assert.equal(s.sandbox.allowUnsandboxedCommands, false);
  assert.ok(s.sandbox.excludedCommands.includes('docker *') && s.sandbox.excludedCommands.includes('gh *'));
  assert.ok(s.sandbox.filesystem.allowWrite.includes('/data'));
});

test('sandboxLocal refuses to rewrite a settings file it cannot read', () => {
  const dir = initRepo();
  put(localFile(dir), '{ not json');
  assert.match(readiness.sandboxLocal(dir, { write: true }).error, /not valid JSON/);
  assert.equal(fs.readFileSync(localFile(dir), 'utf8'), '{ not json');
});

test('commands that run the project\'s code are never exempt from the sandbox', () => {
  const x = readiness.SANDBOX_EXCLUDED;
  for (const need of ['gh *', 'git push *', 'git worktree add *', 'node */bin/sir.js yolo *', 'node "*/bin/sir.js" yolo *', 'node */bin/sir.js ship pr *', 'node */bin/sir.js build integrate *']) assert.ok(x.includes(need), need);
  for (const p of x) assert.doesNotMatch(p, /sir\.js"? (checks|verify|fix|task|enumerate|ship verify)\b/, p);
  assert.ok(!x.some((p) => /^(node \*|npm|uv|pytest|sh|bash|python)( |$)/.test(p) && !/sir\.js/.test(p)), 'no general runner');
});

test('uv gets what it needs only in a uv project, and the macOS service only on macOS', () => {
  const plain = initRepo();
  assert.ok(!sandboxNeeds(plain, { platform: 'darwin' }).allowWrite.includes('~/.cache/uv'));
  assert.deepEqual(sandboxNeeds(plain, { platform: 'darwin' }).allowMachLookup, []);
  const uv = initRepo({ 'uv.lock': 'version = 1\n' });
  assert.ok(sandboxNeeds(uv, { platform: 'darwin' }).allowWrite.includes('~/.cache/uv'));
  assert.deepEqual(sandboxNeeds(uv, { platform: 'darwin' }).allowMachLookup, ['com.apple.SystemConfiguration.configd']);
  assert.deepEqual(sandboxNeeds(uv, { platform: 'linux' }).allowMachLookup, []);
  assert.ok(sandboxNeeds(plain, { platform: 'darwin', checks: { test: 'uv run pytest' } }).allowWrite.includes('~/.cache/uv'));
  readiness.sandboxLocal(uv, { write: true, platform: 'darwin' });
  assert.deepEqual(local(uv).sandbox.network.allowMachLookup, ['com.apple.SystemConfiguration.configd']);
});

test('a run with the sandbox on gets its settings first; with the sandbox off nothing is written', () => {
  const off = initRepo();
  assert.deepEqual(readiness.ensureRunSandbox(off, { home: tmpdir() }), { ok: true, enabled: false });
  assert.ok(!fs.existsSync(localFile(off)));
  const on = initRepo();
  sandboxOn(on);
  assert.equal(readiness.ensureRunSandbox(on, { home: tmpdir() }).written, true);
  assert.ok(local(on).sandbox.excludedCommands.includes('gh *'));
});

test('sir build start refuses, with the command to run, when the sandbox protects the settings file', { skip: process.getuid && process.getuid() === 0 }, () => {
  const dir = initRepo({ 'b.md': '# brief\n' });
  sandboxOn(dir);
  git(dir, 'add', '-A'); git(dir, 'commit', '-q', '-m', 'sandbox on');
  fs.chmodSync(path.join(dir, '.claude'), 0o555);
  try {
    const r = cli(dir, ['build', 'start', 'feat', '--brief', 'b.md']);
    assert.notEqual(r.code, 0);
    assert.match(r.json.reason, /policy sandbox --write/);
    assert.equal(git(dir, 'rev-parse', '--abbrev-ref', 'HEAD'), 'main', 'the build did not start');
  } finally { fs.chmodSync(path.join(dir, '.claude'), 0o755); }
});

test('the gate refuses to leave the sandbox during a build, in warn mode and for subagents too', () => {
  const dir = initRepo();
  sandboxOn(dir);
  onBuild(dir);
  for (const who of [{}, { agentType: 'sir:implementer', agentId: 'a1' }]) {
    const d = bash(dir, 'npm test', OFF, who);
    assert.equal(d.decision, 'deny', JSON.stringify(d));
    assert.equal(d.rule, 'sandbox-bypass');
    assert.match(d.reason, /\/sir:build feat keeps the OS sandbox on/);
  }
  assert.notEqual(bash(dir, 'npm test').rule, 'sandbox-bypass', 'the same command inside the sandbox is fine');
  assert.notEqual(bash(dir, 'npm test', { dangerouslyDisableSandbox: false }).rule, 'sandbox-bypass');
});

test('the gate refuses to leave the sandbox during this session\'s /sir:yolo, on any branch', () => {
  const dir = initRepo();
  sandboxOn(dir);
  const marker = { skill: 'yolo', initiative: 'game', session_id: 's1', branch: null, expires: new Date(Date.now() + 60000).toISOString() };
  put(path.join(dir, '.sir/runs/yolo-marker.json'), marker);
  assert.equal(bash(dir, 'git status', OFF).rule, 'sandbox-bypass');
  assert.match(bash(dir, 'git status', OFF).reason, /\/sir:yolo game/);
  assert.notEqual(policy.evaluate({ toolName: 'Bash', toolInput: { command: 'git status', ...OFF }, cwd: dir, sessionId: 'other' }).rule, 'sandbox-bypass', 'another session');
  put(path.join(dir, '.sir/runs/yolo-marker.json'), { ...marker, expires: new Date(Date.now() - 1000).toISOString() });
  assert.notEqual(bash(dir, 'git status', OFF).rule, 'sandbox-bypass', 'an expired run');
});

test('outside a run, on a stopped build, or with the sandbox off, the flag is not sir\'s to judge', () => {
  const noRun = initRepo();
  sandboxOn(noRun);
  assert.notEqual(bash(noRun, 'git status', OFF).rule, 'sandbox-bypass');
  const stopped = initRepo();
  sandboxOn(stopped);
  onBuild(stopped, { stopped: { reason: 'x' } });
  assert.notEqual(bash(stopped, 'git status', OFF).rule, 'sandbox-bypass');
  const off = initRepo();
  put(path.join(off, '.claude/settings.local.json'), { sandbox: { enabled: false } });
  onBuild(off);
  assert.notEqual(bash(off, 'git status', OFF).rule, 'sandbox-bypass');
});

test('a task\'s base commit is still checked when the sandbox refuses a worktree', () => {
  const dir = initRepo({ 'check.sh': 'exit "$(cat status)"\n', status: '1\n', '.claude/skills/a/SKILL.md': 'x\n' });
  const cfg = path.join(dir, '.sir/config.yaml');
  fs.writeFileSync(cfg, fs.readFileSync(cfg, 'utf8').replace(/test: .*/, 'test: "sh check.sh"'));
  git(dir, 'add', '-A'); git(dir, 'commit', '-q', '-m', 'base');
  const base = git(dir, 'rev-parse', 'HEAD');
  git(dir, 'commit', '-q', '--allow-empty', '-m', 'task');
  assert.equal(cli(dir, ['task', 'state', 'DEMO-001', '--json', JSON.stringify({ step: 'implementing', base_commit: base })]).code, 0);
  const bin = tmpdir('sir-git-shim-');
  const real = require('child_process').execFileSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).trim();
  put(path.join(bin, 'git'), `#!/bin/sh\nif [ "$1" = worktree ] && [ "$2" = add ]; then echo "fatal: could not create directory of '.git/worktrees/x': Operation not permitted" >&2; exit 128; fi\nexec "${real}" "$@"\n`);
  fs.chmodSync(path.join(bin, 'git'), 0o755);
  const r = cli(dir, ['checks', 'run', 'test', '--task', 'DEMO-001'], undefined, { PATH: `${bin}:${process.env.PATH}` });
  const t = (r.json.results || r.json.checks || []).find((c) => c.name === 'test');
  assert.equal(t.base.result, 'fail', r.stdout);
  assert.doesNotMatch(String(t.note), /could not create a worktree/);
  assert.equal(fs.existsSync(path.join(dir, '.sir/runs/baseline-wt')) && fs.readdirSync(path.join(dir, '.sir/runs/baseline-wt')).length, 0, 'the copy is removed');
});

test('sir build status reports the sandbox and the bypasses the gate refused since the build started', () => {
  const dir = initRepo({ 'b.md': '# brief\n' });
  sandboxOn(dir);
  git(dir, 'add', '-A'); git(dir, 'commit', '-q', '-m', 'on');
  assert.equal(cli(dir, ['build', 'start', 'feat', '--brief', 'b.md']).code, 0);
  const log = path.join(dir, '.sir/runs/policy-decisions.jsonl');
  fs.appendFileSync(log, `${JSON.stringify({ ts: '2020-01-01T00:00:00.000Z', rule: 'sandbox-bypass', decision: 'deny' })}\n${JSON.stringify({ ts: new Date(Date.now() + 1000).toISOString(), rule: 'sandbox-bypass', decision: 'deny' })}\n`);
  assert.deepEqual(cli(dir, ['build', 'status', 'feat']).json.sandbox, { enabled: true, bypass_denied: 1 });
});

test('insideSandbox: only a sandbox refusal counts, and the probe leaves nothing behind', () => {
  const dir = initRepo();
  assert.equal(readiness.insideSandbox(dir), false);
  assert.ok(!fs.existsSync(path.join(dir, '.sir/runs/sandbox-probe')));
  const fail = (code) => () => { throw Object.assign(new Error(code), { code }); };
  assert.equal(readiness.insideSandbox(dir, { write: fail('EPERM') }), true);
  assert.equal(readiness.insideSandbox(dir, { write: fail('EROFS') }), true);
  assert.equal(readiness.insideSandbox(dir, { write: fail('ENOSPC') }), false);
});

test('a command that cannot work sandboxed refuses before it does anything, and only with the sandbox on and inside it', (t) => {
  const dir = initRepo();
  assert.equal(readiness.needsOwnCall(dir, 'sir yolo merge'), null, 'sandbox off');
  sandboxOn(dir);
  assert.equal(readiness.needsOwnCall(dir, 'sir yolo merge'), null, 'exempt, so outside it');
  t.mock.method(readiness, 'insideSandbox', () => true);
  const r = readiness.needsOwnCall(dir, 'sir yolo merge');
  assert.equal(r.sandboxed, true);
  assert.match(r.reason, /alone in its own Bash call/);
  const merged = require('../lib/yolo').merge(dir, 'game', { session: 's1' });
  assert.equal(merged.sandboxed, true, 'refused first, whatever the run state');
  assert.equal(fs.existsSync(path.join(dir, '.sir/runs/yolo/game/state.json')), false, 'no stop was recorded');
});

test('model routing fills in the model, but never rewrites a call in auto mode', () => {
  const { decide } = require('../hooks/bin/model-route');
  const dir = initRepo();
  const cfg = path.join(dir, '.sir/config.yaml');
  fs.appendFileSync(cfg, '\nmodels:\n  check: sonnet\n');
  const input = { tool_name: 'Agent', cwd: dir, tool_input: { subagent_type: 'sir:ac-verifier', prompt: 'p' } };
  assert.equal(decide(input).hookSpecificOutput.updatedInput.model, 'sonnet');
  const auto = decide({ ...input, permission_mode: 'auto' }).hookSpecificOutput;
  assert.equal(auto.updatedInput, undefined);
  assert.match(auto.additionalContext, /model: "sonnet"/);
});

test('during /sir:yolo, the session can merge only through sir yolo merge, in any policy mode and from any agent', () => {
  const dir = initRepo();
  put(path.join(dir, '.sir/runs/yolo-marker.json'), { skill: 'yolo', initiative: 'game', session_id: 's1', branch: 'build/x', expires: new Date(Date.now() + 60000).toISOString() });
  for (const c of ['gh pr merge 2 --squash', 'gh -R o/r pr merge 2', 'gh api -X PUT repos/o/r/pulls/2/merge']) {
    for (const who of [{}, { agentType: 'sir:fix-author', agentId: 'a1' }]) {
      const d = bash(dir, c, {}, who);
      assert.equal(d.decision, 'deny', `${c} ${JSON.stringify(who)}`);
      assert.equal(d.rule, 'yolo-direct-merge');
    }
  }
  assert.notEqual(bash(dir, 'node "/p/bin/sir.js" yolo merge game --session s1').rule, 'yolo-direct-merge');
  assert.notEqual(bash(dir, 'gh pr view 2').rule, 'yolo-direct-merge');
  assert.notEqual(policy.evaluate({ toolName: 'Bash', toolInput: { command: 'gh pr merge 2' }, cwd: dir, sessionId: 'other' }).rule, 'yolo-direct-merge', 'outside the run it is the usual outward ask');
});

test('the weekly schedule runs the catch suite from the main checkout with the owner\'s PATH', () => {
  const { plist, LABEL } = require('../scripts/schedule-weekly');
  const p = plist({ weekday: 7, hour: 3, root: '/r', node: '/n/node', pathEnv: '/a:/b' });
  assert.match(p, new RegExp(`<string>${LABEL.replace(/\./g, '\\.')}</string>`));
  assert.match(p, /<string>\/n\/node<\/string><string>\/r\/scripts\/schedule-weekly\.js<\/string><string>run<\/string>/);
  assert.match(p, /<key>Weekday<\/key><integer>0<\/integer><key>Hour<\/key><integer>3<\/integer>/);
  assert.match(p, /<key>PATH<\/key><string>\/a:\/b<\/string>/);
});

// A replay of a real project's task found this: the project commits `sandbox.enabled` in .claude/settings.json, and a
// fresh clone has no settings.local.json. The first `sir build start` ran inside the sandbox, could not write the
// settings it needs (the sandbox protects settings files) and the hands-off build stopped at its first command. A
// SessionStart hook runs outside the sandbox, so it writes them before any command runs.
test('a session in a sir repo whose sandbox is on gets sir\'s sandbox settings before its first command', () => {
  const spine = require('../hooks/bin/state-spine');
  const on = initRepo(); sandboxOn(on);
  const out = spine.decide({ cwd: on, source: 'startup' });
  assert.ok(fs.existsSync(localFile(on)), 'settings.local.json written at session start');
  assert.ok(local(on).sandbox.excludedCommands.includes('node "*/bin/sir.js" build start *'));
  assert.match(out.hookSpecificOutput.additionalContext, /sandbox settings/);
  assert.equal(git(on, 'status', '--short', '--', '.claude/settings.local.json'), '', 'never shows as a change');
  const again = spine.decide({ cwd: on, source: 'resume' });
  assert.doesNotMatch((again && again.hookSpecificOutput.additionalContext) || '', /sandbox settings/, 'written once');

  const off = initRepo();
  const home = process.env.HOME; process.env.HOME = tmpdir(); // the owner's own settings may turn the sandbox on
  try { spine.decide({ cwd: off, source: 'startup' }); } finally { process.env.HOME = home; }
  assert.ok(!fs.existsSync(localFile(off)), 'sandbox off: nothing written');

  const plain = tmpdir(); git(plain, 'init', '-q'); sandboxOn(plain);
  spine.decide({ cwd: plain, source: 'startup' });
  assert.ok(!fs.existsSync(localFile(plain)), 'not a sir repo: nothing written');
});

// The same replay: the first task's `git worktree add` ran alone, matched excludedCommands and worked; the second task's
// ran inside `S=...; node ... task begin ...; git worktree add ...`. A compound command stays sandboxed, where
// git worktree can never write .git/worktrees, and the build stopped. The gate refuses that shape before it runs.
test('with the sandbox on, git worktree runs only as its own plain call', () => {
  const dir = initRepo(); sandboxOn(dir);
  const deny = (c) => { const r = bash(dir, c); assert.equal(r.decision, 'deny', `${c}: ${JSON.stringify(r)}`); assert.equal(r.rule, 'sandbox-own-call', c); assert.match(r.reason, /own Bash call/); };
  const passes = (c) => assert.notEqual(bash(dir, c).rule, 'sandbox-own-call', c);
  deny('S=x; node /p/bin/sir.js task begin T-1 && git worktree add .claude/worktrees/t1 -b worktree-t1 abc123');
  deny('cd /tmp && git worktree add .claude/worktrees/t1 -b w HEAD');
  deny('git worktree add .claude/worktrees/t1 -b w HEAD | tail -1');
  deny('git -C /repo worktree add .claude/worktrees/t1 -b w HEAD');
  deny('git worktree remove --force .claude/worktrees/t1; echo ok');
  passes('git worktree add .claude/worktrees/t1 -b worktree-t1 abc123');
  passes('git worktree remove --force .claude/worktrees/t1');
  passes('git worktree list | head -3');
  passes('gh pr view 3 --json state | head -1');
  const off = initRepo();
  const home = process.env.HOME; process.env.HOME = tmpdir();
  try { assert.notEqual(bash(off, 'cd /tmp && git worktree add x -b w HEAD').rule, 'sandbox-own-call', 'sandbox off: not sir\'s to judge'); } finally { process.env.HOME = home; }
});

test('a sir command run with no arguments is exempt too, not only one with arguments', () => {
  // A real /sir:yolo run: `sir ship cleanup` (no arguments) stayed sandboxed under `... ship cleanup *`, could not
  // delete a task worktree holding .claude/settings.json, and the session reached for dangerouslyDisableSandbox.
  const x = readiness.SANDBOX_EXCLUDED;
  for (const c of ['ship cleanup', 'build integrate', 'ship pr']) {
    for (const p of [`node */bin/sir.js ${c}`, `node "*/bin/sir.js" ${c}`]) {
      assert.ok(x.includes(p), `bare: ${p}`);
      assert.ok(x.includes(`${p} *`), `with arguments: ${p} *`);
    }
  }
  assert.ok(x.includes('git worktree prune'), 'git worktree prune alone');
});

test('sir ship cleanup refuses inside the sandbox before it removes anything', (t) => {
  const dir = initRepo();
  sandboxOn(dir);
  t.mock.method(readiness, 'insideSandbox', () => true);
  const r = require('../lib/ship').cleanup(dir);
  assert.equal(r.sandboxed, true);
  assert.match(r.reason, /sir ship cleanup .*alone in its own Bash call/);
  assert.equal(r.removed, undefined, 'nothing attempted');
});
