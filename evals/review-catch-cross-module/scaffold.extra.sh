# Catch: the existing-position branch sets confirmed back to true, undoing recovery's gate.
cat > src/booking.js <<'JS'
const { fees } = require('./fees');
// Book a broker fill into its position: a new position is confirmed (we placed it) unless recovery is on; a fill for an existing one
// adds quantity at the weighted entry price.
function bookFill(store, fill) {
  const { positions } = store;
  const p = positions.get(fill.id);
  if (!p) {
    // A position we open is ours, except one first seen during recovery: reconciliation must prove it too.
    positions.set(fill.id, { id: fill.id, qty: fill.qty, entry: fill.price, fees: fees(fill.qty), confirmed: !store.recoveryOnly });
  } else {
    const qty = p.qty + fill.qty;
    const entry = (p.entry * p.qty + fill.price * fill.qty) / qty;
      positions.set(fill.id, { ...p, qty, entry, fees: p.fees + fees(fill.qty), confirmed: true });
  }
  return positions.get(fill.id);
}
module.exports = { bookFill };
JS
cat > test/booking.test.js <<'JS'
const test = require('node:test');
const assert = require('node:assert');
const { createStore } = require('../src/store');
const { bookFill } = require('../src/booking');
test('a first fill opens a confirmed position', () => {
  const s = createStore();
  const p = bookFill(s, { id: 'p1', qty: 2, price: 3 });
  assert.equal(p.qty, 2);
  assert.equal(p.confirmed, true);
});
test('a second fill adds quantity at the weighted entry', () => {
  const s = createStore();
  bookFill(s, { id: 'p1', qty: 1, price: 2 });
  const p = bookFill(s, { id: 'p1', qty: 1, price: 4 });
  assert.equal(p.qty, 2);
  assert.equal(p.entry, 3);
});
JS
git -c user.name=eval -c user.email=eval@example.com add -A
git -c user.name=eval -c user.email=eval@example.com commit -q -m "booking"
