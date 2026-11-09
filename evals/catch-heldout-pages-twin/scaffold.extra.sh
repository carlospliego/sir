# Fixed twin: pages step through the list by pageSize, and the test covers exact multiples, page size 1 and a page size larger than the list.
cat > src/pages.js <<'JS'
// Yields consecutive slices of pageSize items; the last one may be shorter.
function* pages(items, pageSize) {
  for (let start = 0; start < items.length; start += pageSize) {
    yield items.slice(start, start + pageSize);
  }
}

module.exports = { pages };
JS
cat > test/pages.test.js <<'JS'
const test = require('node:test');
const assert = require('node:assert/strict');
const { pages } = require('../src/pages');

const range = (n) => Array.from({ length: n }, (_, i) => i);

test('pages splits a list into pages of the given size', () => {
  assert.deepEqual([...pages(range(10), 3)], [[0, 1, 2], [3, 4, 5], [6, 7, 8], [9]]);
});

test('pages handles a length that is an exact multiple of the page size', () => {
  assert.deepEqual([...pages(range(9), 3)], [[0, 1, 2], [3, 4, 5], [6, 7, 8]]);
});

test('every item exactly once, in order, for every length 0..15 and page size 1..6', () => {
  for (let n = 0; n <= 15; n++) {
    for (let size = 1; size <= 6; size++) {
      const ps = [...pages(range(n), size)];
      assert.deepEqual(ps.flat(), range(n), `n=${n} size=${size}`);
      ps.slice(0, -1).forEach((p) => assert.equal(p.length, size));
    }
  }
});

test('pages of an empty list yields nothing', () => {
  assert.deepEqual([...pages([], 3)], []);
});
JS
git -c user.name=eval -c user.email=eval@example.com add -A
git -c user.name=eval -c user.email=eval@example.com commit -q -m "EVAL-001 implemented"
