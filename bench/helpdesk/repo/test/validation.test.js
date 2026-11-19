'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const v = require('../src/validation');

test('kinds and their stages', () => {
  assert.deepEqual(v.kinds(), ['incident', 'request', 'question']);
  assert.deepEqual(v.stagesFor('question'), ['new', 'in_progress', 'answered', 'closed']);
  assert.equal(v.doneStage('request'), 'fulfilled');
  assert.equal(v.isOpenStage('incident', 'triaged'), true);
  assert.equal(v.isOpenStage('incident', 'resolved'), false);
});

test('checkStage refuses stages outside the kind', () => {
  assert.equal(v.checkStage('incident', 'triaged'), 'triaged');
  assert.throws(() => v.checkStage('request', 'triaged'), { code: 'STAGE_NOT_ALLOWED' });
  assert.throws(() => v.checkStage('rumour', 'new'), { code: 'UNKNOWN_KIND' });
});

test('agents and priorities', () => {
  assert.equal(v.checkAgent('ana.b'), 'ana.b');
  assert.throws(() => v.checkAgent('Ana'), { code: 'INVALID_AGENT' });
  assert.throws(() => v.checkPriority('soon'), { code: 'INVALID_PRIORITY' });
});
