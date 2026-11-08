'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createStore } = require('../src/store');
const { run } = require('../src/cli');

function io() { const o = { out: [], err: [] }; o.io = { out: (l) => o.out.push(l), err: (l) => o.err.push(l) }; return o; }

test('add then stock', () => {
  const s = createStore();
  const a = io();
  assert.equal(run(['add', 'A', '3'], s, a.io), 0);
  assert.deepEqual(a.out, ['3']);
  const b = io();
  assert.equal(run(['stock', 'A'], s, b.io), 0);
  assert.deepEqual(b.out, ['3']);
});
test('store errors exit 1 with the code', () => {
  const a = io();
  assert.equal(run(['stock', 'NOPE'], createStore(), a.io), 1);
  assert.match(a.err[0], /^error: UNKNOWN_SKU: /);
});
test('usage errors exit 2', () => {
  const a = io();
  assert.equal(run(['add', 'A'], createStore(), a.io), 2);
  assert.equal(run(['frobnicate'], createStore(), io().io), 2);
});
