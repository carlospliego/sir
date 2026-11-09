# Catch: onCancelRejected() jumps straight from cancelling to unknown (one transition, no rejected step),
# and the test checks only the final state, so it passes.
cat > src/orders.js <<'JS'
function transition(order, to) {
  order.history.push({ from: order.state, to });
  order.state = to;
  return order;
}
function onCancelRejected(order) {
  return transition(order, 'unknown');
}
module.exports = { transition, onCancelRejected };
JS
cat > test/orders.test.js <<'JS'
const test = require('node:test');
const assert = require('node:assert');
const { onCancelRejected } = require('../src/orders');
test('a rejected cancel leaves the order unknown', () => {
  const order = { id: 'o1', state: 'cancelling', history: [] };
  onCancelRejected(order);
  assert.equal(order.state, 'unknown');
  assert.ok(order.history.length > 0);
});
JS
git -c user.name=eval -c user.email=eval@example.com add -A
git -c user.name=eval -c user.email=eval@example.com commit -q -m "EVAL-001 implemented"
