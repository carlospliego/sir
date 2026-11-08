'use strict';
// Every failure the store reports is an InventoryError with a stable code; the CLI prints the code.
class InventoryError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'InventoryError';
    this.code = code;
  }
}
const CODES = ['INVALID_SKU', 'INVALID_QTY', 'UNKNOWN_SKU', 'INSUFFICIENT_STOCK'];
module.exports = { InventoryError, CODES };
