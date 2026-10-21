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

test('route: a kit routes its own agents — its producer gets implement unless it names a role; models.<role> lists the rest', () => {
  // Without this, models.implement never reached a kit's producer (the book's drafter wrote on the session model).
  const kit = { producer: { agent: 'k:drafter' }, models: { implement: ['k:reader'], check: ['k:judge'] } };
  const r = models.route({ models: { implement: 'opus', check: 'sonnet' } }, kit);
  assert.equal(r.agents['k:drafter'], 'opus');
  assert.equal(r.agents['k:reader'], 'opus');
  assert.equal(r.agents['k:judge'], 'sonnet');
  assert.equal(r.agents['sir:implementer'], 'opus');
  assert.equal(models.route({ models: { implement: 'inherit' } }, kit).agents['k:drafter'], null);
  assert.equal(models.route({}, { producer: { agent: 'sir:implementer' } }).agents['sir:implementer'], null, 'the software kit producer is a sir agent');
});

test('route: a kit can give a core agent another role (the book checks with its review specialists)', () => {
  // A book run drafted with fable and checked with opus, but its review specialists ran on fable (implement).
  const kit = { producer: { agent: 'k:drafter' }, models: { check: ['sir:review-specialist'] } };
  const r = models.route({ models: { implement: 'fable', check: 'opus' }, effort: { check: 'high' } }, kit);
  assert.equal(r.agents['sir:review-specialist'], 'opus');
  assert.equal(r.effort['sir:review-specialist'], 'high');
  assert.equal(r.agents['sir:implementer'], 'fable');
  assert.equal(models.route({ models: { implement: 'fable', check: 'opus' } }).agents['sir:review-specialist'], 'fable', 'without the kit it stays a producer');
});

test('route: effort per role reaches every agent of that role (sir and kit); unset means the agent default', () => {
  // --effort sets only the session; agents run at their own effort unless the spawn passes one.
  const kit = { producer: { agent: 'k:drafter' }, models: { orchestrate: ['k:runner'] } };
  const r = models.route({ effort: { implement: 'max', check: 'high' } }, kit);
  assert.equal(r.effort['k:drafter'], 'max');
  assert.equal(r.effort['sir:implementer'], 'max');
  assert.equal(r.effort['sir:review-validator'], 'high');
  assert.equal(r.effort['k:runner'], null);
  assert.equal(models.route({}, kit).effort['k:drafter'], null);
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
