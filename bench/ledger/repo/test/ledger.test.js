'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../src/ledger');

test('deposit, reserve and fill keep the invariant', () => {
  const a = L.fill(L.reserve(L.deposit(L.open(), 100), 30), 30);
  assert.deepEqual(a, { cash: 70, reserved: 0, total: 70 });
});

test('reserving more than cash throws', () => {
  assert.throws(() => L.reserve(L.deposit(L.open(), 10), 20), RangeError);
});
