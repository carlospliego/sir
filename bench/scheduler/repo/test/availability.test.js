'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { setup } = require('./helpers');
const A = require('../src/availability');

const at = (t) => `2031-03-03T${t}`;

test('free slots are the gaps between bookings within opening hours', () => {
  const { s } = setup();
  s.book({ resourceId: 'room-a', user: 'kim', start: at('09:00'), end: at('10:00') });
  s.book({ resourceId: 'room-a', user: 'lee', start: at('10:00'), end: at('12:00') });
  assert.deepEqual(A.freeSlots(s, 'room-a', '2031-03-03'), [
    { start: at('08:00'), end: at('09:00') },
    { start: at('12:00'), end: at('18:00') },
  ]);
});

test('nextFree finds the first gap long enough', () => {
  const { s } = setup();
  s.book({ resourceId: 'room-a', user: 'kim', start: at('08:00'), end: at('09:00') });
  s.book({ resourceId: 'room-a', user: 'kim', start: at('09:30'), end: at('11:00') });
  assert.deepEqual(A.nextFree(s, 'room-a', at('08:00'), 60), { start: at('11:00'), end: at('12:00') });
});
