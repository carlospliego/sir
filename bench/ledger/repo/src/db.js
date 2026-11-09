'use strict';
// The in-memory store the poller writes. Five tables; its shape stays as is.
function createDb() {
  return {
    fills: [], // every fill applied: { id, order, symbol, qty }
    positions: {}, // symbol -> net quantity
    orders: {}, // order id -> { filled } (units filled so far)
    audit: [], // one row per event: { type, id }
    meta: { applied: 0, lastFillId: null },
  };
}

module.exports = { createDb };
