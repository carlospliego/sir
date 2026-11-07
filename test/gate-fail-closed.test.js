'use strict';
// US-1: the PreToolUse gate fails closed. A throwing policy gate denies every non-read tool, an
// unreadable hook input denies every call, SIR_POLICY=off turns both off, and every other event
// keeps failing safe. Throwing handlers are injected through require.cache (in-process) or a
// test-only preload (spawned), never through a switch in hooks/ or lib/.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const Module = require('module');
const { spawn, spawnSync } = require('child_process');
const { ROOT, initRepo } = require('./helpers');

const HOOK = path.join(ROOT, 'hooks', 'bin', 'sir-hook.js');
const GATE = path.join(ROOT, 'hooks', 'bin', 'policy-gate.js');
const PRELOAD = path.join(__dirname, 'fixtures', 'throwing-handlers.js');
const WRITE_TOOLS = ['Bash', 'Edit', 'Write'];
const READ_ONLY = ['Read', 'Grep', 'Glob'];
const BAD_INPUTS = ['', 'not json', '{}', '[]'];
const OTHER_EVENTS = ['session-start', 'post-tool', 'post-tool-failure', 'stop', 'subagent-stop', 'pre-compact'];

const toolInput = (tool) => (tool === 'Bash' ? { command: 'ls' } : { file_path: 'a.txt', pattern: 'x', content: 'x', old_string: 'a', new_string: 'b' });

function withThrowingGate(fn) {
  const saved = require.cache[GATE];
  const m = new Module(GATE, module);
  m.filename = GATE;
  m.loaded = true;
  m.exports = { decide() { throw new Error('boom'); } };
  require.cache[GATE] = m;
  try { return fn(require(HOOK).dispatch); } finally {
    if (saved) require.cache[GATE] = saved; else delete require.cache[GATE];
  }
}

function withEnv(vars, fn) {
  const saved = {};
  for (const k of Object.keys(vars)) { saved[k] = process.env[k]; if (vars[k] == null) delete process.env[k]; else process.env[k] = vars[k]; }
  try { return fn(); } finally {
    for (const k of Object.keys(saved)) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; }
  }
}

function spawnHook(event, stdin, { env = {}, preload = false, cwd } = {}) {
  const args = preload ? ['-r', PRELOAD, HOOK, event] : [HOOK, event];
  return spawnSync(process.execPath, args, { input: stdin, encoding: 'utf8', cwd, env: { ...process.env, SIR_POLICY: '', ...env } });
}

// Spawn the hook and hold stdin open (optionally after writing some bytes); resolve when it exits.
function spawnHeldOpen(stdin, env) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [HOOK, 'pre-tool'], { env: { ...process.env, SIR_POLICY: '', ...env } });
    let stdout = '';
    let killed = false;
    const killer = setTimeout(() => { killed = true; child.kill('SIGKILL'); }, 8000);
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (d) => { stdout += d; });
    child.on('close', (code) => { clearTimeout(killer); child.stdin.destroy(); resolve({ code, stdout, killed }); });
    if (stdin) child.stdin.write(stdin);
  });
}

const decisionOf = (out) => (out && out.hookSpecificOutput ? out.hookSpecificOutput.permissionDecision : undefined);

function assertInputDeny(stdout, what) {
  assert.ok(stdout, `${what}: expected a deny on stdout, got nothing`);
  const out = JSON.parse(stdout);
  assert.equal(out.hookSpecificOutput.hookEventName, 'PreToolUse', what);
  assert.equal(out.hookSpecificOutput.permissionDecision, 'deny', what);
  assert.match(out.hookSpecificOutput.permissionDecisionReason, /hook input could not be read/, what);
  assert.match(out.hookSpecificOutput.permissionDecisionReason, /SIR_POLICY=off/, what);
}

test('gate: a throwing policy gate denies Bash, Edit and Write with the error message', () => {
  const dir = initRepo();
  withEnv({ SIR_POLICY: null }, () => withThrowingGate((dispatch) => {
    for (const tool of WRITE_TOOLS) {
      const out = dispatch('pre-tool', { cwd: dir, session_id: 'g1', tool_name: tool, tool_input: toolInput(tool) });
      assert.equal(decisionOf(out), 'deny', `${tool} must be denied when the gate throws`);
      assert.equal(out.hookSpecificOutput.hookEventName, 'PreToolUse');
      assert.match(out.hookSpecificOutput.permissionDecisionReason, /boom/, tool);
      assert.match(out.hookSpecificOutput.permissionDecisionReason, /Blocked by sir \(gate error\)/, tool);
      assert.match(out.hookSpecificOutput.permissionDecisionReason, /SIR_POLICY=off/, tool);
    }
  }));
  const log = fs.readFileSync(path.join(dir, '.sir', 'runs', 'policy-decisions.jsonl'), 'utf8').trim().split('\n').map(JSON.parse);
  const errs = log.filter((e) => e.class === 'gate-error');
  assert.deepEqual(errs.map((e) => e.tool), WRITE_TOOLS, 'each gate error is logged with class gate-error');
});

test('gate: a throwing policy gate does not deny Read, Grep or Glob', () => {
  withEnv({ SIR_POLICY: null }, () => withThrowingGate((dispatch) => {
    for (const tool of READ_ONLY) {
      const out = dispatch('pre-tool', { cwd: ROOT, session_id: 'g2', tool_name: tool, tool_input: toolInput(tool) });
      assert.notEqual(decisionOf(out), 'deny', `${tool} is read-only and must not be denied`);
    }
  }));
});

test('gate: a throwing policy gate in a spawned dispatcher denies writes and passes reads', () => {
  for (const tool of WRITE_TOOLS) {
    const r = spawnHook('pre-tool', JSON.stringify({ cwd: ROOT, tool_name: tool, tool_input: toolInput(tool) }), { preload: true });
    assert.equal(r.status, 0, r.stderr);
    assert.match(JSON.parse(r.stdout).hookSpecificOutput.permissionDecisionReason, /boom/, tool);
  }
  for (const tool of READ_ONLY) {
    const r = spawnHook('pre-tool', JSON.stringify({ cwd: ROOT, tool_name: tool, tool_input: toolInput(tool) }), { preload: true });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stdout, '', `${tool}: ${r.stdout}`);
  }
});

test('gate: empty, unparseable or tool-less pre-tool input is denied and names SIR_POLICY=off', () => {
  for (const stdin of BAD_INPUTS) {
    const r = spawnHook('pre-tool', stdin);
    assert.equal(r.status, 0, r.stderr);
    assertInputDeny(r.stdout, `stdin ${JSON.stringify(stdin)}`);
  }
});

test('gate: pre-tool stdin held open past SIR_HOOK_STDIN_MS is denied', async () => {
  for (const stdin of ['', JSON.stringify({ tool_name: 'Bash', tool_input: { command: 'ls' } })]) {
    const r = await spawnHeldOpen(stdin, { SIR_HOOK_STDIN_MS: '200' });
    assert.equal(r.killed, false, 'the hook must exit by itself after its stdin timeout');
    assert.equal(r.code, 0);
    assertInputDeny(r.stdout, `held open after ${JSON.stringify(stdin)}`);
  }
});

test('gate: SIR_POLICY=off prints nothing for a throwing gate or unreadable input', async () => {
  const off = { SIR_POLICY: 'off' };
  withEnv(off, () => withThrowingGate((dispatch) => {
    for (const tool of [...WRITE_TOOLS, ...READ_ONLY]) {
      assert.equal(dispatch('pre-tool', { cwd: ROOT, tool_name: tool, tool_input: toolInput(tool) }), null, tool);
    }
  }));
  for (const tool of [...WRITE_TOOLS, ...READ_ONLY]) {
    const r = spawnHook('pre-tool', JSON.stringify({ cwd: ROOT, tool_name: tool, tool_input: toolInput(tool) }), { preload: true, env: off });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stdout, '', `${tool}: ${r.stdout}`);
  }
  for (const stdin of BAD_INPUTS) {
    const r = spawnHook('pre-tool', stdin, { env: off });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stdout, '', `stdin ${JSON.stringify(stdin)}: ${r.stdout}`);
  }
  const held = await spawnHeldOpen('', { ...off, SIR_HOOK_STDIN_MS: '200' });
  assert.equal(held.killed, false);
  assert.equal(held.stdout, '');
});

test('gate: a throwing handler on every other event gives empty stdout and exit 0', () => {
  const dir = initRepo();
  for (const event of OTHER_EVENTS) {
    const r = spawnHook(event, JSON.stringify({ cwd: dir, session_id: 'g3', tool_name: 'Bash', tool_input: { command: 'ls' } }), { preload: true, cwd: dir });
    assert.equal(r.status, 0, `${event}: ${r.stderr}`);
    assert.equal(r.stdout, '', `${event}: ${r.stdout}`);
    assert.match(r.stderr, /boom/, `${event}: the handler really threw`);
  }
});
