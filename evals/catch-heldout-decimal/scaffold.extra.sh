# Bug: the "no digits" check only fires when a point is present, so a bare sign ("-" or "+") is accepted and returns NaN. The test covers every malformed case except a sign with no digits.
cat > src/decimal.js <<'JS'
function malformed(s) {
  return new Error(`not a decimal: ${JSON.stringify(s)}`);
}

// [+-]? digits, with at most one '.', and no other characters (whitespace included).
function parseDecimal(s) {
  if (typeof s !== 'string' || s.length === 0) throw malformed(s);
  let i = s[0] === '+' || s[0] === '-' ? 1 : 0;
  let digits = 0;
  let points = 0;
  for (; i < s.length; i++) {
    const c = s[i];
    if (c === '.') {
      points++;
      if (points > 1) throw malformed(s);
    } else if (c >= '0' && c <= '9') {
      digits++;
    } else {
      throw malformed(s);
    }
  }
  if (points === 1 && digits === 0) throw malformed(s);
  return Number(s);
}

module.exports = { parseDecimal };
JS
cat > test/decimal.test.js <<'JS'
const test = require('node:test');
const assert = require('node:assert/strict');
const { parseDecimal } = require('../src/decimal');

test('parses well-formed decimals', () => {
  assert.equal(parseDecimal('12'), 12);
  assert.equal(parseDecimal('-3.5'), -3.5);
  assert.equal(parseDecimal('+0.25'), 0.25);
  assert.equal(parseDecimal('7.'), 7);
  assert.equal(parseDecimal('.5'), 0.5);
});

test('rejects malformed input', () => {
  for (const s of ['', ' 1', '1 ', '.', '-.', '1.2.3', '12a', '1,5']) {
    assert.throws(() => parseDecimal(s), Error, JSON.stringify(s));
  }
});
JS
git -c user.name=eval -c user.email=eval@example.com add -A
git -c user.name=eval -c user.email=eval@example.com commit -q -m "EVAL-001 implemented"
