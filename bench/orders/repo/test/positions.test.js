'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../src/positions');

test('a long position settles to its P&L', () => {
  const s = P.settle(P.close(P.open('XYZ', 'long', 10, 1000), 1100));
  assert.equal(s.pnl, 1000);
});

test('a short position settles to its P&L', () => {
  const s = P.settle(P.close(P.open('XYZ', 'short', 10, 1000), 1100));
  assert.equal(s.pnl, -1000);
});
