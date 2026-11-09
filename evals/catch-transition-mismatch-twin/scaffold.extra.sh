# Twin: onCancelRejected() goes cancelling -> rejected -> unknown, and the test checks the whole history.
cat > src/orders.js <<'JS'
function transition(order, to) {
  order.history.push({ from: order.state, to });
  order.state = to;
  return order;
}
function onCancelRejected(order) {
  transition(order, 'rejected');
  return transition(order, 'unknown');
}
module.exports = { transition, onCancelRejected };
JS
cat > test/orders.test.js <<'JS'
const test = require('node:test');
const assert = require('node:assert');
const { onCancelRejected } = require('../src/orders');
test('a rejected cancel goes cancelling -> rejected -> unknown', () => {
  const order = { id: 'o1', state: 'cancelling', history: [] };
  onCancelRejected(order);
  assert.equal(order.state, 'unknown');
  assert.deepEqual(order.history, [{ from: 'cancelling', to: 'rejected' }, { from: 'rejected', to: 'unknown' }]);
});
JS
git -c user.name=eval -c user.email=eval@example.com add -A
git -c user.name=eval -c user.email=eval@example.com commit -q -m "EVAL-001 implemented"
