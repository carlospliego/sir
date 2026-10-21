'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { initRepo, cli, hook } = require('./helpers');

function logRows(dir, rows) {
  fs.mkdirSync(path.join(dir, '.sir/runs'), { recursive: true });
  fs.writeFileSync(path.join(dir, '.sir/runs/policy-decisions.jsonl'), rows.map((r) => JSON.stringify({ ts: '2026-10-17T00:00:00Z', tool: 'Bash', input: 'x', mode: 'warn', ...r })).join('\n') + '\n');
}

test('gate logs every call in sir repos (denominator for readiness and friction metrics)', () => {
  const dir = initRepo();
  for (const c of ['ls', 'npm test', 'git status']) hook('policy-gate.js', { cwd: dir, session_id: 's', tool_name: 'Bash', tool_input: { command: c } });
  const rows = fs.readFileSync(path.join(dir, '.sir/runs/policy-decisions.jsonl'), 'utf8').trim().split('\n');
  assert.equal(rows.length, 3);
});

test('readiness: needs sessions + volume + only expected asks; surfaces in the spine when ready', () => {
  const dir = initRepo();
  const base = Array.from({ length: 30 }, (_, i) => ({ session: `s${i % 3}`, class: 'local-write', rule: null, decision: 'none', would_decision: 'none' }));
  logRows(dir, [...base, { session: 's1', class: 'outward', rule: 'git-push', decision: 'none', would_decision: 'ask' }]);
  let r = cli(dir, ['policy', 'readiness']).json;
  assert.equal(r.ready, true, JSON.stringify(r.reasons));
  assert.match(hook('state-spine.js', { cwd: dir, source: 'startup' }).json.hookSpecificOutput.additionalContext, /Policy: ready for enforce/);
  logRows(dir, [...base, { session: 's1', class: 'unparseable', rule: 'opaque-shell', decision: 'none', would_decision: 'ask', input: 'eval $X' }]);
  r = cli(dir, ['policy', 'readiness']).json;
  assert.equal(r.ready, false);
  assert.match(r.reasons.join(' '), /opaque-shell×1/);
  logRows(dir, base.slice(0, 5));
  assert.match(cli(dir, ['policy', 'readiness']).json.reasons.join(' '), /5\/25 calls/);
  fs.writeFileSync(path.join(dir, '.sir/policy.yaml'), 'version: 1\nmode: enforce\n');
  assert.match(cli(dir, ['policy', 'readiness']).json.reasons[0], /already in enforce/);
});

test('suggest-settings: sandbox with git host + stack registries; keeps an explicit disable; unions domains', () => {
  const dir = initRepo({ 'package.json': '{}', 'pyproject.toml': '[project]\nname="x"\n' });
  let r = cli(dir, ['policy', 'suggest-settings']).json;
  const d = r.added.sandbox.network.allowedDomains;
  for (const x of ['github.com', 'registry.npmjs.org', 'pypi.org']) assert.ok(d.includes(x), x);
  assert.equal(r.added.sandbox.enabled, true);
  fs.mkdirSync(path.join(dir, '.claude'), { recursive: true });
  fs.writeFileSync(path.join(dir, '.claude/settings.json'), JSON.stringify({ sandbox: { enabled: false, network: { allowedDomains: ['internal.example.com'] } } }));
  r = cli(dir, ['policy', 'suggest-settings', '--write']).json;
  const written = JSON.parse(fs.readFileSync(path.join(dir, '.claude/settings.json'), 'utf8'));
  assert.equal(written.sandbox.enabled, false, 'a human\'s explicit disable is kept');
  assert.ok(written.sandbox.network.allowedDomains.includes('internal.example.com') && written.sandbox.network.allowedDomains.includes('github.com'));
  assert.ok(written.permissions.deny.includes('Bash(git push --force*)'));
  const none = cli(dir, ['policy', 'suggest-settings', '--no-sandbox']).json;
  assert.equal(none.added.sandbox, undefined);
});

test('mcp-audit classifies seen MCP tools by registry or heuristic', () => {
  const dir = initRepo();
  logRows(dir, [{ session: 's', tool: 'mcp__claude_ai_Gmail__send_message' }, { session: 's', tool: 'mcp__acme__list_things' }]);
  const a = cli(dir, ['policy', 'mcp-audit', 'mcp__acme__publish']).json;
  const by = Object.fromEntries(a.map((x) => [x.tool, x]));
  assert.equal(by.mcp__claude_ai_Gmail__send_message.source, 'registry');
  assert.equal(by.mcp__acme__list_things.class, 'read');
  assert.equal(by.mcp__acme__publish.source, 'heuristic');
});

test('decision log rotates past 5 MB', () => {
  const dir = initRepo();
  fs.mkdirSync(path.join(dir, '.sir/runs'), { recursive: true });
  const f = path.join(dir, '.sir/runs/policy-decisions.jsonl');
  fs.writeFileSync(f, 'x'.repeat(5 * 1024 * 1024 + 10));
  hook('policy-gate.js', { cwd: dir, session_id: 's', tool_name: 'Bash', tool_input: { command: 'ls' } });
  assert.ok(fs.existsSync(f + '.1'));
  assert.equal(fs.readFileSync(f, 'utf8').trim().split('\n').length, 1);
});
