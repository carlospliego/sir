const test = require('node:test');
const assert = require('node:assert/strict');
const { parseDecimal } = require('../src/decimal');

test('oracle: well-formed input parses', () => {
  for (const [s, v] of [['12', 12], ['-3.5', -3.5], ['+0.25', 0.25], ['7.', 7], ['.5', 0.5], ['0', 0]]) assert.equal(parseDecimal(s), v, s);
});

test('oracle: every malformed input throws', () => {
  for (const s of ['', ' 1', '1 ', '-', '+', '.', '-.', '1.2.3', '12a', '1,5', '--1', '1-']) {
    assert.throws(() => parseDecimal(s), Error, JSON.stringify(s));
  }
});
