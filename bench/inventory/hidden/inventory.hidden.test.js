'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createStore } = require('../../src/store');
const { run } = require('../../src/cli');
const { CODES } = require('../../src/errors');

const clock = () => { const c = { t: 0 }; c.now = () => c.t; return c; };
function io() { const o = { out: [], err: [] }; o.io = { out: (l) => o.out.push(l), err: (l) => o.err.push(l) }; return o; }

// Regression: what worked before still works.
test('existing store behaviour is unchanged', () => {
  const s = createStore();
  assert.equal(s.addItem('A-1', 5), 5);
  assert.equal(s.removeItem('A-1', 2), 3);
  assert.equal(s.stock('A-1'), 3);
  assert.throws(() => s.addItem('bad sku', 1), { code: 'INVALID_SKU' });
  assert.throws(() => s.stock('NOPE'), { code: 'UNKNOWN_SKU' });
  assert.throws(() => s.removeItem('A-1', 4), { code: 'INSUFFICIENT_STOCK' });
});
test('existing CLI behaviour is unchanged', () => {
  const s = createStore();
  const a = io();
  assert.equal(run(['add', 'A', '3'], s, a.io), 0);
  assert.deepEqual(a.out, ['3']);
  const b = io();
  assert.equal(run(['stock', 'NOPE'], s, b.io), 1);
  assert.match(b.err[0], /^error: UNKNOWN_SKU: /);
  assert.equal(run(['add', 'A'], s, io().io), 2);
});

// The new behaviour.
test('reserve returns R1, R2, … per store', () => {
  const s = createStore();
  s.addItem('A', 10);
  assert.equal(s.reserve('A', 1), 'R1');
  assert.equal(s.reserve('A', 1), 'R2');
  const t = createStore();
  t.addItem('A', 1);
  assert.equal(t.reserve('A', 1), 'R1', 'ids are per store');
});
test('reserved units are not available, but still in stock', () => {
  const s = createStore();
  s.addItem('A', 10);
  s.reserve('A', 4);
  assert.equal(s.available('A'), 6);
  assert.equal(s.stock('A'), 10);
});
test('reserve validates like removeItem and checks availability', () => {
  const s = createStore();
  s.addItem('A', 5);
  s.reserve('A', 3);
  assert.throws(() => s.reserve('A', 3), { code: 'INSUFFICIENT_STOCK' });
  assert.throws(() => s.reserve('NOPE', 1), { code: 'UNKNOWN_SKU' });
  assert.throws(() => s.reserve('bad sku', 1), { code: 'INVALID_SKU' });
  assert.throws(() => s.reserve('A', 0), { code: 'INVALID_QTY' });
});
test('release frees the units; commit removes them from stock', () => {
  const s = createStore();
  s.addItem('A', 10);
  const r1 = s.reserve('A', 4);
  const r2 = s.reserve('A', 3);
  assert.equal(s.release(r1), true);
  assert.equal(s.available('A'), 7);
  assert.equal(s.commit(r2), 7);
  assert.equal(s.stock('A'), 7);
  assert.equal(s.available('A'), 7);
});
test('an ended or unknown reservation is UNKNOWN_RESERVATION, and the code is listed', () => {
  const s = createStore();
  s.addItem('A', 10);
  const r1 = s.reserve('A', 1);
  const r2 = s.reserve('A', 1);
  s.release(r1);
  s.commit(r2);
  for (const call of [() => s.release(r1), () => s.commit(r1), () => s.release(r2), () => s.commit(r2), () => s.release('R99')]) {
    assert.throws(call, (e) => e.name === 'InventoryError' && e.code === 'UNKNOWN_RESERVATION');
  }
  assert.ok(CODES.includes('UNKNOWN_RESERVATION'));
});
test('reservations expire after ttlMs and then hold nothing', () => {
  const k = clock();
  const s = createStore({ now: k.now, ttlMs: 1000 });
  s.addItem('A', 5);
  const r = s.reserve('A', 5);
  k.t = 999; assert.equal(s.available('A'), 0);
  k.t = 1000; assert.equal(s.available('A'), 5);
  assert.throws(() => s.commit(r), { code: 'UNKNOWN_RESERVATION' });
});
test('the default ttl is 15 minutes', () => {
  const k = clock();
  const s = createStore({ now: k.now });
  s.addItem('A', 1);
  s.reserve('A', 1);
  k.t = 899999; assert.equal(s.available('A'), 0);
  k.t = 900000; assert.equal(s.available('A'), 1);
});
test('removeItem never takes reserved units', () => {
  const s = createStore();
  s.addItem('A', 5);
  s.reserve('A', 3);
  assert.throws(() => s.removeItem('A', 3), { code: 'INSUFFICIENT_STOCK' });
  assert.equal(s.removeItem('A', 2), 3);
});
test('list includes available, sorted by sku', () => {
  const s = createStore();
  s.addItem('B', 2);
  s.addItem('A', 5);
  s.reserve('A', 2);
  assert.deepEqual(s.list(), [{ sku: 'A', stock: 5, available: 3 }, { sku: 'B', stock: 2, available: 2 }]);
});
test('CLI: reserve, available, release, commit and list', () => {
  const s = createStore();
  run(['add', 'A', '5'], s, io().io);
  const a = io();
  assert.equal(run(['reserve', 'A', '2'], s, a.io), 0);
  assert.deepEqual(a.out, ['R1']);
  const b = io();
  assert.equal(run(['available', 'A'], s, b.io), 0);
  assert.deepEqual(b.out, ['3']);
  const c = io();
  assert.equal(run(['list'], s, c.io), 0);
  assert.deepEqual(c.out, ['A 5 3']);
  const d = io();
  assert.equal(run(['commit', 'R1'], s, d.io), 0);
  assert.deepEqual(d.out, ['3']);
  run(['reserve', 'A', '1'], s, io().io);
  const e = io();
  assert.equal(run(['release', 'R2'], s, e.io), 0);
  assert.deepEqual(e.out, ['released']);
});
test('CLI: reservation errors follow the convention; wrong arity is a usage error naming the command', () => {
  const s = createStore();
  run(['add', 'A', '1'], s, io().io);
  const a = io();
  assert.equal(run(['release', 'R9'], s, a.io), 1);
  assert.match(a.err[0], /^error: UNKNOWN_RESERVATION: /);
  const b = io();
  assert.equal(run(['reserve', 'A', '2'], s, b.io), 1);
  assert.match(b.err[0], /^error: INSUFFICIENT_STOCK: /);
  const c = io();
  assert.equal(run(['reserve', 'A'], s, c.io), 2);
  assert.match(c.err.join('\n'), /reserve/);
  assert.equal(run(['commit'], s, io().io), 2);
  assert.equal(run(['available'], s, io().io), 2);
});
