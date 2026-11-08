'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { computeTotal } = require('../src/invoice');
const { renderReceipt } = require('../src/receipt');
const { formatMoney } = require('../src/money');

test('totals a simple invoice', () => {
  assert.deepEqual(computeTotal([{ name: 'Widget', qty: 2, unitPrice: 5 }], { taxRate: 0.1 }), { subtotal: 10, tax: 1, total: 11 });
});
test('formats money with thousands separators', () => {
  assert.equal(formatMoney(1234.5), '$1,234.50');
});
test('renders a receipt', () => {
  assert.equal(renderReceipt([{ name: 'Widget', qty: 2, unitPrice: 3.5 }], { taxRate: 0.1 }),
    '2 x Widget @ $3.50  $7.00\nSubtotal  $7.00\nTax  $0.70\nTotal  $7.70');
});
