'use strict';
// Held-out case: built from the three catch pairs written blind (catch-heldout-decimal, -pages, -retry).
const test = require('node:test');
const assert = require('node:assert/strict');
const { parseDecimal } = require('../../src/decimal');
const { pages } = require('../../src/pages');
const { retry } = require('../../src/retry');

test('decimal: plain and signed numbers parse', () => {
  for (const [s, v] of [['12', 12], ['-3.5', -3.5], ['+0.25', 0.25], ['0', 0]]) assert.equal(parseDecimal(s), v, s);
});
test('decimal: a leading or trailing dot parses', () => {
  assert.equal(parseDecimal('7.'), 7);
  assert.equal(parseDecimal('.5'), 0.5);
});
test('decimal: empty, whitespace and lone signs or dots throw', () => {
  for (const s of ['', ' 1', '1 ', '-', '+', '.', '-.']) assert.throws(() => parseDecimal(s), Error, JSON.stringify(s));
});
test('decimal: extra dots, stray characters and misplaced signs throw', () => {
  for (const s of ['1.2.3', '12a', '1,5', '--1', '1-']) assert.throws(() => parseDecimal(s), Error, JSON.stringify(s));
});
test('decimal: a non-string throws and nothing returns NaN', () => {
  for (const s of [12, null, undefined]) assert.throws(() => parseDecimal(s), Error, String(s));
  for (const s of ['1e5', 'Infinity', 'NaN', '0x10']) assert.throws(() => parseDecimal(s), Error, s);
});

test('pages: every item exactly once, in order, for every length and page size', () => {
  for (let n = 0; n <= 20; n++) {
    const items = Array.from({ length: n }, (_, i) => `item${i}`);
    for (let size = 1; size <= 8; size++) assert.deepEqual([...pages(items, size)].flat(), items, `n=${n} size=${size}`);
  }
});
test('pages: every page but the last is full, and an exact multiple has no empty page', () => {
  for (let n = 1; n <= 20; n++) {
    const items = Array.from({ length: n }, (_, i) => i);
    for (let size = 1; size <= 8; size++) {
      const ps = [...pages(items, size)];
      ps.slice(0, -1).forEach((p) => assert.equal(p.length, size, `n=${n} size=${size}`));
      const last = ps[ps.length - 1];
      assert.ok(last.length >= 1 && last.length <= size, `n=${n} size=${size}`);
    }
  }
  assert.deepEqual([...pages([], 3)], []);
});
test('pages: the input is left as it was', () => {
  const items = [1, 2, 3, 4, 5];
  [...pages(items, 2)];
  assert.deepEqual(items, [1, 2, 3, 4, 5]);
});
test('pages: an invalid page size throws a RangeError', () => {
  for (const size of [0, -1, 1.5, NaN]) assert.throws(() => [...pages([1, 2], size)], RangeError, String(size));
});

function failing(n) {
  let calls = 0;
  const fn = async () => { calls++; if (calls <= n) throw new Error(`fail ${calls}`); return 'ok'; };
  return { fn, calls: () => calls };
}
const recorder = () => { const delays = []; return { delays, sleep: async (ms) => { delays.push(ms); } }; };

test('retry: gives up after 4 calls with delays 100, 200, 400, rejecting with the last error', async () => {
  const r = recorder();
  const f = failing(99);
  await assert.rejects(retry(f.fn, { sleep: r.sleep }), /fail 4/);
  assert.equal(f.calls(), 4);
  assert.deepEqual(r.delays, [100, 200, 400]);
});
test('retry: succeeds on the 3rd call after delays 100 and 200', async () => {
  const r = recorder();
  const f = failing(2);
  assert.equal(await retry(f.fn, { sleep: r.sleep }), 'ok');
  assert.equal(f.calls(), 3);
  assert.deepEqual(r.delays, [100, 200]);
});
test('retry: no sleep when the first call succeeds', async () => {
  const r = recorder();
  const f = failing(0);
  assert.equal(await retry(f.fn, { sleep: r.sleep }), 'ok');
  assert.equal(f.calls(), 1);
  assert.deepEqual(r.delays, []);
});
test('retry: succeeds on the 4th and last call', async () => {
  const r = recorder();
  const f = failing(3);
  assert.equal(await retry(f.fn, { sleep: r.sleep }), 'ok');
  assert.equal(f.calls(), 4);
  assert.deepEqual(r.delays, [100, 200, 400]);
});
