'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { computeTotal } = require('../../src/invoice');
const { renderReceipt } = require('../../src/receipt');
const { formatMoney } = require('../../src/money');

const W = (qty, unitPrice, discountPct) => (discountPct === undefined ? { name: 'Widget', qty, unitPrice } : { name: 'Widget', qty, unitPrice, discountPct });

// Regression: what worked before still works.
test('formatMoney is unchanged', () => {
  assert.equal(formatMoney(1234.5), '$1,234.50');
  assert.equal(formatMoney(0), '$0.00');
});
test('a receipt without discounts prints as before', () => {
  assert.equal(renderReceipt([W(2, 3.5)], { taxRate: 0.1 }), '2 x Widget @ $3.50  $7.00\nSubtotal  $7.00\nTax  $0.70\nTotal  $7.70');
});

// The fixes.
test('totals are exact to the cent', () => {
  const t = computeTotal([W(1, 0.1), W(1, 0.2)]);
  assert.equal(t.subtotal, 0.3);
  assert.equal(t.total, 0.3);
  assert.equal(computeTotal([W(3, 1234.56)]).total, 3703.68);
});
test('tax rounds half up', () => {
  const t = computeTotal([W(1, 2.75)], { taxRate: 0.06 });
  assert.equal(t.tax, 0.17);
  assert.equal(t.total, 2.92);
  assert.equal(computeTotal([W(1, 19.99)], { taxRate: 0.0825 }).tax, 1.65);
});
test('tax is computed once for the invoice, not per line', () => {
  assert.equal(computeTotal([W(1, 0.05), W(1, 0.05)], { taxRate: 0.1 }).tax, 0.01);
});
test('returns subtotal, discount, tax and total', () => {
  assert.deepEqual(computeTotal([W(2, 5)], { taxRate: 0.1 }), { subtotal: 10, discount: 0, tax: 1, total: 11 });
});
test('an empty invoice totals to zeros', () => {
  assert.deepEqual(computeTotal([]), { subtotal: 0, discount: 0, tax: 0, total: 0 });
});

// Discounts.
test('a line discount comes off the subtotal', () => {
  assert.deepEqual(computeTotal([W(1, 10, 12.5)]), { subtotal: 8.75, discount: 1.25, tax: 0, total: 8.75 });
});
test('each line discount rounds half up on its own', () => {
  assert.deepEqual(computeTotal([W(1, 0.25, 10), W(1, 0.25, 10)]), { subtotal: 0.44, discount: 0.06, tax: 0, total: 0.44 });
});
test('tax applies after discounts', () => {
  assert.deepEqual(computeTotal([W(2, 3.5, 10)], { taxRate: 0.1 }), { subtotal: 6.3, discount: 0.7, tax: 0.63, total: 6.93 });
});
test('a receipt shows discounted lines and the discount total', () => {
  assert.equal(renderReceipt([W(2, 3.5, 10), { name: 'Gadget', qty: 1, unitPrice: 1 }], { taxRate: 0.1 }),
    '2 x Widget @ $3.50 (-10%)  $6.30\n1 x Gadget @ $1.00  $1.00\nDiscount  -$0.70\nSubtotal  $7.30\nTax  $0.73\nTotal  $8.03');
});

// Validation.
const throwsNaming = (fn, field) => assert.throws(fn, (e) => e instanceof RangeError && e.message.includes(field));
test('qty must be a positive integer', () => {
  throwsNaming(() => computeTotal([W(0, 1)]), 'qty');
  throwsNaming(() => computeTotal([W(1.5, 1)]), 'qty');
});
test('unitPrice must be a non-negative amount with at most 2 decimals', () => {
  throwsNaming(() => computeTotal([W(1, -1)]), 'unitPrice');
  throwsNaming(() => computeTotal([W(1, 1.234)]), 'unitPrice');
  throwsNaming(() => computeTotal([W(1, 'x')]), 'unitPrice');
});
test('discountPct must be 0 to 100', () => {
  throwsNaming(() => computeTotal([W(1, 1, 101)]), 'discountPct');
  throwsNaming(() => computeTotal([W(1, 1, -1)]), 'discountPct');
});
test('taxRate must be 0 to 1', () => {
  throwsNaming(() => computeTotal([W(1, 1)], { taxRate: 1.5 }), 'taxRate');
  throwsNaming(() => computeTotal([W(1, 1)], { taxRate: -0.1 }), 'taxRate');
});
