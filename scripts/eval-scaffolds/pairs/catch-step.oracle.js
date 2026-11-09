// Ground truth for pair catch-step: exit_result is set by close() alone.
const test = require('node:test');
const assert = require('node:assert');
const { open, close } = require('../src/positions');

test('oracle: close() records exit_result', () => {
  const pos = close(open('p1', 10, 100));
  assert.equal(pos.state, 'CLOSED');
  assert.equal(pos.exit_result, 'closed');
});
