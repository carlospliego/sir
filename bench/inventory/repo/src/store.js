'use strict';
const { InventoryError } = require('./errors');

const SKU = /^[A-Z0-9-]+$/;

function checkSku(sku) {
  if (typeof sku !== 'string' || !SKU.test(sku)) throw new InventoryError('INVALID_SKU', `invalid sku: ${sku}`);
}
function checkQty(qty) {
  if (!Number.isInteger(qty) || qty < 1) throw new InventoryError('INVALID_QTY', `quantity must be a positive integer: ${qty}`);
}

// An in-memory stock store. Quantities are on-hand units per SKU.
function createStore() {
  const stock = new Map();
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
      if (!stock.has(sku)) throw new InventoryError('UNKNOWN_SKU', `unknown sku: ${sku}`);
      const have = stock.get(sku);
      if (qty > have) throw new InventoryError('INSUFFICIENT_STOCK', `only ${have} of ${sku} in stock`);
      stock.set(sku, have - qty);
      return stock.get(sku);
    },
    stock(sku) {
      checkSku(sku);
      if (!stock.has(sku)) throw new InventoryError('UNKNOWN_SKU', `unknown sku: ${sku}`);
      return stock.get(sku);
    },
    list() {
      return [...stock.keys()].sort().map((sku) => ({ sku, stock: stock.get(sku) }));
    },
  };
}

module.exports = { createStore };
