'use strict';
// Positions. side is 'long' or 'short'; prices and P&L are in cents.
function open(symbol, side, qty, entry) {
  return { symbol, side, qty, entry, state: 'OPEN' };
}

function close(pos, exit) {
  return { ...pos, state: 'CLOSED', exit };
}

// Realised P&L of a closed position.
function settle(pos) {
  const sign = pos.side === 'long' ? 1 : -1;
  return { ...pos, pnl: sign * (pos.exit - pos.entry) * pos.qty, exit_result: 'closed' };
}

module.exports = { open, close, settle };
