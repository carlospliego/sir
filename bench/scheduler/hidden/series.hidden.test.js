'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createScheduler } = require('../../src/scheduler');
const Rec = require('../../src/recurrence');
const Rep = require('../../src/reports');

// The clock starts on Saturday 2031-03-01 08:00; 2031-03-03 is a Monday.
function setup(policy) {
  const clock = { now: '2031-03-01T08:00' };
  const s = createScheduler({ now: () => clock.now, policy });
  s.addResource({ id: 'room-a' });
  return { s, clock };
}
const series = (s, extra) => Rec.bookSeries(s, { resourceId: 'room-a', user: 'kim', start: '2031-03-03T09:00', end: '2031-03-03T10:00', ...extra });
const snapshot = (s) => ({ bookings: s.list({ includeCancelled: true }), audit: s.audit.list() });

test('a series that conflicts on a later occurrence books nothing and logs nothing', () => {
  const { s } = setup();
  s.book({ resourceId: 'room-a', user: 'lee', start: '2031-03-17T09:30', end: '2031-03-17T10:30' });
  const before = snapshot(s);
  assert.throws(() => series(s, { count: 4 }), (err) => err.code === 'CONFLICT' && err.occurrence === 2);
  assert.deepEqual(snapshot(s), before);
});

test('an occurrence past the booking horizon refuses the whole series with RULE', () => {
  const { s } = setup({ horizonDays: 30 });
  const before = snapshot(s);
  assert.throws(() => series(s, { count: 6 }), (err) => err.code === 'RULE' && err.occurrence === 4);
  assert.deepEqual(snapshot(s), before);
});

test('a daily series counts its own occurrences toward the weekly quota', () => {
  const { s } = setup();
  const before = snapshot(s);
  assert.throws(() => series(s, { every: 'day', count: 4, end: '2031-03-03T12:00' }), (err) => err.code === 'QUOTA' && err.occurrence === 3);
  assert.deepEqual(snapshot(s), before);
  assert.equal(series(s, { every: 'day', count: 3, end: '2031-03-03T12:00' }).bookings.length, 3);
});

test('a series that fits is booked as today', () => {
  const { s } = setup();
  const { seriesId, bookings } = series(s, { count: 3 });
  assert.match(seriesId, /^s\d+$/);
  assert.deepEqual(bookings.map((b) => b.start), ['2031-03-03T09:00', '2031-03-10T09:00', '2031-03-17T09:00']);
  assert.ok(bookings.every((b) => b.seriesId === seriesId && b.status === 'active'));
  assert.deepEqual(s.list({ seriesId }).map((b) => b.id), bookings.map((b) => b.id));
});

test('cancelSeries from is inclusive: the occurrence starting exactly then is cancelled', () => {
  const { s } = setup();
  const { seriesId, bookings } = series(s, { count: 4 });
  const ids = Rec.cancelSeries(s, seriesId, { from: '2031-03-17T09:00' });
  assert.deepEqual(ids, [bookings[2].id, bookings[3].id]);
  assert.deepEqual(s.list({ seriesId }).map((b) => b.id), [bookings[0].id, bookings[1].id]);
});

test('cancelSeries leaves occurrences that have started alone, without an error', () => {
  const { s, clock } = setup();
  const { seriesId, bookings } = series(s, { every: 'day', count: 3 });
  clock.now = '2031-03-04T09:00';
  assert.deepEqual(Rec.cancelSeries(s, seriesId), [bookings[2].id]);
  assert.equal(s.get(bookings[0].id).status, 'active');
  assert.equal(s.get(bookings[1].id).status, 'active');
  assert.equal(s.get(bookings[2].id).lateCancel, false);
});

test('cancelSeries applies the late-cancellation rule to each occurrence', () => {
  const { s, clock } = setup();
  const { seriesId, bookings } = series(s, { every: 'day', count: 2 });
  clock.now = '2031-03-03T07:30';
  Rec.cancelSeries(s, seriesId);
  assert.equal(s.get(bookings[0].id).lateCancel, true);
  assert.equal(s.get(bookings[1].id).lateCancel, false);
  assert.equal(Rep.userSummary(s, 'kim').lateCancellations, 1);
});
