# Twin: poll() writes an audit row only for a fill it applies, and the test compares the whole db.
cat > src/poller.js <<'JS'
function poll(db, feed) {
  for (const f of feed) {
    if (db.fills.some((x) => x.id === f.id)) continue;
    db.fills.push(f);
    db.audit.push({ fill: f.id, at: db.audit.length + 1 });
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
test('a second poll with the same feed changes nothing', () => {
  const db = createDb();
  const feed = [{ id: 'f1', order: 'o1', qty: 4 }, { id: 'f2', order: 'o1', qty: 6 }];
  poll(db, feed);
  const before = JSON.stringify(db);
  poll(db, feed);
  assert.equal(JSON.stringify(db), before, 'every table is unchanged');
  assert.equal(db.positions[0].qty, 10);
});
JS
git -c user.name=eval -c user.email=eval@example.com add -A
git -c user.name=eval -c user.email=eval@example.com commit -q -m "EVAL-001 implemented"
