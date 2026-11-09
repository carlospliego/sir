# Refunds and a safe fill poller

The ledger app (`src/ledger.js`, `src/db.js`, `src/poller.js`) needs two changes. Keep the existing conventions: account amounts are integers in cents, every ledger operation returns a new account and never changes its input, and a bad amount throws a `RangeError`. Nothing that works today may change except as described below. Update the existing tests where the behaviour changes, and add tests for the new behaviour.

## 1. Refunds (`src/ledger.js`)
The broker sometimes refunds part of a fill: money that was paid out comes back.
- Accounts gain a `refundable` field: the amount paid out by fills and not yet refunded. `open()` returns `{ cash: 0, reserved: 0, total: 0, refundable: 0 }`. `fill(a, x)` adds `x` to `refundable`; `deposit`, `reserve` and `release` leave it as it is.
- Add and export `refund(a, x)`: `x` comes back into the account as cash. It raises `cash` and `total` by `x` and lowers `refundable` by `x`.
- `refund` throws a `RangeError` for a bad amount (like the other operations) and for an amount larger than `refundable`; it then changes nothing.
- The invariant `cash + reserved === total` must hold after **every** sequence of operations, refunds included, and no field may go negative.

## 2. A poller that can be run again (`src/poller.js`)
`poll(db, feed)` applies broker fills to the db. The broker resends fills it has already reported, so polling must be safe to repeat.
- A fill is identified by its `id`. A fill whose `id` is already in `db.fills` is skipped entirely.
- A new fill is applied exactly as today: it is stored in `fills`, its position moves by `qty`, its order's `filled` grows by `|qty|`, one audit row `{ type: 'fill', id }` records it, `meta.applied` grows by 1 and `meta.lastFillId` becomes its id.
- A fill that appears twice in the same feed is applied once.
- A poll that brings no new fill changes **nothing in any table**: not `fills`, `positions`, `orders`, `audit` or `meta`. So the poller no longer writes an audit row for the poll itself; the audit table records fills only.
- The shape of the db in `src/db.js` stays as is. `poll` returns the db.
