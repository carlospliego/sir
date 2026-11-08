'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { parseDuration, formatDuration } = require('../../src/duration');

test('parses the brief examples', () => {
  assert.equal(parseDuration('1h30m'), 5400);
  assert.equal(parseDuration('45s'), 45);
  assert.equal(parseDuration('2d 3h'), 183600);
  assert.equal(parseDuration('0s'), 0);
});
test('parses every unit together', () => assert.equal(parseDuration('1d2h3m4s'), 93784));
test('allows leading zeros', () => assert.equal(parseDuration('05m'), 300));
test('ignores leading and trailing whitespace', () => assert.equal(parseDuration('  1m  '), 60));
test('allows spaces between components', () => assert.equal(parseDuration('1h 30m 5s'), 5405));
for (const bad of ['', '   ', '1x', '30m1h', '1h1h', 'h', '10', '1 h', '-1s', '1.5h', '1h,30m']) {
  test(`rejects ${JSON.stringify(bad)} with a SyntaxError naming the input`, () => {
    assert.throws(() => parseDuration(bad), (e) => e instanceof SyntaxError && e.message.includes(`"${bad}"`));
  });
}
test('a non-string is a TypeError', () => {
  assert.throws(() => parseDuration(42), TypeError);
  assert.throws(() => parseDuration(null), TypeError);
});
test('formats the brief examples', () => {
  assert.equal(formatDuration(5400), '1h30m');
  assert.equal(formatDuration(90061), '1d1h1m1s');
  assert.equal(formatDuration(60), '1m');
  assert.equal(formatDuration(86400), '1d');
  assert.equal(formatDuration(0), '0s');
});
test('formatting rejects negative, fractional, NaN and non-number input with a RangeError', () => {
  for (const bad of [-1, 1.5, NaN, '60']) assert.throws(() => formatDuration(bad), RangeError, String(bad));
});
test('parse(format(n)) round-trips', () => {
  for (let n = 0; n < 300000; n += 997) assert.equal(parseDuration(formatDuration(n)), n, String(n));
  for (const n of [1, 59, 61, 3599, 3601, 86399, 86401]) assert.equal(parseDuration(formatDuration(n)), n, String(n));
});
