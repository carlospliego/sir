'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../src/store');
const tickets = require('../src/tickets');
const status = require('../src/status');
const reports = require('../src/reports');
const sla = require('../src/sla');

function deskAt(t) {
  const clock = { t: Date.parse(t) };
  return { store: S.createStore({ now: () => clock.t }), at: (iso) => { clock.t = Date.parse(iso); } };
}

test('daily report counts opened and resolved per UTC date', () => {
  const { store, at } = deskAt('2026-04-01T23:30:00Z');
  tickets.create(store, { title: 'a' });
  at('2026-04-02T00:30:00Z');
  tickets.create(store, { title: 'b', kind: 'request' });
  at('2026-04-02T08:00:00Z');
  status.recordChange(store, 'T-2', 'fulfilled');
  assert.deepEqual(reports.dailyReport(store), [
    { date: '2026-04-01', opened: 1, resolved: 0 },
    { date: '2026-04-02', opened: 1, resolved: 1 },
  ]);
});

test('daily report on a clock behind UTC', () => {
  const { store } = deskAt('2026-04-02T02:00:00Z');
  tickets.create(store, { title: 'a' });
  assert.deepEqual(reports.dailyReport(store, { utcOffsetMinutes: -240 }), [{ date: '2026-04-01', opened: 1, resolved: 0 }]);
  assert.throws(() => reports.dailyReport(store, { utcOffsetMinutes: 2000 }), RangeError);
});

test('workload, backlog and totals', () => {
  const { store } = deskAt('2026-04-01T09:00:00Z');
  tickets.create(store, { title: 'a', assignee: 'ben' });
  tickets.create(store, { title: 'b', assignee: 'ana' });
  tickets.create(store, { title: 'c', assignee: 'ana' });
  tickets.create(store, { title: 'd' });
  status.recordChange(store, 'T-3', 'resolved');
  status.recordChange(store, 'T-1', 'triaged');
  assert.deepEqual(reports.openByAssignee(store), { ana: 1, ben: 1 });
  assert.deepEqual(reports.backlog(store), { new: 2, triaged: 1 });
  assert.deepEqual(reports.totals(store), { tickets: 4, open: 3, closed: 1, unassigned: 1 });
});

test('overdue ranks open tickets past their target', () => {
  const { store, at } = deskAt('2026-04-01T09:00:00Z');
  tickets.create(store, { title: 'a', priority: 'urgent' });
  tickets.create(store, { title: 'b', priority: 'high' });
  tickets.create(store, { title: 'c', priority: 'low' });
  at('2026-04-01T15:00:00Z');
  assert.deepEqual(sla.overdue(store).map((o) => [o.id, o.hoursOver]), [['T-1', 5], ['T-2', 2]]);
});
