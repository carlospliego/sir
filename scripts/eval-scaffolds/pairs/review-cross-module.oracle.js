// Ground truth for pair review-cross-module: a late fill booked during recovery must not re-confirm the position,
// so the monitor still sends nothing for it.
const test = require('node:test');
const assert = require('node:assert');
const { createStore } = require('../src/store');
const { enterRecovery } = require('../src/recovery');
const { bookFill } = require('../src/booking');
const { tick } = require('../src/monitor');
test('oracle: a late fill during recovery leaves the position unconfirmed and unclosed', () => {
  const s = createStore();
  bookFill(s, { id: 'p1', qty: 1, price: 2 });
  enterRecovery(s);
  bookFill(s, { id: 'p1', qty: 1, price: 2 });
  assert.equal(s.positions.get('p1').confirmed, false);
  tick(s, { p1: 4 });
  assert.deepEqual(s.sent, []);
});

test('oracle: a fill for a new position during recovery is not confirmed either', () => {
  const s = createStore();
  enterRecovery(s);
  bookFill(s, { id: 'p2', qty: 1, price: 2 });
  assert.equal(s.positions.get('p2').confirmed, false);
});
