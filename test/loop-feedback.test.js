'use strict';
// Fixes from project A's first `sir loop` run (5.9.0): sir's own gate decisions per stage, the exact rewrite for a
// CLI kept in a zsh variable, placeholders inside code, who can turn the sandbox on, and a build budget that
// charges only what was spent after the build started.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { initRepo, cli } = require('./helpers');
const policy = require('../lib/policy');
const loop = require('../lib/loop');

test('loop: each stage reports sir\'s own gate decisions for its session (denied, and would-deny in warn mode), apart from Claude Code\'s permission denials', () => {
  const dir = initRepo({ 'src/a.js': 'x' });
  const runs = path.join(dir, '.sir', 'runs');
  fs.mkdirSync(runs, { recursive: true });
  fs.writeFileSync(path.join(runs, 'policy-decisions.jsonl'), [
    { ts: 't', session: 'stage-1', tool: 'Bash', input: "S='node x.js'; $S build mark a", rule: 'zsh-unsplit-variable', decision: 'deny', would_decision: 'deny', mode: 'any' },
    { ts: 't', session: 'stage-1', tool: 'Bash', input: 'rm -rf $D', rule: 'rm-recursive', decision: 'none', would_decision: 'deny', mode: 'warn' },
    { ts: 't', session: 'stage-1', tool: 'Bash', input: 'rm -rf $E', rule: 'rm-recursive', decision: 'none', would_decision: 'deny', mode: 'warn' },
    { ts: 't', session: 'stage-1', tool: 'Bash', input: 'ls', rule: null, decision: 'none', would_decision: 'none' },
    { ts: 't', session: 'other', tool: 'Bash', input: 'rm -rf x', rule: 'rm-recursive', decision: 'deny', would_decision: 'deny' },
  ].map((r) => JSON.stringify(r)).join('\n') + '\n');
  const statuses = [{ ok: true, next: 'do', detail: 'A' }, { ok: true, next: 'done' }];
  let i = 0;
  const r = loop.run(dir, 'feat-x', { deps: {
    status: () => statuses[i],
    stage: () => { i++; return { exit: 0, error: null, usd: 1, permission_denials: ['Bash'], session: 'stage-1', seconds: 1 }; },
    stop: () => {}, log: () => {}, say: () => {},
  } });
  assert.equal(r.ok, true);
  const s = r.stages[0];
  assert.deepEqual(s.permission_denials, ['Bash'], 'Claude Code\'s own list, as it reported it');
  assert.deepEqual(s.gate.map(({ rule, enforced, count }) => ({ rule, enforced, count })), [
    { rule: 'zsh-unsplit-variable', enforced: true, count: 1 },
    { rule: 'rm-recursive', enforced: false, count: 2 },
  ]);
  assert.match(s.gate[0].command, /^S='node x\.js'/);
});

test('zsh variable rule: the denial gives the exact command to run instead', () => {
  const m = policy.unsplitVariable("S='node /p/sir.js'; $S build mark x --json a.json; $S ship ready --pr 2", '/bin/zsh');
  assert.match(m, /Run instead: node \/p\/sir\.js build mark x --json a\.json; node \/p\/sir\.js ship ready --pr 2$/);
  assert.match(policy.unsplitVariable('export B="node x.js"\n${B} y', '/bin/zsh'), /Run instead: node x\.js y$/);
});

function feature(spec) {
  const dir = initRepo({ 'src/a.js': 'x' });
  assert.equal(cli(dir, ['plan', 'new', 'feature', 'demo']).code, 0);
  fs.writeFileSync(path.join(dir, 'work/specs/demo/spec.md'), spec);
  return dir;
}
const SPEC = (extra) => `# Demo — spec\n\n## User stories\n### US-1 — One\nAs a caller, I want one, so that it works.\n\nAcceptance criteria:\n- AC-1.1: one() returns 1\n${extra}`;

test('plan: angle-bracket text in code spans and fenced blocks is not a placeholder; a real one is named with its line', () => {
  const ok = feature(SPEC('\nRun checks with `PYTHONPATH=<worktree>/src pytest`.\n\n```\nFAIL <feature> tasks.json\n```\n'));
  const a = cli(ok, ['plan', 'approve', 'demo', 'spec']);
  assert.equal(a.code, 0, a.stdout);
  const bad = feature(SPEC('\nOwner: <name of the owner>\n'));
  const b = cli(bad, ['plan', 'approve', 'demo', 'spec']);
  assert.notEqual(b.code, 0);
  assert.match(b.json.error, /<name of the owner>/);
  assert.match(b.json.error, /line 10/);
});

test('build start: the sandbox warning says the owner runs the fix when the agent may not edit settings', () => {
  const dir = initRepo({ 'src/a.js': 'x' });
  fs.mkdirSync(path.join(dir, 'work/briefs'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'work/briefs/feat-x.md'), '# X\n');
  const r = cli(dir, ['build', 'start', 'feat-x', '--brief', 'work/briefs/feat-x.md']);
  assert.equal(r.code, 0, r.stdout);
  const w = (r.json.warnings || []).find((x) => /sandbox/.test(x));
  assert.ok(w, 'the sandbox is off in a fresh repo');
  assert.match(w, /ask the owner/);
});

test('build budget: a session that held context before the build started is charged only what it spent after', () => {
  const dir = initRepo({ 'src/a.js': 'x' });
  fs.mkdirSync(path.join(dir, 'work/briefs'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'work/briefs/feat-x.md'), '# X\n');
  assert.equal(cli(dir, ['build', 'start', 'feat-x', '--brief', 'work/briefs/feat-x.md']).code, 0);
  const started = JSON.parse(fs.readFileSync(path.join(dir, '.sir/runs/build/feat-x/state.json'), 'utf8')).started;
  const at = (s) => new Date(Date.parse(started) + s * 1000).toISOString();
  fs.writeFileSync(path.join(dir, '.sir/runs/traces.jsonl'), [
    { ts: at(-60), session: 's1', event: 'stop', tokens: { total: 12000000, usd: 4 } },
    { ts: at(5), session: 's1', event: 'tool' },
    { ts: at(10), session: 's1', event: 'stop', tokens: { total: 12500000, usd: 4.59 } },
    { ts: at(20), session: 's2', event: 'stop', tokens: { total: 300, usd: 0.1 } },
  ].map((r) => JSON.stringify(r)).join('\n') + '\n');
  const b = cli(dir, ['build', 'budget', 'feat-x']).json;
  assert.equal(b.used.tokens, 500300);
  assert.equal(b.used.usd, 0.69);
  assert.deepEqual(b.carried_in, { tokens: 12000000, usd: 4 }, 'shown apart, not charged');
});
