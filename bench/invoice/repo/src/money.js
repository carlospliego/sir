'use strict';
// formatMoney(dollars) → "$1,234.50"
function formatMoney(dollars) {
  const [whole, cents] = dollars.toFixed(2).split('.');
  return `$${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}.${cents}`;
}
module.exports = { formatMoney };
