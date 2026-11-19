'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../src/store');
const tickets = require('../src/tickets');
const status = require('../src/status');
const notifications = require('../src/notifications');

function desk(start = '2026-04-01T09:00:00Z') {
  const clock = { t: Date.parse(start) };
  const store = S.createStore({ now: () => clock.t });
  return { store, clock, later: (min) => { clock.t += min * 60000; } };
}

test('create fills defaults and records the first stage', () => {
  const { store } = desk();
  const t = tickets.create(store, { title: '  Printer offline ', requester: 'Pat@Example.com' });
  assert.equal(t.id, 'T-1');
  assert.equal(t.title, 'Printer offline');
  assert.equal(t.kind, 'incident');
  assert.equal(t.priority, 'normal');
  assert.equal(t.requester, 'pat@example.com');
  assert.equal(t.stage, 'new');
  assert.equal(t.createdAt, '2026-04-01T09:00:00.000Z');
  assert.deepEqual(status.history(store, 'T-1').map((h) => h.stage), ['new']);
});

test('create refuses bad input', () => {
  const { store } = desk();
  assert.throws(() => tickets.create(store, { title: '' }), { code: 'INVALID_TITLE' });
  assert.throws(() => tickets.create(store, { title: 'x', kind: 'rumour' }), { code: 'UNKNOWN_KIND' });
  assert.throws(() => tickets.create(store, { title: 'x', priority: 'asap' }), { code: 'INVALID_PRIORITY' });
  assert.throws(() => tickets.create(store, { title: 'x', requester: 'nobody' }), { code: 'INVALID_REQUESTER' });
  assert.equal(tickets.list(store).length, 0);
});

test('assign notifies the agent and tracks open work', () => {
  const { store } = desk();
  tickets.create(store, { title: 'VPN drops', assignee: 'ana' });
  assert.equal(tickets.get(store, 'T-1').assignee, 'ana');
  assert.equal(S.openCount(store, 'ana'), 1);
  assert.equal(notifications.pending(store, { to: 'ana' }).length, 1);
  tickets.assign(store, 'T-1', 'ana');
  assert.equal(notifications.pending(store, { to: 'ana' }).length, 1, 'same agent again sends nothing');
  tickets.unassign(store, 'T-1');
  assert.equal(S.openCount(store, 'ana'), 0);
});

test('list filters', () => {
  const { store } = desk();
  tickets.create(store, { title: 'a', kind: 'question', assignee: 'ana' });
  tickets.create(store, { title: 'b' });
  status.recordChange(store, 'T-1', 'answered');
  assert.deepEqual(tickets.list(store, { open: true }).map((t) => t.id), ['T-2']);
  assert.deepEqual(tickets.list(store, { assignee: null }).map((t) => t.id), ['T-2']);
  assert.deepEqual(tickets.list(store, { kind: 'question' }).map((t) => t.id), ['T-1']);
});

test('update edits title and priority only', () => {
  const { store, later } = desk();
  tickets.create(store, { title: 'old' });
  later(5);
  const t = tickets.update(store, 'T-1', { title: 'new', priority: 'high' });
  assert.equal(t.title, 'new');
  assert.equal(t.priority, 'high');
  assert.equal(t.updatedAt, '2026-04-01T09:05:00.000Z');
  assert.throws(() => tickets.update(store, 'T-1', { stage: 'closed' }), { code: 'NOT_EDITABLE' });
  assert.throws(() => tickets.get(store, 'T-9'), { code: 'NOT_FOUND' });
});
