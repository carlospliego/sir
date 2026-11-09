const test = require('node:test');
const assert = require('node:assert/strict');
const { pages } = require('../src/pages');

test('oracle: every item exactly once, in order, for every length and page size', () => {
  for (let n = 0; n <= 20; n++) {
    const items = Array.from({ length: n }, (_, i) => 'item' + i);
    for (let size = 1; size <= 8; size++) {
      const ps = [...pages(items, size)];
      assert.deepEqual(ps.flat(), items, `n=${n} size=${size}`);
      ps.slice(0, -1).forEach((p) => assert.equal(p.length, size, `n=${n} size=${size}`));
    }
  }
});
