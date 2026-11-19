'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { setup } = require('./helpers');
const Rep = require('../src/reports');

const at = (t) => `2031-03-03T${t}`;

test('utilization and user summary count active bookings only', () => {
  const { s } = setup();
  s.book({ resourceId: 'room-a', user: 'kim', start: at('09:00'), end: at('11:00') });
  const c = s.book({ resourceId: 'room-a', user: 'kim', start: at('13:00'), end: at('14:00') });
  s.cancel(c.id);
  const u = Rep.utilization(s, 'room-a', '2031-03-03', '2031-03-03');
  assert.equal(u.bookedMinutes, 120);
  assert.equal(u.openMinutes, 600);
  assert.deepEqual(Rep.userSummary(s, 'kim'), { user: 'kim', active: 1, cancelled: 1, minutes: 120 });
});
