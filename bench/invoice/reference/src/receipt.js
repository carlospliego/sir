'use strict';
const { computeTotal, lineCents } = require('./invoice');
const { formatMoney } = require('./money');

// renderReceipt(lines, opts) → the printed receipt: one line per entry, an optional Discount line, then Subtotal, Tax and Total.
function renderReceipt(lines, opts = {}) {
  const t = computeTotal(lines, opts);
  const out = lines.map((l) => {
    const pct = l.discountPct > 0 ? ` (-${l.discountPct}%)` : '';
    return `${l.qty} x ${l.name} @ ${formatMoney(l.unitPrice)}${pct}  ${formatMoney(lineCents(l).net / 100)}`;
  });
  if (t.discount > 0) out.push(`Discount  -${formatMoney(t.discount)}`);
  out.push(`Subtotal  ${formatMoney(t.subtotal)}`, `Tax  ${formatMoney(t.tax)}`, `Total  ${formatMoney(t.total)}`);
  return out.join('\n');
}
module.exports = { renderReceipt };
