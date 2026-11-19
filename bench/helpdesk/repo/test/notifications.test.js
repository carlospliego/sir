'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../src/store');
const tickets = require('../src/tickets');
const notifications = require('../src/notifications');

test('deliver hands over queued notifications once', () => {
  const store = S.createStore({ now: () => Date.parse('2026-04-01T09:00:00Z') });
  tickets.create(store, { title: 'a', assignee: 'ana' });
  tickets.create(store, { title: 'b', assignee: 'ben' });
  const got = [];
  assert.equal(notifications.deliver(store, (n) => got.push([n.to, n.type, n.ticketId])), 2);
  assert.deepEqual(got, [['ana', 'assigned', 'T-1'], ['ben', 'assigned', 'T-2']]);
  assert.equal(notifications.pending(store).length, 0);
  assert.equal(notifications.deliver(store, () => {}), 0);
});
