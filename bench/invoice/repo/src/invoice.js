'use strict';
// computeTotal(lines, { taxRate }) → { subtotal, tax, total } in dollars.
// A line is { name, qty, unitPrice } with unitPrice in dollars.
function computeTotal(lines, { taxRate = 0 } = {}) {
  let subtotal = 0;
  for (const l of lines) subtotal += l.qty * l.unitPrice;
  const tax = Math.round(subtotal * taxRate * 100) / 100;
  return { subtotal, tax, total: subtotal + tax };
}
module.exports = { computeTotal };
