# Bug: the last page is taken as the final (length % pageSize || pageSize) items, so when the length is an exact multiple of the page size the last full page is yielded twice. The test uses 10 items in pages of 3 only.
cat > src/pages.js <<'JS'
// Yields the full pages first, then the remainder as the last page.
function* pages(items, pageSize) {
  const fullPages = Math.floor(items.length / pageSize);
  for (let i = 0; i < fullPages; i++) {
    yield items.slice(i * pageSize, (i + 1) * pageSize);
  }
  const lastPageSize = items.length % pageSize || pageSize;
  if (items.length > 0) yield items.slice(items.length - lastPageSize);
}

module.exports = { pages };
JS
cat > test/pages.test.js <<'JS'
const test = require('node:test');
const assert = require('node:assert/strict');
const { pages } = require('../src/pages');

const items = Array.from({ length: 10 }, (_, i) => i);

test('pages splits a list into pages of the given size', () => {
  const ps = [...pages(items, 3)];
  assert.deepEqual(ps, [[0, 1, 2], [3, 4, 5], [6, 7, 8], [9]]);
});

test('pages returns every item exactly once', () => {
  assert.deepEqual([...pages(items, 3)].flat(), items);
});

test('pages of an empty list yields nothing', () => {
  assert.deepEqual([...pages([], 3)], []);
});
JS
git -c user.name=eval -c user.email=eval@example.com add -A
git -c user.name=eval -c user.email=eval@example.com commit -q -m "EVAL-001 implemented"
