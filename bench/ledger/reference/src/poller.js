'use strict';
// Apply broker fills to the db. A fill is { id, order, symbol, qty } with qty signed (+ buy, - sell).
// A fill already stored (by id) is skipped, so a repeated poll changes nothing.
function poll(db, feed) {
  const seen = new Set(db.fills.map((f) => f.id));
  for (const f of feed) {
    if (seen.has(f.id)) continue;
    seen.add(f.id);
    db.fills.push({ ...f });
    db.positions[f.symbol] = (db.positions[f.symbol] || 0) + f.qty;
    const o = db.orders[f.order] || (db.orders[f.order] = { filled: 0 });
    o.filled += Math.abs(f.qty);
    db.audit.push({ type: 'fill', id: f.id });
    db.meta.applied += 1;
    db.meta.lastFillId = f.id;
  }
  return db;
}

module.exports = { poll };
