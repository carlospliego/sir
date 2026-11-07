'use strict';
// US-1: the PreToolUse gate fails closed. A throwing policy gate denies every non-read tool, an
// unreadable hook input denies every call, SIR_POLICY=off turns both off, and every other event
// keeps failing safe. Throwing handlers are injected through require.cache (in-process) or a
// test-only preload (spawned), never through a switch in hooks/ or lib/.
// Every case runs in a throwaway repo: the sir checkout's own decision log must stay untouched.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const Module = require('module');
const { spawn, spawnSync } = require('child_process');
const { ROOT, initRepo } = require('./helpers');

const HOOK = path.join(ROOT, 'hooks', 'bin', 'sir-hook.js');
const GATE = path.join(ROOT, 'hooks', 'bin', 'policy-gate.js');
const GATE_LOG = path.join(ROOT, 'hooks', 'bin', '_gate-log.js');
const FIXTURES = path.join(__dirname, 'fixtures');
const THROWING = path.join(FIXTURES, 'throwing-handlers.js');
const RECORDING = path.join(FIXTURES, 'recording-handlers.js');
const BROKEN_POLICY = path.join(FIXTURES, 'broken-policy.js');
const WRITE_TOOLS = ['Bash', 'Edit', 'Write'];
const READ_ONLY = ['Read', 'Grep', 'Glob'];
const BAD_INPUTS = ['', 'not json', '{}', '[]'];
const OTHER_EVENTS = ['session-start', 'post-tool', 'post-tool-failure', 'stop', 'subagent-stop', 'pre-compact'];
const SESSION = 'gate-fc-'; // every session id this file sends starts with this

// Snapshot of the sir checkout's own decision log, taken before any case runs (see the last test).
const ROOT_LOG = path.join(ROOT, '.sir', 'runs', 'policy-decisions.jsonl');
const readOrNull = (f) => { try { return fs.readFileSync(f, 'utf8'); } catch { return null; } };
const ROOT_LOG_BEFORE = readOrNull(ROOT_LOG);

const toolInput = (tool) => (tool === 'Bash' ? { command: 'ls' } : { file_path: 'a.txt', pattern: 'x', content: 'x', old_string: 'a', new_string: 'b' });
const readLog = (dir) => fs.readFileSync(path.join(dir, '.sir', 'runs', 'policy-decisions.jsonl'), 'utf8').trim().split('\n').map(JSON.parse);

function withThrowingGate(fn, message = 'boom') {
  const saved = require.cache[GATE];
  const m = new Module(GATE, module);
  m.filename = GATE;
  m.loaded = true;
  m.exports = { decide() { throw new Error(message); } };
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

// The cwd is required: a spawned hook must never resolve the sir checkout as its repo.
function spawnHook(event, stdin, { env = {}, preload, cwd }) {
  assert.ok(cwd, 'spawnHook needs a throwaway cwd');
  const args = preload ? ['-r', preload, HOOK, event] : [HOOK, event];
  return spawnSync(process.execPath, args, { input: stdin, encoding: 'utf8', cwd, env: { ...process.env, SIR_POLICY: '', ...env } });
}

// Spawn the hook and hold stdin open (optionally after writing some bytes); resolve when it exits.
function spawnHeldOpen(event, stdin, { env = {}, preload, cwd }) {
  assert.ok(cwd, 'spawnHeldOpen needs a throwaway cwd');
  return new Promise((resolve) => {
    const args = preload ? ['-r', preload, HOOK, event] : [HOOK, event];
    const child = spawn(process.execPath, args, { cwd, env: { ...process.env, SIR_POLICY: '', ...env } });
    let stdout = '';
    let stderr = '';
    let killed = false;
    const killer = setTimeout(() => { killed = true; child.kill('SIGKILL'); }, 8000);
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (d) => { stdout += d; });
    child.stderr.on('data', (d) => { stderr += d; });
    child.on('close', (code) => { clearTimeout(killer); child.stdin.destroy(); resolve({ code, stdout, stderr, killed }); });
    if (stdin) child.stdin.write(stdin);
  });
}

// [{handler, input}] from the recording preload's stderr lines.
function recorded(stderr) {
  return stderr.split('\n').map((l) => /^\[recorded (\S+)\] (.*)$/.exec(l)).filter(Boolean).map((m) => ({ handler: m[1], input: JSON.parse(m[2]) }));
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
      const out = dispatch('pre-tool', { cwd: dir, session_id: `${SESSION}g1`, tool_name: tool, tool_input: toolInput(tool) });
      assert.equal(decisionOf(out), 'deny', `${tool} must be denied when the gate throws`);
      assert.equal(out.hookSpecificOutput.hookEventName, 'PreToolUse');
      assert.match(out.hookSpecificOutput.permissionDecisionReason, /boom/, tool);
      assert.match(out.hookSpecificOutput.permissionDecisionReason, /Blocked by sir \(gate error\)/, tool);
      assert.match(out.hookSpecificOutput.permissionDecisionReason, /SIR_POLICY=off/, tool);
    }
  }));
  const errs = readLog(dir).filter((e) => e.class === 'gate-error');
  assert.deepEqual(errs.map((e) => e.tool), WRITE_TOOLS, 'each gate error is logged with class gate-error');
});

test('gate: a throwing policy gate does not deny Read, Grep or Glob', () => {
  const dir = initRepo();
  withEnv({ SIR_POLICY: null }, () => withThrowingGate((dispatch) => {
    for (const tool of READ_ONLY) {
      const out = dispatch('pre-tool', { cwd: dir, session_id: `${SESSION}g2`, tool_name: tool, tool_input: toolInput(tool) });
      assert.notEqual(decisionOf(out), 'deny', `${tool} is read-only and must not be denied`);
    }
  }));
});

test('gate: a throwing policy gate in a spawned dispatcher denies writes and passes reads', () => {
  const dir = initRepo();
  for (const tool of WRITE_TOOLS) {
    const r = spawnHook('pre-tool', JSON.stringify({ cwd: dir, session_id: `${SESSION}g3`, tool_name: tool, tool_input: toolInput(tool) }), { preload: THROWING, cwd: dir });
    assert.equal(r.status, 0, r.stderr);
    assert.match(JSON.parse(r.stdout).hookSpecificOutput.permissionDecisionReason, /boom/, tool);
  }
  for (const tool of READ_ONLY) {
    const r = spawnHook('pre-tool', JSON.stringify({ cwd: dir, session_id: `${SESSION}g3`, tool_name: tool, tool_input: toolInput(tool) }), { preload: THROWING, cwd: dir });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stdout, '', `${tool}: ${r.stdout}`);
  }
  assert.deepEqual(readLog(dir).filter((e) => e.class === 'gate-error').map((e) => e.tool), WRITE_TOOLS, 'the spawned dispatcher logs each gate error');
});

test('gate: empty, unparseable or tool-less pre-tool input is denied and names SIR_POLICY=off', () => {
  const dir = initRepo();
  for (const stdin of BAD_INPUTS) {
    const r = spawnHook('pre-tool', stdin, { cwd: dir });
    assert.equal(r.status, 0, r.stderr);
    assertInputDeny(r.stdout, `stdin ${JSON.stringify(stdin)}`);
  }
});

test('gate: pre-tool stdin held open past SIR_HOOK_STDIN_MS is denied', async () => {
  const dir = initRepo();
  for (const stdin of ['', JSON.stringify({ cwd: dir, session_id: `${SESSION}t1`, tool_name: 'Bash', tool_input: { command: 'ls' } })]) {
    const r = await spawnHeldOpen('pre-tool', stdin, { env: { SIR_HOOK_STDIN_MS: '200' }, cwd: dir });
    assert.equal(r.killed, false, 'the hook must exit by itself after its stdin timeout');
    assert.equal(r.code, 0);
    assertInputDeny(r.stdout, `held open after ${JSON.stringify(stdin)}`);
    assert.match(JSON.parse(r.stdout).hookSpecificOutput.permissionDecisionReason, /timeout/);
  }
});

test('gate: on a stdin timeout, a complete JSON payload still reaches the handlers of every event', async () => {
  const { HANDLERS } = require(HOOK);
  const dir = initRepo();
  const env = { SIR_HOOK_STDIN_MS: '200' };
  for (const event of Object.keys(HANDLERS)) {
    const payload = { cwd: dir, session_id: `${SESSION}t2-${event}`, transcript_path: path.join(dir, 't.jsonl'), tool_name: 'Bash', tool_input: { command: 'ls' } };
    const expected = HANDLERS[event].map((n) => path.basename(n));
    if (event === 'pre-tool') {
      // The gate still fails closed on a timeout: the call is denied and no handler runs.
      const on = await spawnHeldOpen(event, JSON.stringify(payload), { env, preload: RECORDING, cwd: dir });
      assert.equal(on.killed, false, event);
      assertInputDeny(on.stdout, `${event} held open`);
      assert.deepEqual(recorded(on.stderr), [], `${event}: no handler runs on a denied timeout`);
      // With the gate switched off, the handlers get the buffered payload like every other event.
      const off = await spawnHeldOpen(event, JSON.stringify(payload), { env: { ...env, SIR_POLICY: 'off' }, preload: RECORDING, cwd: dir });
      assert.equal(off.stdout, '', event);
      assert.deepEqual(recorded(off.stderr), expected.map((handler) => ({ handler, input: payload })), `${event} (SIR_POLICY=off): ${off.stderr}`);
      continue;
    }
    const r = await spawnHeldOpen(event, JSON.stringify(payload), { env, preload: RECORDING, cwd: dir });
    assert.equal(r.killed, false, `${event}: the hook must exit by itself after its stdin timeout`);
    assert.equal(r.code, 0, event);
    assert.equal(r.stdout, '', event);
    assert.deepEqual(recorded(r.stderr), expected.map((handler) => ({ handler, input: payload })), `${event}: ${r.stderr}`);
  }
});

test('gate: parseInput keeps a buffered JSON object on timeout and still flags the timeout', () => {
  const { parseInput } = require(path.join(ROOT, 'hooks', 'bin', '_io.js'));
  const payload = { tool_name: 'Bash', tool_input: { command: 'ls' }, session_id: 's' };
  assert.deepEqual(parseInput(JSON.stringify(payload), true), { input: payload, meta: { inputError: 'timeout' } });
  assert.deepEqual(parseInput(JSON.stringify({ session_id: 's' }), true), { input: { session_id: 's' }, meta: { inputError: 'timeout' } });
  for (const raw of ['', '{"tool_na', '[1]', 'null']) {
    assert.deepEqual(parseInput(raw, true), { input: {}, meta: { inputError: 'timeout' } }, JSON.stringify(raw));
  }
  assert.deepEqual(parseInput(JSON.stringify(payload), false), { input: payload, meta: { inputError: null } });
});

test('gate: SIR_POLICY=off prints nothing for a throwing gate or unreadable input', async () => {
  const dir = initRepo();
  const off = { SIR_POLICY: 'off' };
  withEnv(off, () => withThrowingGate((dispatch) => {
    for (const tool of [...WRITE_TOOLS, ...READ_ONLY]) {
      assert.equal(dispatch('pre-tool', { cwd: dir, session_id: `${SESSION}o1`, tool_name: tool, tool_input: toolInput(tool) }), null, tool);
    }
  }));
  for (const tool of [...WRITE_TOOLS, ...READ_ONLY]) {
    const r = spawnHook('pre-tool', JSON.stringify({ cwd: dir, session_id: `${SESSION}o1`, tool_name: tool, tool_input: toolInput(tool) }), { preload: THROWING, env: off, cwd: dir });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stdout, '', `${tool}: ${r.stdout}`);
  }
  for (const stdin of BAD_INPUTS) {
    const r = spawnHook('pre-tool', stdin, { env: off, cwd: dir });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stdout, '', `stdin ${JSON.stringify(stdin)}: ${r.stdout}`);
  }
  const held = await spawnHeldOpen('pre-tool', '', { env: { ...off, SIR_HOOK_STDIN_MS: '200' }, cwd: dir });
  assert.equal(held.killed, false);
  assert.equal(held.stdout, '');
});

test('gate: a throwing handler on every other event gives empty stdout and exit 0', () => {
  const dir = initRepo();
  for (const event of OTHER_EVENTS) {
    const r = spawnHook(event, JSON.stringify({ cwd: dir, session_id: `${SESSION}g4`, tool_name: 'Bash', tool_input: { command: 'ls' } }), { preload: THROWING, cwd: dir });
    assert.equal(r.status, 0, `${event}: ${r.stderr}`);
    assert.equal(r.stdout, '', `${event}: ${r.stdout}`);
    assert.match(r.stderr, /boom/, `${event}: the handler really threw`);
  }
});

test('gate: when lib/policy fails to load, Read, Grep and Glob pass and Bash, Edit and Write are denied', () => {
  const dir = initRepo();
  for (const tool of READ_ONLY) {
    const r = spawnHook('pre-tool', JSON.stringify({ cwd: dir, session_id: `${SESSION}p1`, tool_name: tool, tool_input: toolInput(tool) }), { preload: BROKEN_POLICY, cwd: dir });
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stderr, /policy broken/, `${tool}: lib/policy really failed to load`);
    assert.equal(r.stdout, '', `${tool} must pass: ${r.stdout}`);
  }
  for (const tool of WRITE_TOOLS) {
    const r = spawnHook('pre-tool', JSON.stringify({ cwd: dir, session_id: `${SESSION}p1`, tool_name: tool, tool_input: toolInput(tool) }), { preload: BROKEN_POLICY, cwd: dir });
    assert.equal(r.status, 0, r.stderr);
    const out = JSON.parse(r.stdout);
    assert.equal(decisionOf(out), 'deny', tool);
    assert.match(out.hookSpecificOutput.permissionDecisionReason, /Blocked by sir \(gate error\): policy broken/, tool);
  }
  const errs = readLog(dir).filter((e) => e.class === 'gate-error');
  assert.deepEqual(errs.map((e) => e.tool), WRITE_TOOLS, 'gate errors are still logged when lib/policy is broken');
});

test('gate: gate-error and policy-gate records share one field set, written by one writer', async () => {
  const dir = initRepo();
  withEnv({ SIR_POLICY: null }, () => {
    require(HOOK).dispatch('pre-tool', { cwd: dir, session_id: `${SESSION}w1`, tool_name: 'Bash', tool_input: { command: 'ls' } });
    withThrowingGate((dispatch) => dispatch('pre-tool', { cwd: dir, session_id: `${SESSION}w1`, tool_name: 'Bash', tool_input: { command: 'ls' } }));
  });
  const held = await spawnHeldOpen('pre-tool', JSON.stringify({ cwd: dir, session_id: `${SESSION}w1`, tool_name: 'Edit', tool_input: { file_path: 'a.txt' } }), { env: { SIR_HOOK_STDIN_MS: '200' }, cwd: dir });
  assertInputDeny(held.stdout, 'held open');
  const [gate, thrown, timeout] = readLog(dir);
  assert.notEqual(gate.class, 'gate-error', 'first record comes from the real policy gate');
  assert.equal(gate.tool, 'Bash');
  assert.deepEqual([thrown.class, thrown.rule, thrown.decision], ['gate-error', 'gate-threw', 'deny']);
  assert.deepEqual([timeout.class, timeout.rule, timeout.decision, timeout.tool, timeout.input], ['gate-error', 'timeout', 'deny', 'Edit', 'file_path=a.txt']);
  const keys = Object.keys(gate).sort();
  assert.deepEqual(Object.keys(thrown).sort(), keys, 'a gate-throw record has the policy-gate fields');
  assert.deepEqual(Object.keys(timeout).sort(), keys, 'an input-error record has the policy-gate fields');
  assert.equal(thrown.input, 'ls', 'gate errors summarize the tool input like policy-gate does');
  assert.equal(thrown.message, 'boom');
});

test('gate: gate-error records are redacted like policy-gate records', () => {
  const dir = initRepo();
  const secret = 'ghp_abcdefghijklmnop1234';
  withEnv({ SIR_POLICY: null }, () => withThrowingGate((dispatch) => {
    dispatch('pre-tool', { cwd: dir, session_id: `${SESSION}r1`, tool_name: 'Bash', tool_input: { command: `curl -H "Authorization: Bearer ${secret}" https://x` } });
  }, `failed on token=${secret}`));
  const raw = fs.readFileSync(path.join(dir, '.sir', 'runs', 'policy-decisions.jsonl'), 'utf8');
  assert.doesNotMatch(raw, new RegExp(secret), 'no secret in the command summary or the error message');
  const [rec] = readLog(dir);
  assert.equal(rec.class, 'gate-error');
  assert.match(rec.input, /^curl -H "Authorization: Bearer \*\*\*/);
  assert.match(rec.message, /token=\*\*\*/);
});

test('gate: gate-error records rotate the decision log at 5 MB like policy-gate records', () => {
  const dir = initRepo();
  const file = path.join(dir, '.sir', 'runs', 'policy-decisions.jsonl');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const line = `${JSON.stringify({ ts: 'old', class: 'read' })}\n`;
  const big = line.repeat(Math.ceil((5 * 1024 * 1024 + 1) / line.length));
  assert.ok(big.length > 5 * 1024 * 1024);
  fs.writeFileSync(file, big);
  withEnv({ SIR_POLICY: null }, () => withThrowingGate((dispatch) => {
    dispatch('pre-tool', { cwd: dir, session_id: `${SESSION}x1`, tool_name: 'Bash', tool_input: { command: 'ls' } });
  }));
  assert.equal(fs.readFileSync(`${file}.1`, 'utf8'), big, 'the full log moved to .1');
  assert.deepEqual(readLog(dir).map((e) => [e.class, e.tool]), [['gate-error', 'Bash']], 'the new log starts with the gate error');
});

test('gate: one shared helper builds every PreToolUse decision envelope and writes the decision log', () => {
  const gateLog = require(GATE_LOG);
  assert.deepEqual(gateLog.deny('why'), { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: 'why' } });
  const bin = path.join(ROOT, 'hooks', 'bin');
  for (const f of fs.readdirSync(bin).filter((n) => n.endsWith('.js') && n !== '_gate-log.js')) {
    const src = fs.readFileSync(path.join(bin, f), 'utf8');
    assert.doesNotMatch(src, /permissionDecision/, `${f} must build decision envelopes through _gate-log.js`);
    assert.doesNotMatch(src, /policy-decisions/, `${f} must write decisions through _gate-log.js`);
  }
  // Both fail-closed paths of the dispatcher return exactly what the helper builds.
  const dir = initRepo();
  withEnv({ SIR_POLICY: null }, () => withThrowingGate((dispatch) => {
    const out = dispatch('pre-tool', { cwd: dir, session_id: `${SESSION}e1`, tool_name: 'Bash', tool_input: { command: 'ls' } });
    assert.deepEqual(out, gateLog.deny(out.hookSpecificOutput.permissionDecisionReason));
    const bad = dispatch('pre-tool', { cwd: dir }, { inputError: 'empty' });
    assert.deepEqual(bad, gateLog.deny(bad.hookSpecificOutput.permissionDecisionReason));
  }));
});

// Runs last (node:test runs a file's top-level tests in order). Existing bytes must be identical
// and no line this file could have written (a null session, or one of its own session ids) may be
// appended. Lines that live Claude Code sessions append meanwhile carry their own session id and are
// ignored, so the check does not flake while an agent is working in the checkout.
test('gate: the sir checkout\'s own .sir/runs/policy-decisions.jsonl is unchanged after this file runs', () => {
  const after = readOrNull(ROOT_LOG);
  if (ROOT_LOG_BEFORE === null) {
    if (after === null) return;
  } else {
    assert.ok(after !== null && after.startsWith(ROOT_LOG_BEFORE), 'existing decision-log lines were changed, truncated or rotated');
  }
  const added = (after || '').slice((ROOT_LOG_BEFORE || '').length).split('\n').filter(Boolean);
  for (const line of added) {
    let rec;
    try { rec = JSON.parse(line); } catch { assert.fail(`unparseable line appended to the sir checkout's decision log: ${line.slice(0, 200)}`); }
    assert.ok(rec.session && !String(rec.session).startsWith(SESSION), `this file wrote to the sir checkout's decision log: ${line.slice(0, 200)}`);
  }
});
