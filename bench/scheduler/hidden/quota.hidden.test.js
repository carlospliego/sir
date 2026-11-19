'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createScheduler } = require('../../src/scheduler');
const Rep = require('../../src/reports');

// The clock starts on Saturday 2031-03-01 08:00. 2031-03-03 and 2031-03-10 are Mondays; 2031-03-09 is a Sunday.
function setup(policy, resources = [{ id: 'room-a' }, { id: 'room-b' }]) {
  const clock = { now: '2031-03-01T08:00' };
  const s = createScheduler({ now: () => clock.now, policy });
  for (const r of resources) s.addResource(r);
  return { s, clock };
}
const book = (s, resourceId, user, start, end) => s.book({ resourceId, user, start, end });

test('reaching the default quota of 600 minutes exactly is allowed; one slot more is refused with QUOTA', () => {
  const { s } = setup();
  book(s, 'room-a', 'kim', '2031-03-03T09:00', '2031-03-03T13:00');
  book(s, 'room-a', 'kim', '2031-03-04T09:00', '2031-03-04T13:00');
  book(s, 'room-a', 'kim', '2031-03-05T09:00', '2031-03-05T11:00');
  const log = s.audit.list().length;
  assert.throws(() => book(s, 'room-b', 'kim', '2031-03-05T13:00', '2031-03-05T13:15'), { code: 'QUOTA' });
  assert.equal(s.list({ includeCancelled: true }).length, 3);
  assert.equal(s.audit.list().length, log);
  assert.equal(Rep.weeklyUsage(s, 'kim', '2031-03-05'), 600);
});

test('weeks start on Monday 00:00 UTC and a booking counts in the week it starts', () => {
  const { s } = setup({ weeklyQuotaMinutes: 240 }, [{ id: 'hall', opens: '00:00', closes: '24:00' }]);
  book(s, 'hall', 'kim', '2031-03-09T20:00', '2031-03-10T00:00');
  book(s, 'hall', 'kim', '2031-03-10T00:00', '2031-03-10T04:00');
  assert.throws(() => book(s, 'hall', 'kim', '2031-03-10T04:00', '2031-03-10T04:15'), { code: 'QUOTA' });
  assert.throws(() => book(s, 'hall', 'kim', '2031-03-03T00:00', '2031-03-03T00:15'), { code: 'QUOTA' });
  assert.equal(Rep.weeklyUsage(s, 'kim', '2031-03-03'), 240);
  assert.equal(Rep.weeklyUsage(s, 'kim', '2031-03-09'), 240);
  assert.equal(Rep.weeklyUsage(s, 'kim', '2031-03-10'), 240);
  assert.equal(Rep.weeklyUsage(s, 'kim', '2031-03-16'), 240);
  assert.equal(Rep.weeklyUsage(s, 'kim', '2031-03-17'), 0);
});

test('the quota is per user and counts every resource', () => {
  const { s } = setup({ weeklyQuotaMinutes: 240 });
  book(s, 'room-a', 'kim', '2031-03-03T09:00', '2031-03-03T11:00');
  book(s, 'room-b', 'kim', '2031-03-04T13:00', '2031-03-04T15:00');
  assert.throws(() => book(s, 'room-b', 'kim', '2031-03-04T15:00', '2031-03-04T15:15'), { code: 'QUOTA' });
  assert.equal(book(s, 'room-b', 'lee', '2031-03-04T15:00', '2031-03-04T17:00').user, 'lee');
});

test('a move does not count the booking against itself, but a move into a full week is refused', () => {
  const { s } = setup({ weeklyQuotaMinutes: 240 });
  const b = book(s, 'room-a', 'kim', '2031-03-03T09:00', '2031-03-03T13:00');
  assert.equal(s.move(b.id, { start: '2031-03-04T09:00' }).end, '2031-03-04T13:00');
  book(s, 'room-a', 'kim', '2031-03-10T09:00', '2031-03-10T10:00');
  assert.throws(() => s.move(b.id, { start: '2031-03-11T09:00' }), { code: 'QUOTA' });
  assert.equal(s.get(b.id).start, '2031-03-04T09:00');
  assert.equal(s.move(b.id, { start: '2031-03-11T09:00', end: '2031-03-11T12:00' }).end, '2031-03-11T12:00');
  assert.equal(Rep.weeklyUsage(s, 'kim', '2031-03-03'), 0);
  assert.equal(Rep.weeklyUsage(s, 'kim', '2031-03-10'), 240);
});

test('restore checks the quota', () => {
  const { s } = setup({ weeklyQuotaMinutes: 240 });
  const b = book(s, 'room-a', 'kim', '2031-03-03T09:00', '2031-03-03T11:00');
  s.cancel(b.id);
  book(s, 'room-a', 'kim', '2031-03-04T09:00', '2031-03-04T11:00');
  book(s, 'room-b', 'kim', '2031-03-05T09:00', '2031-03-05T11:00');
  assert.throws(() => s.restore(b.id), { code: 'QUOTA' });
  assert.equal(s.get(b.id).status, 'cancelled');
});

test('a late-cancelled booking still counts toward the quota; one cancelled in time does not', () => {
  const { s, clock } = setup({ weeklyQuotaMinutes: 240 });
  const early = book(s, 'room-a', 'kim', '2031-03-03T09:00', '2031-03-03T11:00');
  const later = book(s, 'room-a', 'kim', '2031-03-03T13:00', '2031-03-03T15:00');
  clock.now = '2031-03-03T08:00';
  s.cancel(early.id);
  assert.throws(() => book(s, 'room-b', 'kim', '2031-03-03T15:00', '2031-03-03T16:00'), { code: 'QUOTA' });
  s.cancel(later.id);
  assert.equal(Rep.weeklyUsage(s, 'kim', '2031-03-03'), 120);
  book(s, 'room-b', 'kim', '2031-03-03T15:00', '2031-03-03T17:00');
  assert.equal(Rep.weeklyUsage(s, 'kim', '2031-03-06'), 240);
});

test('restoring a late-cancelled booking does not count it twice', () => {
  const { s, clock } = setup({ weeklyQuotaMinutes: 240 });
  const a = book(s, 'room-a', 'kim', '2031-03-03T09:00', '2031-03-03T11:00');
  book(s, 'room-a', 'kim', '2031-03-03T13:00', '2031-03-03T15:00');
  clock.now = '2031-03-03T08:00';
  s.cancel(a.id);
  assert.equal(Rep.weeklyUsage(s, 'kim', '2031-03-03'), 240);
  assert.equal(s.restore(a.id).status, 'active');
  assert.equal(Rep.weeklyUsage(s, 'kim', '2031-03-03'), 240);
});
