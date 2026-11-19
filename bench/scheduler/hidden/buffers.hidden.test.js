'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createScheduler } = require('../../src/scheduler');
const A = require('../../src/availability');
const Rep = require('../../src/reports');

// The clock starts on Saturday 2031-03-01 08:00; 2031-03-03 is a Monday.
function setup(resources, policy) {
  const clock = { now: '2031-03-01T08:00' };
  const s = createScheduler({ now: () => clock.now, policy });
  for (const r of resources) s.addResource(r);
  return { s, clock };
}
const at = (t) => `2031-03-03T${t}`;
const book = (s, resourceId, user, from, to) => s.book({ resourceId, user, start: at(from), end: at(to) });

test('after a booking, the next may start exactly when its buffer ends and not a slot earlier', () => {
  const { s } = setup([{ id: 'lab', bufferMinutes: 30 }]);
  book(s, 'lab', 'kim', '09:00', '10:00');
  assert.throws(() => book(s, 'lab', 'lee', '10:15', '11:00'), { code: 'CONFLICT' });
  assert.throws(() => book(s, 'lab', 'lee', '10:00', '11:00'), { code: 'CONFLICT' });
  assert.equal(book(s, 'lab', 'lee', '10:30', '11:00').start, at('10:30'));
});

test('a booking placed before another must end a buffer before it starts', () => {
  const { s } = setup([{ id: 'lab', bufferMinutes: 30 }]);
  book(s, 'lab', 'kim', '14:00', '15:00');
  assert.throws(() => book(s, 'lab', 'lee', '12:00', '13:45'), { code: 'CONFLICT' });
  assert.equal(book(s, 'lab', 'lee', '12:00', '13:30').end, at('13:30'));
});

test('bufferMinutes defaults to 0 and must be a non-negative multiple of 15', () => {
  const { s } = setup([{ id: 'room-a' }, { id: 'lab', bufferMinutes: 45 }]);
  assert.equal(s.resource('room-a').bufferMinutes, 0);
  assert.equal(s.resource('lab').bufferMinutes, 45);
  [10, -15, 7.5, '15'].forEach((bad, i) => {
    assert.throws(() => s.addResource({ id: `x${i}`, bufferMinutes: bad }), { code: 'RULE' }, String(bad));
  });
  assert.throws(() => s.updateResource('lab', { bufferMinutes: 20 }), { code: 'RULE' });
  assert.equal(s.resource('lab').bufferMinutes, 45);
});

test('a booking on a buffered resource may still end exactly at closing time', () => {
  const { s } = setup([{ id: 'lab', bufferMinutes: 30 }]);
  assert.equal(book(s, 'lab', 'kim', '17:00', '18:00').end, at('18:00'));
});

test('move honours the buffer, and a refused move changes nothing', () => {
  const { s } = setup([{ id: 'lab', bufferMinutes: 30 }]);
  book(s, 'lab', 'kim', '09:00', '10:00');
  const b = book(s, 'lab', 'lee', '12:00', '13:00');
  const log = s.audit.list().length;
  assert.throws(() => s.move(b.id, { start: at('10:15') }), { code: 'CONFLICT' });
  assert.equal(s.get(b.id).start, at('12:00'));
  assert.equal(s.audit.list().length, log);
  assert.equal(s.move(b.id, { start: at('10:30') }).end, at('11:30'));
});

test('restore honours the buffer', () => {
  const { s } = setup([{ id: 'lab', bufferMinutes: 30 }]);
  const a = book(s, 'lab', 'kim', '09:00', '10:00');
  s.cancel(a.id);
  book(s, 'lab', 'lee', '10:15', '11:00');
  assert.throws(() => s.restore(a.id), { code: 'CONFLICT' });
  assert.equal(s.get(a.id).status, 'cancelled');
});

test('raising a buffer that would make bookings collide is refused; one that fits is accepted', () => {
  const { s } = setup([{ id: 'room-a' }]);
  book(s, 'room-a', 'kim', '09:00', '10:00');
  book(s, 'room-a', 'lee', '10:15', '11:00');
  const log = s.audit.list().length;
  assert.throws(() => s.updateResource('room-a', { bufferMinutes: 30 }), { code: 'CONFLICT' });
  assert.equal(s.resource('room-a').bufferMinutes, 0);
  assert.equal(s.audit.list().length, log);
  assert.equal(s.updateResource('room-a', { bufferMinutes: 15 }).bufferMinutes, 15);
  assert.throws(() => book(s, 'room-a', 'ash', '11:00', '12:00'), { code: 'CONFLICT' }, 'the new buffer applies at once');
});

test('capacity counts held spans: two bookings hold a two-desk area until their buffer ends', () => {
  const { s } = setup([{ id: 'desks', kind: 'desk', capacity: 2, bufferMinutes: 15 }]);
  book(s, 'desks', 'kim', '09:00', '10:00');
  book(s, 'desks', 'lee', '09:00', '10:00');
  assert.throws(() => book(s, 'desks', 'ash', '10:00', '11:00'), { code: 'CONFLICT' });
  assert.equal(book(s, 'desks', 'ash', '10:15', '11:00').start, at('10:15'));
});

test('free slots start when a buffer ends, end a buffer before the next booking, and run to closing time', () => {
  const { s } = setup([{ id: 'lab', bufferMinutes: 30 }]);
  book(s, 'lab', 'kim', '10:00', '11:00');
  book(s, 'lab', 'kim', '14:00', '15:00');
  assert.deepEqual(A.freeSlots(s, 'lab', '2031-03-03'), [
    { start: at('08:00'), end: at('09:30') },
    { start: at('11:30'), end: at('13:30') },
    { start: at('15:30'), end: at('18:00') },
  ]);
});

test('minMinutes applies to the slot after the buffer is taken off', () => {
  const { s } = setup([{ id: 'lab', bufferMinutes: 30 }]);
  book(s, 'lab', 'kim', '08:00', '10:00');
  book(s, 'lab', 'lee', '11:30', '15:30');
  book(s, 'lab', 'ash', '16:00', '18:00');
  assert.deepEqual(A.freeSlots(s, 'lab', '2031-03-03', { minMinutes: 30 }), [{ start: at('10:30'), end: at('11:00') }]);
  assert.deepEqual(A.freeSlots(s, 'lab', '2031-03-03', { minMinutes: 45 }), []);
});

test('nextFree skips a gap the buffers make too short', () => {
  const { s } = setup([{ id: 'lab', bufferMinutes: 30 }]);
  book(s, 'lab', 'kim', '08:00', '09:00');
  book(s, 'lab', 'kim', '10:30', '11:00');
  assert.deepEqual(A.nextFree(s, 'lab', at('08:00'), 60), { start: at('11:30'), end: at('12:30') });
});

test('utilization counts booked minutes, never buffer minutes', () => {
  const { s } = setup([{ id: 'lab', bufferMinutes: 30 }]);
  book(s, 'lab', 'kim', '09:00', '10:00');
  book(s, 'lab', 'kim', '11:00', '12:00');
  const u = Rep.utilization(s, 'lab', '2031-03-03', '2031-03-03');
  assert.equal(u.bookedMinutes, 120);
  assert.equal(u.openMinutes, 600);
});
