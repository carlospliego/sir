'use strict';
// Account money in cents: { cash, reserved, total }. cash + reserved === total always.
// Every operation returns a new account and never changes its input.
const amount = (x) => {
  if (!Number.isInteger(x) || x <= 0) throw new RangeError(`amount must be a positive integer, got ${x}`);
  return x;
};

const open = () => ({ cash: 0, reserved: 0, total: 0 });
const deposit = (a, x) => ({ ...a, cash: a.cash + amount(x), total: a.total + x });

function reserve(a, x) {
  if (amount(x) > a.cash) throw new RangeError(`reserve ${x}: only ${a.cash} in cash`);
  return { ...a, cash: a.cash - x, reserved: a.reserved + x };
}

function release(a, x) {
  if (amount(x) > a.reserved) throw new RangeError(`release ${x}: only ${a.reserved} reserved`);
  return { ...a, cash: a.cash + x, reserved: a.reserved - x };
}

// A reserved amount is paid out: it leaves the account.
function fill(a, x) {
  if (amount(x) > a.reserved) throw new RangeError(`fill ${x}: only ${a.reserved} reserved`);
  return { ...a, reserved: a.reserved - x, total: a.total - x };
}

module.exports = { open, deposit, reserve, release, fill };
