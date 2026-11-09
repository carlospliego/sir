'use strict';
// GAPS.md G19: the two parallel-build guardrails that were prose only. (1) The done-gate blocks a Stop while
// any task of a batch is mid-run, not only the active one (the batch keeps `sir task active` on its first
// task). (2) An implementer writes only its own task worktree: the gate binds it to the first one it writes,
// and denies a write into another, or into one a different implementer holds.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { initRepo, git, hook } = require('./helpers');
const doneGate = require('../hooks/bin/done-gate');

function runState(dir, id, step) {
  const d = path.join(dir, '.sir/runs/tasks', id);
  fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(d, 'state.json'), JSON.stringify({ task_id: id, step, updated: new Date().toISOString(), history: [] }));
}
function lease(dir, id, session, { expired = false } = {}) {
  const d = path.join(dir, '.sir/runs/leases');
  fs.mkdirSync(d, { recursive: true });
  const exp = new Date(Date.now() + (expired ? -60e3 : 3600e3)).toISOString();
  fs.writeFileSync(path.join(d, `${id}.json`), JSON.stringify({ task_id: id, session, claimed_at: new Date().toISOString(), expires: exp }));
}
function active(dir, id, session) {
  fs.mkdirSync(path.join(dir, '.sir/runs'), { recursive: true });
  fs.writeFileSync(path.join(dir, '.sir/runs/active.json'), JSON.stringify({ task_id: id, session_id: session }));
}

test('done-gate: blocks a Stop while a leased batch task is mid-run, after the first task is done', () => {
  const dir = initRepo({});
  active(dir, 'DEMO-001', 's');
  runState(dir, 'DEMO-001', 'done');
  runState(dir, 'DEMO-002', 'implementing');
  lease(dir, 'DEMO-001', 's');
  lease(dir, 'DEMO-002', 's');
  const r = doneGate.decide({ cwd: dir, session_id: 's' });
  assert.equal(r && r.decision, 'block', 'the second task is still mid-run');
  assert.match(r.reason, /DEMO-002/);
  assert.match(r.reason, /implementing/);
});

test('done-gate: a mid-run task leased by another session, or with an expired lease, does not block', () => {
  const dir = initRepo({});
  active(dir, 'DEMO-001', 's');
  runState(dir, 'DEMO-001', 'done');
  runState(dir, 'DEMO-002', 'implementing');
  lease(dir, 'DEMO-002', 'other');
  assert.equal(doneGate.decide({ cwd: dir, session_id: 's' }), null, 'another session\'s task');
  lease(dir, 'DEMO-002', 's', { expired: true });
  assert.equal(doneGate.decide({ cwd: dir, session_id: 's' }), null, 'an expired lease');
});

test('done-gate: a batch waiting on its agents is let through, as for one task', () => {
  const dir = initRepo({});
  active(dir, 'DEMO-001', 's');
  runState(dir, 'DEMO-001', 'done');
  runState(dir, 'DEMO-002', 'implementing');
  lease(dir, 'DEMO-002', 's');
  require('../lib/agent-runs').recordStart(path.join(dir, '.sir/runs'), { session: 's', type: 'sir:implementer', tool_use_id: 'tu1', task: 'DEMO-001' });
  assert.equal(doneGate.decide({ cwd: dir, session_id: 's' }), null);
});

test('done-gate: one task at a time behaves as before', () => {
  const dir = initRepo({});
  active(dir, 'DEMO-001', 's');
  runState(dir, 'DEMO-001', 'verifying');
  lease(dir, 'DEMO-001', 's');
  assert.equal(doneGate.decide({ cwd: dir, session_id: 's' }).decision, 'block');
  runState(dir, 'DEMO-001', 'done');
  assert.equal(doneGate.decide({ cwd: dir, session_id: 's' }), null);
});

test('gate: each implementer writes only its own task worktree', () => {
  const dir = initRepo({ 'src/a.js': '' });
  const wt = (n) => { const p = path.join(dir, '.claude/worktrees', n); git(dir, 'worktree', 'add', '-q', p, '-b', `worktree-${n}`); return p; };
  const one = wt('p-001');
  const two = wt('p-002');
  const write = (agent, file) => hook('policy-gate.js', { cwd: dir, session_id: 's', tool_name: 'Write', tool_input: { file_path: file, content: 'x' }, agent_type: 'sir:implementer', agent_id: agent });
  const denied = (r) => r.json && r.json.hookSpecificOutput && r.json.hookSpecificOutput.permissionDecision === 'deny';
  assert.ok(!denied(write('a1', path.join(one, 'src/a.js'))), 'a1 binds to p-001 on its first write');
  assert.ok(!denied(write('a1', path.join(one, 'src/b.js'))), 'and keeps writing there');
  const cross = write('a1', path.join(two, 'src/a.js'));
  assert.ok(denied(cross), 'a1 may not write p-002');
  assert.match(cross.stdout, /p-001/);
  assert.ok(denied(write('a2', path.join(one, 'src/a.js'))), 'a2 may not write p-001, which a1 holds');
  assert.ok(!denied(write('a2', path.join(two, 'src/a.js'))), 'a2 binds to p-002');
  // Another session's implementers have their own lanes.
  const other = hook('policy-gate.js', { cwd: dir, session_id: 's2', tool_name: 'Write', tool_input: { file_path: path.join(one, 'src/c.js'), content: 'x' }, agent_type: 'sir:implementer', agent_id: 'b1' });
  assert.ok(!denied(other), 'lanes are per session');
});

test('gate: a denied write binds nothing, and the main session is never lane-bound', () => {
  const dir = initRepo({ 'src/a.js': '' });
  const one = path.join(dir, '.claude/worktrees/p-001');
  git(dir, 'worktree', 'add', '-q', one, '-b', 'worktree-p-001');
  const r = hook('policy-gate.js', { cwd: dir, session_id: 's', tool_name: 'Write', tool_input: { file_path: path.join(dir, 'src/a.js'), content: 'x' }, agent_type: 'sir:implementer', agent_id: 'a1' });
  assert.equal(r.json.hookSpecificOutput.permissionDecision, 'deny', 'the main checkout is outside every lane');
  const lanes = path.join(dir, '.sir/runs/agent-lanes.json');
  assert.ok(!fs.existsSync(lanes) || !JSON.stringify(JSON.parse(fs.readFileSync(lanes, 'utf8'))).includes('a1'), 'nothing bound');
  const main = hook('policy-gate.js', { cwd: dir, session_id: 's', tool_name: 'Write', tool_input: { file_path: path.join(one, 'src/a.js'), content: 'x' } });
  assert.equal(main.json, null, 'the orchestrating session writes where it likes');
});

test('gate: an implementer that stopped gives up its lane, so a fresh one can repair that task', () => {
  const dir = initRepo({ 'src/a.js': '' });
  const one = path.join(dir, '.claude/worktrees/p-001');
  git(dir, 'worktree', 'add', '-q', one, '-b', 'worktree-p-001');
  const write = (agent) => hook('policy-gate.js', { cwd: dir, session_id: 's', tool_name: 'Write', tool_input: { file_path: path.join(one, 'src/a.js'), content: 'x' }, agent_type: 'sir:implementer', agent_id: agent });
  const denied = (r) => !!(r.json && r.json.hookSpecificOutput && r.json.hookSpecificOutput.permissionDecision === 'deny');
  assert.equal(denied(write('a1')), false);
  assert.equal(denied(write('a2')), true, 'held by a1');
  hook('agent-end.js', { cwd: dir, session_id: 's', hook_event_name: 'SubagentStop', agent_type: 'sir:implementer', agent_id: 'a1', last_assistant_message: '```json\n{"id":"P-001","status":"implemented","files_changed":["src/a.js"],"summary":"ok","blocked_reason":null,"decisions":[]}\n```' });
  assert.equal(denied(write('a2')), false, 'a1 stopped; a2 takes the lane');
});
