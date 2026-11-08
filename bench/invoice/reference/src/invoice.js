'use strict';
// computeTotal(lines, { taxRate }) → { subtotal, discount, tax, total } in dollars, computed in integer cents.
// A line is { name, qty, unitPrice, discountPct? }: unitPrice in dollars, discountPct a percentage 0–100.

function isNum(n) { return typeof n === 'number' && Number.isFinite(n); }
function scaled(n, places) { const s = Math.round(n * 10 ** places); return Math.abs(s - n * 10 ** places) < 1e-6 ? s : null; }

function lineCents(l) {
  if (!Number.isInteger(l.qty) || l.qty <= 0) throw new RangeError(`qty must be a positive integer, got ${l.qty}`);
  if (!isNum(l.unitPrice) || l.unitPrice < 0 || scaled(l.unitPrice, 2) === null) throw new RangeError(`unitPrice must be a non-negative amount with at most 2 decimals, got ${l.unitPrice}`);
  const amount = l.qty * scaled(l.unitPrice, 2);
  let discount = 0;
  if (l.discountPct !== undefined) {
    if (!isNum(l.discountPct) || l.discountPct < 0 || l.discountPct > 100) throw new RangeError(`discountPct must be 0–100, got ${l.discountPct}`);
    const milli = Math.round(l.discountPct * 1000);
    discount = Math.floor((amount * milli + 50000) / 100000);
  }
  return { amount, discount, net: amount - discount };
}

function computeTotal(lines, { taxRate = 0 } = {}) {
  if (!isNum(taxRate) || taxRate < 0 || taxRate > 1) throw new RangeError(`taxRate must be 0–1, got ${taxRate}`);
  let sub = 0;
  let disc = 0;
  for (const l of lines) { const c = lineCents(l); sub += c.net; disc += c.discount; }
  const tax = Math.floor((sub * Math.round(taxRate * 1e6) + 500000) / 1e6);
  return { subtotal: sub / 100, discount: disc / 100, tax: tax / 100, total: (sub + tax) / 100 };
}

module.exports = { computeTotal, lineCents };
