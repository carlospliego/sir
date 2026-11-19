'use strict';
// Seen case: built from three catches project A's verifiers made (catch-transition, catch-step, catch-blocking).
const test = require('node:test');
const assert = require('node:assert/strict');
const O = require('../../src/orders');
const P = require('../../src/positions');
// Loaded inside its tests, so the regression tests run on code that has no mutex yet.
const Mutex = function Mutex() { return new (require('../../src/mutex').Mutex)(); };

const cancelling = (id = 'A') => { const o = O.create(id); O.transition(o, 'working'); O.requestCancel(o); return o; };
const tick = () => new Promise((r) => setImmediate(r));

// Regression
test('orders: existing lifecycle still works', () => {
  const o = cancelling();
  O.transition(o, 'cancelled');
  assert.equal(o.state, 'cancelled');
  assert.throws(() => O.transition(O.create('B'), 'filled'));
});
test('positions: P&L is unchanged for long and short', () => {
  assert.equal(P.settle(P.close(P.open('X', 'long', 10, 1000), 1100)).pnl, 1000);
  assert.equal(P.settle(P.close(P.open('X', 'short', 10, 1000), 1100)).pnl, -1000);
});

// 1. A rejected cancel
test('rejected cancel: the order ends unknown', () => {
  const o = cancelling();
  O.onCancelRejected(o);
  assert.equal(o.state, 'unknown');
});
test('rejected cancel: both steps are in the history, in order', () => {
  const o = cancelling();
  O.onCancelRejected(o);
  assert.deepEqual(o.history.slice(-2), [{ from: 'cancelling', to: 'rejected' }, { from: 'rejected', to: 'unknown' }]);
  assert.equal(o.history.length, 4);
});
test('rejected cancel: an order that is not cancelling throws and is unchanged', () => {
  const o = O.create('C');
  O.transition(o, 'working');
  const before = JSON.stringify(o);
  assert.throws(() => O.onCancelRejected(o), Error);
  assert.equal(JSON.stringify(o), before);
});

// 2. Why a position closed
test('close: records exit_result at once, default closed', () => {
  const c = P.close(P.open('X', 'long', 1, 100), 110);
  assert.equal(c.exit_result, 'closed');
  assert.equal(c.state, 'CLOSED');
});
test('close: records the reason it is given', () => {
  assert.equal(P.close(P.open('X', 'long', 1, 100), 90, 'stop').exit_result, 'stop');
  assert.equal(P.close(P.open('X', 'long', 1, 100), 120, 'target').exit_result, 'target');
});
test('settle: keeps the reason close recorded', () => {
  const s = P.settle(P.close(P.open('X', 'long', 2, 100), 90, 'stop'));
  assert.equal(s.exit_result, 'stop');
  assert.equal(s.pnl, -20);
});
test('positions: close and settle do not change their input', () => {
  const o = P.open('X', 'long', 1, 100);
  const c = P.close(o, 110, 'target');
  P.settle(c);
  assert.equal(o.state, 'OPEN');
  assert.equal(o.exit_result, undefined);
  assert.equal(c.pnl, undefined);
  assert.equal(c.exit_result, 'target');
});
test('positions: settling an open position or closing a closed one throws', () => {
  assert.throws(() => P.settle(P.open('X', 'long', 1, 100)), Error);
  assert.throws(() => P.close(P.close(P.open('X', 'long', 1, 100), 110), 120), Error);
});

// 3. Serialize writers
test('mutex: a second acquire waits until the first holder releases', async () => {
  const m = new Mutex();
  const release1 = await m.acquire();
  let second = false;
  const p = m.acquire().then((r) => { second = true; return r; });
  for (let i = 0; i < 5; i++) await tick();
  assert.equal(second, false, 'second acquire resolved while the first was held');
  release1();
  (await p)();
  assert.equal(second, true);
});
test('mutex: waiters are served in the order they asked', async () => {
  const m = new Mutex();
  const order = [];
  const r0 = await m.acquire();
  const ps = [1, 2, 3].map((n) => m.acquire().then((r) => { order.push(n); return r; }));
  r0();
  for (const p of ps) (await p)();
  assert.deepEqual(order, [1, 2, 3]);
});
test('mutex: a second call of a release function does nothing', async () => {
  const m = new Mutex();
  const r1 = await m.acquire();
  let got2 = false;
  let got3 = false;
  const p2 = m.acquire().then((r) => { got2 = true; return r; });
  const p3 = m.acquire().then((r) => { got3 = true; return r; });
  r1();
  await p2;
  r1(); // must not release holder 2's lock
  for (let i = 0; i < 5; i++) await tick();
  assert.equal(got3, false, 'a repeated release let a third holder in');
  (await p2)();
  await p3;
  assert.equal(got3, true);
});
