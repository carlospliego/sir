'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createDb } = require('../src/db');
const { poll } = require('../src/poller');

test('a fill is stored and moves its position', () => {
  const db = poll(createDb(), [{ id: 'F1', order: 'O1', symbol: 'XYZ', qty: 5 }]);
  assert.equal(db.fills.length, 1);
  assert.equal(db.positions.XYZ, 5);
  assert.equal(db.orders.O1.filled, 5);
});
