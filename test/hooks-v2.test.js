'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { initRepo, cli } = require('./helpers');
const { spawnSync } = require('child_process');

const HOOK = path.join(__dirname, '..', 'hooks', 'bin', 'sir-hook.js');
const run = (ev, input) => {
  const r = spawnSync(process.execPath, [HOOK, ev], { input: JSON.stringify(input), encoding: 'utf8' });
  return { code: r.status, json: r.stdout ? JSON.parse(r.stdout) : null, stderr: r.stderr };
};

test('dispatcher: every hooks.json entry goes through sir-hook.js with a known event', () => {
  const { HANDLERS } = require('../hooks/bin/sir-hook');
  const hooks = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'hooks', 'hooks.json'), 'utf8')).hooks;
  for (const [event, groups] of Object.entries(hooks)) {
    for (const h of groups.flatMap((g) => g.hooks)) {
      const m = /sir-hook\.js" (\S+)$/.exec(h.command);
      assert.ok(m && HANDLERS[m[1]], `${event}: ${h.command}`);
    }
  }
  assert.equal(hooks.PostToolUse[0].hooks.length, 1, 'one process per tool call after the tool runs');
});

test('dispatcher: pre-tool denies, post-tool traces + monitors, stop gates + traces, in one process each', () => {
  const dir = initRepo();
  cli(dir, ['task', 'add', '--json', JSON.stringify({ title: 'A task', goal: 'A goal that is long enough.', acceptance_criteria: ['returns 2 for subtract(5, 3)'] })]);
  cli(dir, ['task', 'active', 'DEMO-001']);
  cli(dir, ['task', 'state', 'DEMO-001', '--json', '{"step":"implementing"}']);
  const base = { cwd: dir, session_id: 'd1' };
  assert.equal(run('pre-tool', { ...base, tool_name: 'Bash', tool_input: { command: 'git push --force' } }).json.hookSpecificOutput.permissionDecision, 'deny');
  assert.equal(run('post-tool', { ...base, hook_event_name: 'PostToolUse', tool_name: 'Bash' }).code, 0);
  assert.equal(run('stop', { ...base, hook_event_name: 'Stop' }).json.decision, 'block');
  const spine = run('session-start', { ...base, hook_event_name: 'SessionStart', source: 'startup' });
  assert.match(spine.json.hookSpecificOutput.additionalContext, /Active task: DEMO-001/);
  const spans = fs.readFileSync(path.join(dir, '.sir/runs/traces.jsonl'), 'utf8').trim().split('\n').map(JSON.parse);
  assert.deepEqual(spans.map((s) => s.event), ['tool', 'stop', 'session_start'], 'trace ran alongside the other handlers');
});

test('dispatcher: a crashing handler does not stop the others', () => {
  const { dispatch } = require('../hooks/bin/sir-hook');
  const r = dispatch('pre-tool', { tool_name: 'Bash', tool_input: { command: 'ls' }, cwd: '/nonexistent/dir' });
  assert.equal(r, null);
  assert.throws(() => dispatch('bogus', {}), /unknown hook event/);
});

test('performance: the hot path spawns no git subprocesses', () => {
  const os = require('os');
  const dir = initRepo();
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'gitspy-'));
  const marker = path.join(bin, 'called');
  fs.writeFileSync(path.join(bin, 'git'), `#!/bin/sh\necho "$@" >> "${marker}"\nexit 1\n`, { mode: 0o755 });
  const env = { ...process.env, PATH: `${bin}:${process.env.PATH}` };
  for (const c of ['npm test', 'git commit -m x', 'git push origin feat', 'cat .env', 'git checkout main && git commit -m y']) {
    run('pre-tool', { cwd: dir, session_id: 's', tool_name: 'Bash', tool_input: { command: c } });
    spawnSync(process.execPath, [HOOK, 'pre-tool'], { input: JSON.stringify({ cwd: dir, tool_name: 'Bash', tool_input: { command: c } }), env });
  }
  spawnSync(process.execPath, [HOOK, 'post-tool'], { input: JSON.stringify({ cwd: dir, session_id: 's', hook_event_name: 'PostToolUse', tool_name: 'Bash' }), env });
  spawnSync(process.execPath, [HOOK, 'session-start'], { input: JSON.stringify({ cwd: dir, session_id: 's', hook_event_name: 'SessionStart', source: 'startup' }), env });
  assert.ok(!fs.existsSync(marker), `git was invoked: ${fs.existsSync(marker) ? fs.readFileSync(marker, 'utf8') : ''}`);
});
