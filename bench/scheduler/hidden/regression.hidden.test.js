'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createScheduler } = require('../../src/scheduler');
const A = require('../../src/availability');

// The clock starts on Saturday 2031-03-01 08:00; 2031-03-03 is a Monday.
function setup(resources = [{ id: 'room-a' }]) {
  const s = createScheduler({ now: () => '2031-03-01T08:00' });
  for (const r of resources) s.addResource(r);
  return s;
}
const at = (t) => `2031-03-03T${t}`;
const book = (s, resourceId, user, from, to) => s.book({ resourceId, user, start: at(from), end: at(to) });

test('without a buffer, back-to-back bookings fit and an overlap is refused', () => {
  const s = setup();
  book(s, 'room-a', 'kim', '09:00', '10:00');
  book(s, 'room-a', 'lee', '10:00', '11:00');
  book(s, 'room-a', 'ash', '08:00', '09:00');
  assert.throws(() => book(s, 'room-a', 'rio', '10:45', '11:15'), { code: 'CONFLICT' });
  assert.deepEqual(s.list({ resourceId: 'room-a' }).map((b) => b.start), [at('08:00'), at('09:00'), at('10:00')]);
});

test('capacity still counts bookings held at the same instant', () => {
  const s = setup([{ id: 'desks', kind: 'desk', capacity: 2 }]);
  book(s, 'desks', 'kim', '09:00', '11:00');
  book(s, 'desks', 'lee', '10:00', '12:00');
  book(s, 'desks', 'ash', '11:00', '12:00');
  assert.throws(() => book(s, 'desks', 'rio', '11:30', '12:30'), { code: 'CONFLICT' });
});

test('the booking rules are unchanged', () => {
  const s = setup();
  const violations = (from, to) => {
    try { book(s, 'room-a', 'kim', from, to); } catch (e) { return e.violations; }
    return null;
  };
  assert.deepEqual(violations('07:45', '09:00'), ['outside-hours']);
  assert.deepEqual(violations('17:00', '18:15'), ['outside-hours']);
  assert.deepEqual(violations('09:05', '10:00'), ['misaligned']);
  assert.deepEqual(violations('09:00', '13:15'), ['too-long']);
  assert.equal(violations('17:00', '18:00'), null);
});

test('a capacity cut that would overbook is still refused', () => {
  const s = setup([{ id: 'desks', kind: 'desk', capacity: 2 }]);
  book(s, 'desks', 'kim', '09:00', '11:00');
  book(s, 'desks', 'lee', '10:00', '12:00');
  assert.throws(() => s.updateResource('desks', { capacity: 1 }), { code: 'CONFLICT' });
  assert.equal(s.resource('desks').capacity, 2);
});

test('free slots on an unbuffered resource are the plain gaps', () => {
  const s = setup();
  book(s, 'room-a', 'kim', '09:00', '10:00');
  book(s, 'room-a', 'kim', '10:00', '12:00');
  book(s, 'room-a', 'kim', '17:00', '18:00');
  assert.deepEqual(A.freeSlots(s, 'room-a', '2031-03-03'), [
    { start: at('08:00'), end: at('09:00') },
    { start: at('12:00'), end: at('17:00') },
  ]);
  assert.deepEqual(A.nextFree(s, 'room-a', at('08:20'), 30), { start: at('08:30'), end: at('09:00') });
});

test('a cancelled booking frees the room and can be restored while it is free', () => {
  const s = setup();
  const a = book(s, 'room-a', 'kim', '09:00', '10:00');
  s.cancel(a.id);
  const b = book(s, 'room-a', 'lee', '09:00', '10:00');
  assert.throws(() => s.restore(a.id), { code: 'CONFLICT' });
  s.cancel(b.id);
  assert.equal(s.restore(a.id).status, 'active');
});
