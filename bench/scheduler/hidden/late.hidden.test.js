'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createScheduler } = require('../../src/scheduler');
const Rep = require('../../src/reports');

// The clock starts on Saturday 2031-03-01 08:00; 2031-03-03 is a Monday.
function setup(policy) {
  const clock = { now: '2031-03-01T08:00' };
  const s = createScheduler({ now: () => clock.now, policy });
  s.addResource({ id: 'room-a' });
  return { s, clock };
}
const at = (t) => `2031-03-03T${t}`;
const book = (s, user, from, to) => s.book({ resourceId: 'room-a', user, start: at(from), end: at(to) });

test('cancelling exactly lateCancelMinutes before the start is not late; a minute later is', () => {
  const { s, clock } = setup();
  const a = book(s, 'kim', '09:00', '10:00');
  const b = book(s, 'kim', '10:15', '11:00');
  clock.now = at('07:00');
  assert.equal(s.cancel(a.id).lateCancel, false);
  clock.now = at('08:16');
  assert.equal(s.cancel(b.id).lateCancel, true);
  assert.equal(s.get(b.id).lateCancel, true);
});

test('a booking that has started cannot be cancelled', () => {
  const { s, clock } = setup();
  const a = book(s, 'kim', '09:00', '10:00');
  const log = s.audit.list().length;
  clock.now = at('09:00');
  assert.throws(() => s.cancel(a.id), { code: 'STATE' });
  clock.now = at('09:40');
  assert.throws(() => s.cancel(a.id), { code: 'STATE' });
  assert.equal(s.get(a.id).status, 'active');
  assert.equal(s.audit.list().length, log);
});

test('lateCancel is false on a new booking and restore clears it', () => {
  const { s, clock } = setup();
  const a = book(s, 'kim', '09:00', '10:00');
  assert.equal(a.lateCancel, false);
  clock.now = at('08:30');
  assert.equal(s.cancel(a.id).lateCancel, true);
  const r = s.restore(a.id);
  assert.equal(r.status, 'active');
  assert.equal(r.lateCancel, false);
});

test('a late-cancelled booking frees the room for others', () => {
  const { s, clock } = setup();
  const a = book(s, 'kim', '09:00', '10:00');
  clock.now = at('08:30');
  s.cancel(a.id);
  assert.equal(book(s, 'lee', '09:00', '10:00').user, 'lee');
});

test('lateCancelMinutes and weeklyQuotaMinutes come from the policy and are validated', () => {
  const { s, clock } = setup({ lateCancelMinutes: 30 });
  const a = book(s, 'kim', '09:00', '10:00');
  clock.now = at('08:00');
  assert.equal(s.cancel(a.id).lateCancel, false);
  for (const policy of [{ lateCancelMinutes: 0 }, { lateCancelMinutes: 12.5 }, { weeklyQuotaMinutes: -60 }, { weeklyQuotaMinutes: '600' }]) {
    assert.throws(() => createScheduler({ now: () => '2031-03-01T08:00', policy }), { code: 'RULE' }, JSON.stringify(policy));
  }
});

test('userSummary adds lateCancellations and keeps its other fields', () => {
  const { s, clock } = setup();
  const a = book(s, 'kim', '09:00', '10:00');
  const b = book(s, 'kim', '13:00', '14:00');
  book(s, 'kim', '15:00', '17:00');
  clock.now = at('08:00');
  s.cancel(a.id);
  s.cancel(b.id);
  assert.deepEqual(Rep.userSummary(s, 'kim'), { user: 'kim', active: 1, cancelled: 2, lateCancellations: 1, minutes: 120 });
});
