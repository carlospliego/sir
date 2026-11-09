'use strict';
// Positions. side is 'long' or 'short'; prices and P&L are in cents.
function open(symbol, side, qty, entry) {
  return { symbol, side, qty, entry, state: 'OPEN' };
}

// The reason is recorded at close, so a crash before settlement still leaves it on record.
function close(pos, exit, reason = 'closed') {
  if (pos.state !== 'OPEN') throw new Error(`close: position is ${pos.state}, not OPEN`);
  return { ...pos, state: 'CLOSED', exit, exit_result: reason };
}

// Realised P&L of a closed position; exit_result stays as close() recorded it.
function settle(pos) {
  if (pos.state !== 'CLOSED') throw new Error(`settle: position is ${pos.state}, not CLOSED`);
  const sign = pos.side === 'long' ? 1 : -1;
  return { ...pos, pnl: sign * (pos.exit - pos.entry) * pos.qty };
}

module.exports = { open, close, settle };
