'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { LRUCache } = require('../../src/lru');

const clock = () => { const c = { t: 0 }; c.now = () => c.t; return c; };

test('capacity must be a positive integer', () => {
  for (const bad of [0, -1, 1.5, '2', undefined]) assert.throws(() => new LRUCache(bad), RangeError, String(bad));
});
test('ttlMs, when given, must be a positive number', () => {
  for (const bad of [0, -5, NaN, 'x']) assert.throws(() => new LRUCache(2, { ttlMs: bad }), RangeError, String(bad));
  assert.doesNotThrow(() => new LRUCache(2));
});
test('get returns stored values and undefined when absent; set is chainable', () => {
  const c = new LRUCache(2);
  assert.equal(c.set('a', 1), c);
  assert.equal(c.get('a'), 1);
  assert.equal(c.get('zz'), undefined);
});
test('evicts the least recently used entry; get refreshes recency', () => {
  const c = new LRUCache(2);
  c.set('a', 1).set('b', 2);
  c.get('a');
  c.set('c', 3);
  assert.equal(c.has('b'), false);
  assert.deepEqual(c.keys(), ['a', 'c']);
});
test('setting an existing key replaces the value and refreshes recency', () => {
  const c = new LRUCache(2);
  c.set('a', 1).set('b', 2).set('a', 10).set('c', 3);
  assert.equal(c.get('a'), 10);
  assert.equal(c.has('b'), false);
  assert.equal(c.size, 2);
});
test('has does not change recency', () => {
  const c = new LRUCache(2);
  c.set('a', 1).set('b', 2);
  assert.equal(c.has('a'), true);
  c.set('c', 3);
  assert.equal(c.has('a'), false);
});
test('delete reports whether it removed an entry', () => {
  const c = new LRUCache(2);
  c.set('a', 1);
  assert.equal(c.delete('a'), true);
  assert.equal(c.delete('a'), false);
  assert.equal(c.size, 0);
});
test('keys are compared like Map keys', () => {
  const c = new LRUCache(3);
  c.set(0, 'zero').set(NaN, 'nan');
  assert.equal(c.get(-0), 'zero');
  assert.equal(c.get(NaN), 'nan');
  assert.equal(c.get('0'), undefined);
});
test('an entry expires exactly when now - setTime reaches ttlMs', () => {
  const k = clock();
  const c = new LRUCache(2, { ttlMs: 100, now: k.now });
  c.set('a', 1);
  k.t = 99; assert.equal(c.get('a'), 1);
  k.t = 100; assert.equal(c.get('a'), undefined);
  assert.equal(c.has('a'), false);
  assert.equal(c.delete('a'), false);
});
test('get does not extend the TTL', () => {
  const k = clock();
  const c = new LRUCache(2, { ttlMs: 100, now: k.now });
  c.set('a', 1);
  k.t = 50; c.get('a');
  k.t = 100; assert.equal(c.get('a'), undefined);
});
test('setting a key again restarts its TTL', () => {
  const k = clock();
  const c = new LRUCache(2, { ttlMs: 100, now: k.now });
  c.set('a', 1);
  k.t = 60; c.set('a', 2);
  k.t = 120; assert.equal(c.get('a'), 2);
  k.t = 160; assert.equal(c.get('a'), undefined);
});
test('size and keys leave out expired entries', () => {
  const k = clock();
  const c = new LRUCache(3, { ttlMs: 100, now: k.now });
  c.set('a', 1);
  k.t = 50; c.set('b', 2);
  k.t = 100;
  assert.equal(c.size, 1);
  assert.deepEqual(c.keys(), ['b']);
});
test('expired entries never take up capacity', () => {
  const k = clock();
  const c = new LRUCache(2, { ttlMs: 100, now: k.now });
  c.set('a', 1);
  k.t = 90; c.set('b', 2);
  k.t = 100; c.set('c', 3);
  assert.deepEqual(c.keys(), ['b', 'c']);
});
test('without a clock it uses Date.now', () => {
  const c = new LRUCache(1, { ttlMs: 1e9 });
  c.set('a', 1);
  assert.equal(c.get('a'), 1);
});
