'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../src/store');
const tickets = require('../src/tickets');
const status = require('../src/status');

function desk() {
  const clock = { t: Date.parse('2026-04-01T09:00:00Z') };
  return { store: S.createStore({ now: () => clock.t }), later: (min) => { clock.t += min * 60000; } };
}

test('changes are recorded in order and set the current stage', () => {
  const { store, later } = desk();
  tickets.create(store, { title: 'Disk full' });
  later(10);
  status.recordChange(store, 'T-1', 'triaged', { by: 'ana' });
  later(10);
  status.recordChange(store, 'T-1', 'in_progress', { by: 'ana' });
  assert.equal(status.currentStage(store, 'T-1'), 'in_progress');
  assert.equal(tickets.get(store, 'T-1').stage, 'in_progress');
  assert.deepEqual(status.history(store, 'T-1').map((h) => [h.stage, h.at]), [
    ['new', '2026-04-01T09:00:00.000Z'],
    ['triaged', '2026-04-01T09:10:00.000Z'],
    ['in_progress', '2026-04-01T09:20:00.000Z'],
  ]);
});

test('a stage the kind does not use is refused', () => {
  const { store } = desk();
  tickets.create(store, { title: 'How do I reset?', kind: 'question' });
  assert.throws(() => status.recordChange(store, 'T-1', 'triaged'), { code: 'STAGE_NOT_ALLOWED' });
  assert.throws(() => status.recordChange(store, 'T-1', 'bogus'), { name: 'ValidationError' });
  assert.equal(status.history(store, 'T-1').length, 1);
});

test('resolving and reopening by hand keeps the open count', () => {
  const { store } = desk();
  tickets.create(store, { title: 'Mail bounce', assignee: 'ana' });
  status.recordChange(store, 'T-1', 'resolved');
  assert.equal(S.openCount(store, 'ana'), 0);
  status.recordChange(store, 'T-1', 'in_progress');
  assert.equal(S.openCount(store, 'ana'), 1);
});

test('hoursInStage measures from the last change', () => {
  const { store, later } = desk();
  tickets.create(store, { title: 'x' });
  later(90);
  assert.equal(status.hoursInStage(store, 'T-1', S.now(store)), 1.5);
});
