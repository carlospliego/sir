'use strict';
// The verification floor (plan v4, .claude/CLAUDE.md): nothing that produces a verdict is weakened to save
// money or time. These pin today's floor, so loosening it means changing a test the owner sees in review.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const verify = require('../lib/verify');
const schema = require('../lib/schema');

const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

test('floor: the trivial path stays at one doc file and 10 lines; code is never trivial', () => {
  const doc = { files: ['docs/a.md'], added: 6, removed: 4 };
  assert.equal(verify.trivialPredicate(doc), true);
  assert.equal(verify.trivialPredicate({ ...doc, added: 7 }), false, '11 lines');
  assert.equal(verify.trivialPredicate({ files: ['docs/a.md', 'docs/b.md'], added: 2, removed: 0 }), false, 'two files');
  for (const f of ['src/a.js', 'test/a.test.js', 'package.json', 'config.yaml', 'tests/fixtures/x.yaml']) assert.equal(verify.trivialPredicate({ files: [f], added: 1, removed: 0 }), false, f);
  assert.equal(verify.trivialPredicate(doc, { baseKnown: false }), false, 'an unknown change set is never trivial');
});

test('floor: the verification methods are exactly enumerate, verifier, verifier+refuter and trivial', () => {
  const s = JSON.parse(read('schemas/acs.schema.json'));
  assert.deepEqual(s.properties.runs.items.properties.results.items.properties.method.enum, ['enumerate', 'verifier', 'verifier+refuter', 'trivial']);
});

test('floor: the shared procedure refutes every PASS except trivial, one agent per AC, and never upgrades a verdict', () => {
  const p = read('skills/_shared/ac-verification.md');
  assert.match(p, /## 3\. Refute every PASS/);
  assert.match(p, /For each PASS \(except `trivial`\), spawn one `sir:ac-refuter`/);
  assert.match(p, /Spawn one `sir:ac-verifier` agent per non-enumerate AC/);
  assert.match(p, /Never upgrade a FAIL or UNCLEAR from the verifier yourself/);
  assert.match(p, /The agent that produced the work never judges its own acceptance criteria/);
});

test('floor: verifier and refuter returns are schema-checked at SubagentStop, and their agents stay read-only', () => {
  const { AGENTS } = require('../bin/commands/verify');
  for (const a of ['ac-verifier', 'ac-refuter']) {
    assert.ok(AGENTS.includes(a), `${a} returns are validated`);
    assert.ok(schema.checkDef('returns', a, {}).length > 0, `${a} has a strict return shape`);
  }
  const policy = require('../lib/policy');
  for (const a of ['sir:ac-verifier', 'sir:ac-refuter', 'sir:review-specialist', 'sir:review-validator']) assert.ok(policy.READONLY_AGENTS.has(a), `${a} is read-only`);
  assert.match(read('hooks/bin/sir-hook.js'), /'subagent-stop': \['\.\/return-validator'/, 'the return validator runs first at SubagentStop');
});

test('floor: the repair cap defaults to 3 and the destructive classes are still denied', () => {
  const decisions = require('../lib/policy').load(null).decisions;
  assert.equal(decisions.warn.destructive, 'deny');
  assert.equal(decisions.enforce.destructive, 'deny');
  assert.equal(require('../lib/config').DEFAULTS.verify.repair_cap, 3);
});
