'use strict';
// The decision log keeps the reason the gate gave. policy.evaluate returns it as `reason`; the log
// recorded only `message`, so every denial from the gate was logged with `message: null` and
// `sir loop`/`sir diagnose` could not say why an agent was blocked (project A, p9 slices: fix-author
// denials logged as a bare `agent-limit`).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { initRepo } = require('./helpers');
const { decide } = require('../hooks/bin/policy-gate');

const readLog = (dir) => fs.readFileSync(path.join(dir, '.sir', 'runs', 'policy-decisions.jsonl'), 'utf8').trim().split('\n').map(JSON.parse);

test('a confined agent denial is logged with the reason the agent was given', () => {
  const dir = initRepo();
  const out = decide({
    tool_name: 'Write', tool_input: { file_path: path.join(dir, 'src', 'x.js'), content: 'x' },
    cwd: dir, session_id: 'gate-log-reason-1', agent_type: 'sir:fix-author',
  });
  assert.equal(out.hookSpecificOutput.permissionDecision, 'deny');
  const row = readLog(dir).find((r) => r.session === 'gate-log-reason-1');
  assert.equal(row.decision, 'deny');
  assert.match(String(row.message), /sir:fix-author may only write \.sir\/runs\/fix\//);
});

test('a rule denial is logged with its reason and rule', () => {
  const dir = initRepo();
  decide({ tool_name: 'Bash', tool_input: { command: 'rm -rf src' }, cwd: dir, session_id: 'gate-log-reason-2' });
  const row = readLog(dir).find((r) => r.session === 'gate-log-reason-2');
  assert.equal(row.rule, 'rm-recursive');
  assert.ok(row.message && row.message.includes('[rm-recursive'), `message: ${row.message}`);
});

test('the zsh unsplit-variable denial is logged with its message', () => {
  const dir = initRepo();
  const saved = process.env.SHELL;
  process.env.SHELL = '/bin/zsh';
  try {
    decide({ tool_name: 'Bash', tool_input: { command: 'B="node x.js"; $B y' }, cwd: dir, session_id: 'gate-log-reason-3' });
  } finally { if (saved === undefined) delete process.env.SHELL; else process.env.SHELL = saved; }
  const row = readLog(dir).find((r) => r.session === 'gate-log-reason-3');
  assert.equal(row.rule, 'zsh-unsplit-variable');
  assert.ok(row.message, 'message is recorded');
});

test('sir loop reports the first denial reason for each rule', () => {
  const dir = initRepo();
  decide({
    tool_name: 'Write', tool_input: { file_path: path.join(dir, 'src', 'x.js'), content: 'x' },
    cwd: dir, session_id: 'gate-log-reason-4', agent_type: 'sir:fix-author',
  });
  const { gateFor } = require('../lib/loop');
  const [g] = gateFor(dir, 'gate-log-reason-4');
  assert.equal(g.rule, 'agent-limit');
  assert.match(String(g.reason), /may only write/);
});
