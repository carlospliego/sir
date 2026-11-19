const test = require('node:test');
const assert = require('node:assert/strict');
const { setStage } = require('../src/stages');

const names = (kind, stage, list) => assert.throws(() => setStage({ kind }, stage), (e) => list.every((s) => e.message.includes(s)), `${kind}/${stage}`);

test('oracle: every refused stage names the kind\'s stages', () => {
  names('ticket', 'deleted', ['new', 'triaged', 'fixed', 'closed']);
  names('incident', 'archived', ['open', 'mitigated', 'resolved']);
  names('ticket', 'resolved', ['new', 'triaged', 'fixed', 'closed']);
  names('incident', 'new', ['open', 'mitigated', 'resolved']);
});

test('oracle: an allowed stage is set', () => {
  assert.equal(setStage({ kind: 'incident' }, 'resolved').stage, 'resolved');
});
