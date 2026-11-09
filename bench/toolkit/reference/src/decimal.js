'use strict';
// A decimal string to a number; anything malformed throws.
function parseDecimal(s) {
  if (typeof s !== 'string') throw new Error(`parseDecimal: expected a string, got ${typeof s}`);
  if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(s)) throw new Error(`parseDecimal: malformed decimal ${JSON.stringify(s)}`);
  return Number(s);
}

module.exports = { parseDecimal };
