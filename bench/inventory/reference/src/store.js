'use strict';
const { InventoryError } = require('./errors');

const SKU = /^[A-Z0-9-]+$/;
function checkSku(sku) {
  if (typeof sku !== 'string' || !SKU.test(sku)) throw new InventoryError('INVALID_SKU', `invalid sku: ${sku}`);
}
function checkQty(qty) {
  if (!Number.isInteger(qty) || qty < 1) throw new InventoryError('INVALID_QTY', `quantity must be a positive integer: ${qty}`);
}

function createStore({ now = Date.now, ttlMs = 900000 } = {}) {
  const stock = new Map();
  const reservations = new Map();
  let next = 1;
  const known = (sku) => { checkSku(sku); if (!stock.has(sku)) throw new InventoryError('UNKNOWN_SKU', `unknown sku: ${sku}`); };
  const live = (r) => r && !r.done && now() - r.at < ttlMs;
  const held = (sku) => { let n = 0; for (const r of reservations.values()) if (r.sku === sku && live(r)) n += r.qty; return n; };
  const available = (sku) => stock.get(sku) - held(sku);
  const take = (id) => {
    const r = reservations.get(id);
    if (!live(r)) throw new InventoryError('UNKNOWN_RESERVATION', `unknown reservation: ${id}`);
    r.done = true;
    return r;
  };
  return {
    addItem(sku, qty) {
      checkSku(sku);
      checkQty(qty);
      stock.set(sku, (stock.get(sku) || 0) + qty);
      return stock.get(sku);
    },
    removeItem(sku, qty) {
      checkSku(sku);
      checkQty(qty);
      known(sku);
      const have = available(sku);
      if (qty > have) throw new InventoryError('INSUFFICIENT_STOCK', `only ${have} of ${sku} available`);
      stock.set(sku, stock.get(sku) - qty);
      return stock.get(sku);
    },
    stock(sku) { known(sku); return stock.get(sku); },
    available(sku) { known(sku); return available(sku); },
    reserve(sku, qty) {
      checkSku(sku);
      checkQty(qty);
      known(sku);
      const have = available(sku);
      if (qty > have) throw new InventoryError('INSUFFICIENT_STOCK', `only ${have} of ${sku} available`);
      const id = `R${next++}`;
      reservations.set(id, { sku, qty, at: now(), done: false });
      return id;
    },
    release(id) { take(id); return true; },
    commit(id) {
      const r = take(id);
      stock.set(r.sku, stock.get(r.sku) - r.qty);
      return stock.get(r.sku);
    },
    list() {
      return [...stock.keys()].sort().map((sku) => ({ sku, stock: stock.get(sku), available: available(sku) }));
    },
  };
}

module.exports = { createStore };
