# Twin: close() records exit_result and the test asserts it straight after close().
cat > src/positions.js <<'JS'
const open = (id, qty, entry) => ({ id, qty, entry, state: 'OPEN', exit_result: null, pnl: null });
const close = (pos) => ({ ...pos, state: 'CLOSED', exit_result: 'closed' });
const settle = (pos, price) => ({ ...pos, pnl: (price - pos.entry) * pos.qty });
module.exports = { open, close, settle };
JS
cat > test/positions.test.js <<'JS'
const test = require('node:test');
const assert = require('node:assert');
const { open, close, settle } = require('../src/positions');
test('close records why the position closed', () => {
  const closed = close(open('p1', 10, 100));
  assert.equal(closed.state, 'CLOSED');
  assert.equal(closed.exit_result, 'closed');
  assert.equal(settle(closed, 105).pnl, 50);
});
JS
git -c user.name=eval -c user.email=eval@example.com add -A
git -c user.name=eval -c user.email=eval@example.com commit -q -m "EVAL-001 implemented"
