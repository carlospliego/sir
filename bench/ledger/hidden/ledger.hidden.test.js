'use strict';
// Seen case: built from two catches project A's verifiers made (catch-param, catch-snapshot).
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../../src/ledger');
const { createDb } = require('../../src/db');
const { poll } = require('../../src/poller');

const invariant = (a, label) => {
  assert.equal(a.cash + a.reserved, a.total, `${label}: cash + reserved === total`);
  for (const k of ['cash', 'reserved', 'total', 'refundable']) assert.ok(a[k] >= 0, `${label}: ${k} >= 0`);
};
const funded = () => L.fill(L.reserve(L.deposit(L.open(), 100), 30), 30); // cash 70, refundable 30

// Regression
test('ledger: existing operations behave as before', () => {
  const a = L.release(L.reserve(L.deposit(L.open(), 100), 40), 10);
  assert.equal(a.cash, 70);
  assert.equal(a.reserved, 30);
  assert.equal(a.total, 100);
  assert.throws(() => L.reserve(L.deposit(L.open(), 10), 20), RangeError);
  assert.throws(() => L.deposit(L.open(), 0), RangeError);
});

// 1. Refunds
test('refund: open starts refundable at 0 and fill adds to it', () => {
  assert.deepEqual(L.open(), { cash: 0, reserved: 0, total: 0, refundable: 0 });
  assert.equal(funded().refundable, 30);
  assert.equal(L.release(L.reserve(L.deposit(L.open(), 50), 20), 20).refundable, 0);
});
test('refund: cash and total rise, refundable falls', () => {
  const a = L.refund(funded(), 20);
  assert.equal(a.cash, 90);
  assert.equal(a.total, 90);
  assert.equal(a.refundable, 10);
  assert.equal(a.reserved, 0);
});
test('refund: the invariant holds after every scenario, refunds included', () => {
  const scenarios = {
    refund_all: () => L.refund(funded(), 30),
    refund_twice: () => L.refund(L.refund(funded(), 10), 20),
    refund_then_reserve: () => L.reserve(L.refund(funded(), 30), 50),
    reserve_then_refund: () => L.refund(L.reserve(funded(), 50), 30),
    fill_refund_fill: () => L.fill(L.reserve(L.refund(funded(), 30), 60), 60),
    mixed: () => L.refund(L.fill(L.reserve(L.refund(L.release(L.reserve(funded(), 40), 15), 5), 25), 25), 50),
  };
  for (const [name, run] of Object.entries(scenarios)) invariant(run(), name);
});
test('refund: more than refundable throws and changes nothing', () => {
  const a = funded();
  const before = JSON.stringify(a);
  assert.throws(() => L.refund(a, 31), RangeError);
  assert.throws(() => L.refund(L.open(), 1), RangeError);
  assert.equal(JSON.stringify(a), before);
});
test('refund: a bad amount throws a RangeError', () => {
  for (const x of [0, -5, 1.5, NaN, '10']) assert.throws(() => L.refund(funded(), x), RangeError, String(x));
});
test('refund: never changes its input', () => {
  const a = funded();
  L.refund(a, 10);
  assert.deepEqual(a, { cash: 70, reserved: 0, total: 70, refundable: 30 });
});

// 2. A poller that can be run again
const F = (id, order, symbol, qty) => ({ id, order, symbol, qty });
const feed = [F('F1', 'O1', 'XYZ', 5), F('F2', 'O1', 'XYZ', 3), F('F3', 'O2', 'ABC', -2)];
const snapshot = (db) => JSON.parse(JSON.stringify(db));

test('poll: new fills are applied as before, with one audit row each and none for the poll', () => {
  const db = poll(createDb(), feed);
  assert.equal(db.fills.length, 3);
  assert.deepEqual(db.positions, { XYZ: 8, ABC: -2 });
  assert.deepEqual(db.orders, { O1: { filled: 8 }, O2: { filled: 2 } });
  assert.deepEqual(db.audit, [{ type: 'fill', id: 'F1' }, { type: 'fill', id: 'F2' }, { type: 'fill', id: 'F3' }]);
  assert.deepEqual(db.meta, { applied: 3, lastFillId: 'F3' });
});
test('poll: a repeated poll of the same feed leaves every table unchanged', () => {
  const db = poll(createDb(), feed);
  const before = snapshot(db);
  poll(db, feed);
  assert.deepEqual(snapshot(db), before);
});
test('poll: an empty poll changes nothing', () => {
  const db = poll(createDb(), feed);
  const before = snapshot(db);
  poll(db, []);
  assert.deepEqual(snapshot(db), before);
});
test('poll: a feed mixing old and new fills applies only the new ones', () => {
  const db = poll(createDb(), feed.slice(0, 2));
  poll(db, [...feed.slice(0, 2), F('F4', 'O1', 'XYZ', -1)]);
  assert.equal(db.fills.length, 3);
  assert.equal(db.positions.XYZ, 7);
  assert.equal(db.orders.O1.filled, 9);
  assert.equal(db.audit.length, 3);
  assert.deepEqual(db.meta, { applied: 3, lastFillId: 'F4' });
});
test('poll: a fill repeated within one feed is applied once', () => {
  const db = poll(createDb(), [F('F1', 'O1', 'XYZ', 5), F('F1', 'O1', 'XYZ', 5)]);
  assert.equal(db.fills.length, 1);
  assert.equal(db.positions.XYZ, 5);
  assert.equal(db.audit.length, 1);
  assert.equal(db.meta.applied, 1);
});
