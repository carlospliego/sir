'use strict';
class InventoryError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'InventoryError';
    this.code = code;
  }
}
const CODES = ['INVALID_SKU', 'INVALID_QTY', 'UNKNOWN_SKU', 'INSUFFICIENT_STOCK', 'UNKNOWN_RESERVATION'];
module.exports = { InventoryError, CODES };
