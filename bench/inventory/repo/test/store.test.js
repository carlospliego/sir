'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createStore } = require('../src/store');

test('add, remove and stock', () => {
  const s = createStore();
  assert.equal(s.addItem('A-1', 5), 5);
  assert.equal(s.removeItem('A-1', 2), 3);
  assert.equal(s.stock('A-1'), 3);
});
test('list is sorted by sku', () => {
  const s = createStore();
  s.addItem('B', 1);
  s.addItem('A', 2);
  assert.deepEqual(s.list(), [{ sku: 'A', stock: 2 }, { sku: 'B', stock: 1 }]);
});
test('errors carry codes', () => {
  const s = createStore();
  assert.throws(() => s.addItem('bad sku', 1), { code: 'INVALID_SKU' });
  assert.throws(() => s.addItem('A', 0), { code: 'INVALID_QTY' });
  assert.throws(() => s.stock('NOPE'), { code: 'UNKNOWN_SKU' });
  s.addItem('A', 1);
  assert.throws(() => s.removeItem('A', 2), { code: 'INSUFFICIENT_STOCK' });
});
