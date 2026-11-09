'use strict';
// The catch suite's baseline (catch-assert-after-wrong-step-twin, 8/10): a verifier wrote a FAIL block, then a
// self-corrected PASS block. extractJson takes the last block, so the stop hook let it through, and the
// orchestrator, seeing two contradictory verdicts, recorded correct work as UNCLEAR. A sir agent's return must
// be exactly one JSON block; more than one is sent back for the bounded retry.
const test = require('node:test');
const assert = require('node:assert/strict');
const validator = require('../hooks/bin/return-validator');

const block = (o) => '```json\n' + JSON.stringify(o) + '\n```';
const fail = { task_id: 'DEMO-001', ac_index: 1, verdict: 'FAIL', evidence: 'x', confidence: 'high' };
const pass = { ...fail, verdict: 'PASS' };

test('return validator: two JSON blocks are sent back, naming the rule', () => {
  const r = validator.decide({ agent_type: 'sir:ac-verifier', last_assistant_message: `${block(fail)}\nOn reflection:\n${block(pass)}` });
  assert.equal(r && r.decision, 'block');
  assert.match(r.reason, /exactly one/);
});

test('return validator: one block passes, with prose around it; the retry is still bounded', () => {
  assert.equal(validator.decide({ agent_type: 'sir:ac-verifier', last_assistant_message: `Checked.\n${block(pass)}` }), null);
  assert.equal(validator.decide({ agent_type: 'sir:ac-verifier', stop_hook_active: true, last_assistant_message: `${block(fail)}\n${block(pass)}` }), null);
});
