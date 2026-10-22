'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const models = require('../lib/models');
const { initRepo, cli, hook, tmpdir } = require('./helpers');

test('route: producers get implement, judges get check; inherit means no override', () => {
  const r = models.route({ models: { implement: 'opus', check: 'sonnet' } });
  assert.equal(r.agents['sir:implementer'], 'opus');
  assert.equal(r.agents['sir:review-specialist'], 'opus');
  assert.equal(r.agents['sir:ac-verifier'], 'sonnet');
  assert.equal(r.agents['sir:ac-refuter'], 'sonnet');
  assert.equal(r.agents['sir:review-validator'], 'sonnet');
  assert.equal(r.independent, true);
  assert.deepEqual(r.warnings, []);
  const same = models.route({ models: { implement: 'sonnet', check: 'sonnet' } });
  assert.equal(same.independent, false);
  assert.match(same.warnings[0], /same model/);
  const inh = models.route({ models: { implement: 'inherit', check: 'inherit' } });
  assert.equal(inh.agents['sir:ac-verifier'], null);
  assert.match(inh.warnings[0], /inherit/);
  assert.equal(models.route({ models: { implement: 'inherit', check: 'haiku' } }).independent, true);
});

test('route: effort per role reaches every agent of that role; unset means the agent default', () => {
  // --effort sets only the session; agents run at their own effort unless the spawn passes one.
  const r = models.route({ effort: { implement: 'max', check: 'high' } });
  assert.equal(r.effort['sir:implementer'], 'max');
  assert.equal(r.effort['sir:review-validator'], 'high');
  assert.equal(models.route({}).effort['sir:implementer'], null);
});

test('every sir agent has a role, and every role-mapped agent exists', () => {
  const agents = fs.readdirSync(path.join(__dirname, '..', 'agents')).map((f) => f.replace(/\.md$/, '')).sort();
  assert.deepEqual(Object.keys(models.ROLE_OF).sort(), agents);
});

test('traces record subagent model; receipts report configured vs used route', () => {
  const dir = initRepo();
  const cfg = path.join(dir, '.sir/config.yaml');
  fs.appendFileSync(cfg, 'models:\n  implement: inherit\n  check: haiku\n');
  cli(dir, ['task', 'add', '--json', JSON.stringify({ title: 'A task', goal: 'A goal that is long enough.', acceptance_criteria: ['returns 2 for subtract(5, 3)'] })]);
  cli(dir, ['task', 'active', 'DEMO-001']);
  for (const [t, m] of [['sir:ac-verifier', 'haiku'], ['sir:ac-refuter', 'haiku'], ['sir:surveyor', undefined]]) {
    hook('sir-hook.js', { cwd: dir, session_id: 's', hook_event_name: 'PostToolUse', tool_name: 'Agent', tool_input: { subagent_type: t, prompt: 'x', ...(m ? { model: m } : {}) } });
  }
  const used = cli(dir, ['models', 'used', '--task', 'DEMO-001']).json;
  assert.deepEqual(used, { 'sir:ac-verifier': ['haiku'], 'sir:ac-refuter': ['haiku'], 'sir:surveyor': ['inherit'] });
  const r = cli(dir, ['receipt', 'write', 'DEMO-001']).json.receipt;
  assert.equal(r.model_route.configured.check, 'haiku');
  assert.deepEqual(r.model_route.used['sir:ac-verifier'], ['haiku']);
  assert.deepEqual(cli(dir, ['models', 'route']).json.agents['sir:ac-verifier'], 'haiku');
});

test('pre-tool hook: a spawn that leaves out its model or effort gets the routed ones; a given model is kept', () => {
  // A shakedown's skills left the model off some spawns (validators, revision drafts), which then ran on the session's model.
  const dir = initRepo();
  fs.appendFileSync(path.join(dir, '.sir/config.yaml'), 'models:\n  implement: inherit\n  check: opus\neffort:\n  check: high\n');
  const spawn = (tool_input) => hook('sir-hook.js', { cwd: dir, session_id: 's', hook_event_name: 'PreToolUse', tool_name: 'Agent', tool_input }).json;
  const out = spawn({ subagent_type: 'sir:review-validator', prompt: 'x' });
  assert.equal(out.hookSpecificOutput.hookEventName, 'PreToolUse');
  assert.equal(out.hookSpecificOutput.permissionDecision, undefined, 'it fills the spawn in, never approves it');
  assert.deepEqual(out.hookSpecificOutput.updatedInput, { subagent_type: 'sir:review-validator', prompt: 'x', model: 'opus', effort: 'high' });
  assert.deepEqual(spawn({ subagent_type: 'sir:review-validator', prompt: 'x', model: 'haiku' }).hookSpecificOutput.updatedInput, { subagent_type: 'sir:review-validator', prompt: 'x', model: 'haiku', effort: 'high' }, 'a roster entry keeps its own model');
  assert.equal(spawn({ subagent_type: 'sir:review-validator', prompt: 'x', model: 'opus', effort: 'max' }), null, 'nothing to fill');
  assert.equal(spawn({ subagent_type: 'sir:implementer', prompt: 'x' }), null, 'inherit: no override');
  assert.equal(spawn({ subagent_type: 'general-purpose', prompt: 'x' }), null);
  assert.equal(hook('sir-hook.js', { cwd: tmpdir(), session_id: 's', hook_event_name: 'PreToolUse', tool_name: 'Agent', tool_input: { subagent_type: 'sir:review-validator', prompt: 'x' } }).json, null, 'outside a sir repo');
});
