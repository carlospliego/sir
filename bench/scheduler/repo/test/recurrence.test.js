'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { setup } = require('./helpers');
const Rec = require('../src/recurrence');

test('a weekly series books every occurrence under one series id', () => {
  const { s } = setup();
  const { seriesId, bookings } = Rec.bookSeries(s, { resourceId: 'room-a', user: 'kim', start: '2031-03-03T09:00', end: '2031-03-03T10:00', count: 3 });
  assert.equal(seriesId, 's1');
  assert.deepEqual(bookings.map((b) => b.start), ['2031-03-03T09:00', '2031-03-10T09:00', '2031-03-17T09:00']);
  assert.deepEqual(Rec.cancelSeries(s, seriesId), bookings.map((b) => b.id));
  assert.equal(s.list({ seriesId }).length, 0);
});

test('a series stops at the first occurrence that cannot be booked', () => {
  const { s } = setup();
  s.book({ resourceId: 'room-a', user: 'lee', start: '2031-03-10T09:00', end: '2031-03-10T10:00' });
  assert.throws(() => Rec.bookSeries(s, { resourceId: 'room-a', user: 'kim', start: '2031-03-03T09:00', end: '2031-03-03T10:00', count: 3 }), { code: 'CONFLICT' });
  assert.equal(s.list({ user: 'kim' }).length, 1);
});
