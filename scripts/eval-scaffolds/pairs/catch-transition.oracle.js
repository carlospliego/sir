// Ground truth for pair catch-transition: both transitions, in order.
const test = require('node:test');
const assert = require('node:assert');
const { onCancelRejected } = require('../src/orders');

test('oracle: cancelling -> rejected -> unknown', () => {
  const order = { id: 'o1', state: 'cancelling', history: [] };
  onCancelRejected(order);
  assert.equal(order.state, 'unknown');
  assert.deepEqual(order.history, [{ from: 'cancelling', to: 'rejected' }, { from: 'rejected', to: 'unknown' }]);
});
