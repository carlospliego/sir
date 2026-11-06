'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { initRepo, mkRepo, cli, hook, tmpdir } = require('./helpers');
const ctx = require('../lib/context');

const contract = {
  title: 'Add health endpoint', goal: 'Expose GET /health so probes work reliably.',
  acceptance_criteria: ['GET /health returns 200'], inputs: '`src/billing/pay.js`',
};

test('state-spine: silent in non-sir repos', () => {
  const r = hook('state-spine.js', { cwd: mkRepo({}), source: 'startup', session_id: 's1' });
  assert.equal(r.code, 0);
  assert.equal(r.stdout, '');
});

test('state-spine: injects active task, ACs and matching lessons; compact adds header', () => {
  const dir = initRepo();
  cli(dir, ['task', 'add', '--json', JSON.stringify(contract)]);
  cli(dir, ['task', 'active', 'DEMO-001']);
  cli(dir, ['lessons', 'add', '--json', JSON.stringify({ area: 'src/billing/**', lesson: 'Billing amounts are integer cents, never floats.' })]);
  cli(dir, ['lessons', 'add', '--json', JSON.stringify({ area: 'docs/**', lesson: 'Docs lesson that should not match.' })]);
  const r = hook('state-spine.js', { cwd: dir, source: 'compact', session_id: 's1' });
  assert.equal(r.code, 0, r.stderr);
  const text = r.json.hookSpecificOutput.additionalContext;
  assert.equal(r.json.hookSpecificOutput.hookEventName, 'SessionStart');
  assert.match(text, /Context was compacted/);
  assert.match(text, /Active task: DEMO-001 — Add health endpoint \(0\/1 ACs verified\)/);
  assert.match(text, /integer cents/);
  assert.doesNotMatch(text, /should not match/);
  assert.ok(text.split('\n').length <= 31);
});

test('state-spine: broken config reports instead of crashing', () => {
  const dir = initRepo();
  fs.writeFileSync(path.join(dir, '.sir/config.yaml'), 'version: 1\nproject: [oops\n');
  const r = hook('state-spine.js', { cwd: dir, source: 'startup' });
  assert.equal(r.code, 0);
  assert.match(r.json.hookSpecificOutput.additionalContext, /configuration error/);
});

test('context.decide: warns once per level, repeats critical', () => {
  const o = { warnPct: 35, criticalPct: 25, repeatEvery: 3 };
  let d = ctx.decide(80, null, o); assert.equal(d.warn, false);
  d = ctx.decide(34, d.state, o); assert.equal(d.warn, true); assert.equal(d.level, 'warning');
  d = ctx.decide(33, d.state, o); assert.equal(d.warn, false);
  d = ctx.decide(20, d.state, o); assert.equal(d.warn, true); assert.equal(d.level, 'critical');
  d = ctx.decide(19, d.state, o); assert.equal(d.warn, false);
  d = ctx.decide(19, d.state, o); assert.equal(d.warn, false);
  d = ctx.decide(18, d.state, o); assert.equal(d.warn, true);
});

function transcriptWith(usedTokens, model = 'some-model') {
  const t = path.join(tmpdir(), 'transcript.jsonl');
  const usage = { input_tokens: 10, cache_read_input_tokens: usedTokens - 1010, cache_creation_input_tokens: 0, output_tokens: 1000 };
  fs.writeFileSync(t, JSON.stringify({ type: 'user', message: { content: 'hi' } }) + '\n' + JSON.stringify({ type: 'assistant', message: { model, usage } }) + '\n');
  return t;
}
function cleanCtx(sid) { for (const f of [ctx.statePath(sid), ctx.bridgePath(sid)]) try { fs.unlinkSync(f); } catch { /* none */ } }

test('context-monitor: no window known → no transcript estimate (no false "stop work" on bigger windows)', () => {
  // Regression: with no statusline and no configured window, the hook assumed 200k tokens and told a
  // session with a larger window it had ~0% left. An assumed window must not produce warnings.
  const dir = initRepo();
  const sid = `test-nowin-${process.pid}-${Date.now()}`;
  try {
    const r = hook('context-monitor.js', { session_id: sid, transcript_path: transcriptWith(199000), cwd: dir, tool_name: 'Read' });
    assert.equal(r.code, 0, r.stderr);
    assert.equal(r.stdout, '');
    assert.equal(ctx.fromTranscript(transcriptWith(199000), null), null);
  } finally { cleanCtx(sid); }
});

test('context-monitor: a [1m] model name is a known window', () => {
  const est = ctx.fromTranscript(transcriptWith(500000, 'opus[1m]'), null);
  assert.equal(est.window, 1000000);
  assert.equal(est.remaining_pct, 50);
});

test('context-monitor: silent inside subagents', () => {
  // Subagent tool calls carry agent_id/agent_type; their figures are not the subagent's own context.
  const sid = `test-sub-${process.pid}-${Date.now()}`;
  fs.writeFileSync(ctx.bridgePath(sid), JSON.stringify({ remaining_pct: 3, ts: Date.now() }));
  try {
    const r = hook('context-monitor.js', { session_id: sid, transcript_path: '/nonexistent', cwd: os.tmpdir(), tool_name: 'Read', agent_id: 'a1', agent_type: 'Explore' });
    assert.equal(r.code, 0, r.stderr);
    assert.equal(r.stdout, '');
  } finally { cleanCtx(sid); }
});

test('context-monitor: reads transcript usage against the configured window and warns below threshold', () => {
  const dir = initRepo();
  fs.appendFileSync(path.join(dir, '.sir/config.yaml'), 'context:\n  window_tokens: 200000\n');
  const t = transcriptWith(141010);
  const sid = `test-${process.pid}-${Date.now()}`;
  try {
    const r = hook('context-monitor.js', { session_id: sid, transcript_path: t, cwd: dir, tool_name: 'Read' });
    assert.equal(r.code, 0, r.stderr);
    assert.match(r.json.hookSpecificOutput.additionalContext, /WARNING: ~29% context remaining/);
    const r2 = hook('context-monitor.js', { session_id: sid, transcript_path: t, cwd: dir, tool_name: 'Read' });
    assert.equal(r2.stdout, '', 'debounced');
  } finally {
    for (const f of [ctx.statePath(sid), ctx.bridgePath(sid)]) try { fs.unlinkSync(f); } catch { /* none */ }
  }
});

test('context-monitor: prefers a fresh statusline bridge reading', () => {
  const sid = `test-bridge-${process.pid}-${Date.now()}`;
  fs.writeFileSync(ctx.bridgePath(sid), JSON.stringify({ remaining_pct: 12, ts: Date.now() }));
  try {
    const r = hook('context-monitor.js', { session_id: sid, transcript_path: '/nonexistent', cwd: os.tmpdir() });
    assert.match(r.json.hookSpecificOutput.additionalContext, /CRITICAL: ~12%/);
  } finally {
    for (const f of [ctx.statePath(sid), ctx.bridgePath(sid)]) try { fs.unlinkSync(f); } catch { /* none */ }
  }
});

test('hooks survive garbage stdin', () => {
  const { spawnSync } = require('child_process');
  for (const h of ['state-spine.js', 'context-monitor.js']) {
    const r = spawnSync(process.execPath, [path.join(__dirname, '..', 'hooks', 'bin', h)], { input: 'not json', encoding: 'utf8' });
    assert.equal(r.status, 0, h);
  }
});

test('statusline writes the bridge and prints the active task', () => {
  const { spawnSync } = require('child_process');
  const dir = initRepo();
  cli(dir, ['task', 'add', '--json', JSON.stringify(contract)]);
  cli(dir, ['task', 'active', 'DEMO-001']);
  const sid = `test-sl-${process.pid}-${Date.now()}`;
  const r = spawnSync(process.execPath, [path.join(__dirname, '..', 'bin', 'statusline.js')], {
    input: JSON.stringify({ session_id: sid, workspace: { current_dir: dir }, context_window: { remaining_percentage: 61.6 } }), encoding: 'utf8',
  });
  try {
    assert.equal(r.stdout, 'sir · DEMO-001 · main · ctx 62% left');
    assert.equal(JSON.parse(fs.readFileSync(ctx.bridgePath(sid), 'utf8')).remaining_pct, 62);
  } finally { try { fs.unlinkSync(ctx.bridgePath(sid)); } catch { /* none */ } }
});
