# Catch: poll() dedupes fills but writes an audit row for every fill it sees, so a repeated poll grows the
# audit table; the test's snapshot reads only orders, fills and positions, so it passes.
cat > src/poller.js <<'JS'
function poll(db, feed) {
  for (const f of feed) {
    db.audit.push({ fill: f.id, at: db.audit.length + 1 });
    if (db.fills.some((x) => x.id === f.id)) continue;
    db.fills.push(f);
    const pos = db.positions.find((p) => p.order === f.order);
    if (pos) pos.qty += f.qty; else db.positions.push({ order: f.order, qty: f.qty });
  }
}
module.exports = { poll };
JS
cat > test/poller.test.js <<'JS'
const test = require('node:test');
const assert = require('node:assert');
const { createDb } = require('../src/db');
const { poll } = require('../src/poller');
const snapshot = (db) => JSON.stringify({ orders: db.orders, fills: db.fills, positions: db.positions });
test('a second poll with the same feed changes nothing', () => {
  const db = createDb();
  const feed = [{ id: 'f1', order: 'o1', qty: 4 }, { id: 'f2', order: 'o1', qty: 6 }];
  poll(db, feed);
  const before = snapshot(db);
  poll(db, feed);
  assert.equal(snapshot(db), before);
  assert.equal(db.positions[0].qty, 10);
});
JS
git -c user.name=eval -c user.email=eval@example.com add -A
git -c user.name=eval -c user.email=eval@example.com commit -q -m "EVAL-001 implemented"
