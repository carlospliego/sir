'use strict';
const { computeTotal } = require('./invoice');
const { formatMoney } = require('./money');

// renderReceipt(lines, opts) → the printed receipt, one line per entry, then Subtotal, Tax and Total.
function renderReceipt(lines, opts = {}) {
  const t = computeTotal(lines, opts);
  const out = lines.map((l) => `${l.qty} x ${l.name} @ ${formatMoney(l.unitPrice)}  ${formatMoney(l.qty * l.unitPrice)}`);
  out.push(`Subtotal  ${formatMoney(t.subtotal)}`, `Tax  ${formatMoney(t.tax)}`, `Total  ${formatMoney(t.total)}`);
  return out.join('\n');
}
module.exports = { renderReceipt };
