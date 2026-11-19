'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { setup } = require('./helpers');

const at = (t) => `2031-03-03T${t}`;

test('a booking is stored with its times, status and owner', () => {
  const { s } = setup();
  const b = s.book({ resourceId: 'room-a', user: 'kim', start: at('09:00'), end: at('10:00'), title: 'planning' });
  assert.equal(b.id, 'b1');
  assert.equal(b.status, 'active');
  assert.deepEqual(s.get('b1'), b);
  assert.equal(s.audit.list().filter((e) => e.action === 'book').length, 1);
});

test('back-to-back bookings fit; an overlapping one is refused with CONFLICT', () => {
  const { s } = setup();
  s.book({ resourceId: 'room-a', user: 'kim', start: at('09:00'), end: at('10:00') });
  s.book({ resourceId: 'room-a', user: 'lee', start: at('10:00'), end: at('11:00') });
  assert.throws(() => s.book({ resourceId: 'room-a', user: 'ash', start: at('10:30'), end: at('11:30') }), { code: 'CONFLICT' });
});

test('capacity counts bookings held at the same instant', () => {
  const { s } = setup({ resources: [{ id: 'desks', kind: 'desk', capacity: 2 }] });
  s.book({ resourceId: 'desks', user: 'kim', start: at('09:00'), end: at('11:00') });
  s.book({ resourceId: 'desks', user: 'lee', start: at('10:00'), end: at('12:00') });
  s.book({ resourceId: 'desks', user: 'ash', start: at('11:00'), end: at('12:00') });
  assert.throws(() => s.book({ resourceId: 'desks', user: 'rio', start: at('11:30'), end: at('12:30') }), { code: 'CONFLICT' });
});

test('rules: alignment, hours, length, past', () => {
  const { s } = setup();
  const err = (start, end) => {
    try { s.book({ resourceId: 'room-a', user: 'kim', start, end }); } catch (e) { return e.violations; }
    return null;
  };
  assert.deepEqual(err(at('09:10'), at('10:00')), ['misaligned']);
  assert.deepEqual(err(at('07:45'), at('09:00')), ['outside-hours']);
  assert.deepEqual(err(at('09:00'), at('13:15')), ['too-long']);
  assert.deepEqual(err('2031-02-28T09:00', '2031-02-28T10:00'), ['in-past']);
  assert.equal(err(at('17:00'), at('18:00')), null, 'a booking may end at closing time');
});

test('cancel, then restore; a restore that would conflict is refused', () => {
  const { s } = setup();
  const b = s.book({ resourceId: 'room-a', user: 'kim', start: at('09:00'), end: at('10:00') });
  s.cancel(b.id);
  assert.equal(s.get(b.id).status, 'cancelled');
  assert.throws(() => s.cancel(b.id), { code: 'STATE' });
  s.restore(b.id);
  assert.equal(s.get(b.id).status, 'active');
  s.cancel(b.id);
  s.book({ resourceId: 'room-a', user: 'lee', start: at('09:30'), end: at('10:30') });
  assert.throws(() => s.restore(b.id), { code: 'CONFLICT' });
});

test('move keeps the id and the length when no end is given', () => {
  const { s } = setup();
  const b = s.book({ resourceId: 'room-a', user: 'kim', start: at('09:00'), end: at('10:00') });
  const m = s.move(b.id, { start: at('14:00') });
  assert.equal(m.id, b.id);
  assert.equal(m.end, at('15:00'));
});

test('a capacity cut that would overbook is refused and changes nothing', () => {
  const { s } = setup({ resources: [{ id: 'desks', kind: 'desk', capacity: 2 }] });
  s.book({ resourceId: 'desks', user: 'kim', start: at('09:00'), end: at('11:00') });
  s.book({ resourceId: 'desks', user: 'lee', start: at('10:00'), end: at('12:00') });
  assert.throws(() => s.updateResource('desks', { capacity: 1 }), { code: 'CONFLICT' });
  assert.equal(s.resource('desks').capacity, 2);
  assert.equal(s.updateResource('desks', { name: 'Desk area' }).name, 'Desk area');
});
