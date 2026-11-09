'use strict';
// SIR-013: the Stop gate lets a turn end while sir agents this session started for the active task
// are still running (the orchestrator is waiting on background verifiers and refuters).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { initRepo, cli, hook } = require('./helpers');
const doneGate = require('../hooks/bin/done-gate');

const MIN = 60 * 1000;
const VERIFIER_RETURN = '```json\n{"task_id":"DEMO-001","ac_index":1,"verdict":"PASS","evidence":"t","file":null,"line":null,"confidence":"high"}\n```';

function setup(step = 'verifying') {
  const dir = initRepo();
  assert.equal(cli(dir, ['task', 'add', '--json', JSON.stringify({ title: 'A task', goal: 'A goal that is long enough.', acceptance_criteria: ['returns 2 for subtract(5, 3)'] })]).code, 0);
  cli(dir, ['task', 'active', 'DEMO-001', '--session', 's1']);
  cli(dir, ['task', 'state', 'DEMO-001', '--json', JSON.stringify({ step })]);
  return dir;
}

// The payloads Claude Code sends: PreToolUse for the Agent tool, SubagentStop when it ends.
const start = (dir, session, type = 'sir:ac-verifier', id = `toolu_${type}`) => hook('sir-hook.js', {
  hook_event_name: 'PreToolUse', cwd: dir, session_id: session, tool_use_id: id,
  tool_name: 'Agent', tool_input: { subagent_type: type, description: 'verify AC1', prompt: 'p', run_in_background: true },
});
const end = (dir, session, type = 'sir:ac-verifier', agentId = `agent_${type}`, message = VERIFIER_RETURN, extra = {}) => hook('sir-hook.js', {
  hook_event_name: 'SubagentStop', cwd: dir, session_id: session, agent_id: agentId, agent_type: type,
  last_assistant_message: message, stop_hook_active: false, ...extra,
});
const stop = (dir, session = 's1') => hook('sir-hook.js', { hook_event_name: 'Stop', cwd: dir, session_id: session, stop_hook_active: false });

test('done-gate: a Stop is not blocked while a sir agent this session started is running', () => {
  for (const step of ['implementing', 'verifying', 'repairing']) {
    const dir = setup(step);
    assert.equal(stop(dir).json.decision, 'block', `${step}: blocked with no agent running`);
    assert.equal(start(dir, 's1').code, 0);
    const r = stop(dir);
    assert.equal(r.code, 0, r.stderr);
    assert.equal(r.stdout, '', `${step}: no block while sir:ac-verifier runs`);
  }
});

test('done-gate: once every sir agent reached SubagentStop, the Stop is blocked as before', () => {
  const dir = setup();
  const before = stop(dir).json;
  start(dir, 's1', 'sir:ac-verifier');
  start(dir, 's1', 'sir:ac-refuter');
  start(dir, 's1', 'sir:ac-verifier', 'toolu_v2');
  assert.equal(stop(dir).stdout, '');
  end(dir, 's1', 'sir:ac-verifier', 'agent_v1');
  assert.equal(stop(dir).stdout, '', 'two agents still running');
  end(dir, 's1', 'sir:ac-refuter', 'agent_r1', '```json\n{"task_id":"DEMO-001","ac_index":1,"result":"CONFIRMED","evidence":"x","file":null,"line":null}\n```');
  assert.equal(stop(dir).stdout, '', 'one verifier still running');
  end(dir, 's1', 'sir:ac-verifier', 'agent_v2');
  assert.deepEqual(stop(dir).json, before, 'blocked exactly as before');
});

test('done-gate: a SubagentStop that the return validator sends back does not end the agent', () => {
  const dir = setup();
  start(dir, 's1');
  const bounced = end(dir, 's1', 'sir:ac-verifier', 'agent_v1', 'I think it passes.');
  assert.equal(bounced.json.decision, 'block', 'the agent is told to fix its return');
  assert.equal(stop(dir).stdout, '', 'the agent is still running its retry');
  end(dir, 's1', 'sir:ac-verifier', 'agent_v1', VERIFIER_RETURN, { stop_hook_active: true });
  assert.equal(stop(dir).json.decision, 'block');
  // The same agent reaching SubagentStop again does not end a second one.
  start(dir, 's1', 'sir:ac-verifier', 'toolu_v2');
  end(dir, 's1', 'sir:ac-verifier', 'agent_v1', VERIFIER_RETURN, { stop_hook_active: true });
  assert.equal(stop(dir).stdout, '', 'agent_v1 had already ended; the new verifier still runs');
});

test('done-gate: an Agent launch that failed does not count as running', () => {
  const dir = setup();
  start(dir, 's1', 'sir:ac-verifier', 'toolu_bad');
  const f = hook('sir-hook.js', {
    hook_event_name: 'PostToolUseFailure', cwd: dir, session_id: 's1', tool_use_id: 'toolu_bad',
    tool_name: 'Agent', tool_input: { subagent_type: 'sir:ac-verifier' }, error: 'Agent type not found',
  });
  assert.equal(f.code, 0, f.stderr);
  assert.equal(stop(dir).json.decision, 'block');
});

test('done-gate: an agent start older than 30 minutes with no SubagentStop is ignored', () => {
  const dir = setup();
  start(dir, 's1');
  const input = { cwd: dir, session_id: 's1' };
  assert.equal(doneGate.decide(input, Date.now() + 29 * MIN), null, 'still running at 29 minutes');
  const d = doneGate.decide(input, Date.now() + 31 * MIN);
  assert.equal(d && d.decision, 'block', 'a crashed agent cannot disable the gate');
});

test('done-gate: agents started by another session never affect this session', () => {
  const dir = setup();
  start(dir, 's2', 'sir:ac-verifier');
  start(dir, 's2', 'sir:ac-refuter');
  assert.equal(stop(dir, 's1').json.decision, 'block', "s2's agents do not let s1 stop");
  start(dir, 's1');
  end(dir, 's2', 'sir:ac-verifier', 'agent_s2');
  assert.equal(stop(dir, 's1').stdout, '', "s2's SubagentStop does not end s1's agent");
});

test('done-gate: only sir agents for the active task count', () => {
  const dir = setup();
  start(dir, 's1', 'Explore');
  start(dir, 's1', 'general-purpose');
  assert.equal(stop(dir).json.decision, 'block', 'non-sir agents do not count');
  start(dir, 's1');
  assert.equal(stop(dir).stdout, '');
  // The session moved on to another task: the agent started for DEMO-001 no longer counts.
  assert.equal(cli(dir, ['task', 'add', '--json', JSON.stringify({ title: 'B task', goal: 'Another goal that is long enough.', acceptance_criteria: ['returns 3'] })]).code, 0);
  cli(dir, ['task', 'active', 'DEMO-002', '--session', 's1']);
  cli(dir, ['task', 'state', 'DEMO-002', '--json', '{"step":"implementing"}']);
  assert.match(stop(dir).json.reason, /DEMO-002 is mid-run/);
});

test('done-gate: agent records live in the main checkout runs dir, one file per session', () => {
  const dir = setup();
  start(dir, 's1');
  start(dir, 'weird/../id');
  const files = fs.readdirSync(path.join(dir, '.sir', 'runs', 'agents')).sort();
  assert.equal(files.length, 2);
  assert.ok(files.every((f) => /^[A-Za-z0-9._-]+\.jsonl$/.test(f) && !f.includes('..')), files.join(', '));
});
