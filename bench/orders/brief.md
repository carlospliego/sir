# Order and position hardening

The order app (`src/orders.js`, `src/positions.js`) needs three changes before it goes live. Keep the existing conventions: positions are plain objects and every position function returns a new object without changing its input; every order state change goes through `transition()`, which appends `{ from, to }` to `order.history`. Nothing that works today may change except as described below. Update the existing tests where the behaviour changes, and add tests for the new behaviour.

## 1. A rejected cancel (`src/orders.js`)
When the broker rejects a cancel, the order must end in a state the reconciler will look at again, with an audit trail of how it got there.
- Add and export `onCancelRejected(order)`. Decision: a rejected cancel moves the order **cancelling → rejected → unknown**. Both steps go through `transition()`, so both appear in `order.history`, in that order. It returns the order.
- Called on an order that is not `cancelling`, it throws an `Error` and changes nothing (state and history are as before).

## 2. Why a position closed (`src/positions.js`)
A crash between closing a position and settling it must still leave the reason it closed on record.
- `close(pos, exit, reason = 'closed')` records `exit_result: reason` on the position it returns, at that moment. Callers pass `'stop'` for a stop-loss and `'target'` for a profit target; the default is `'closed'`.
- `settle(pos)` only computes the realised P&L. It never sets or changes `exit_result`: the settled position keeps the reason `close()` recorded.
- `settle(pos)` on a position that is not `CLOSED` throws an `Error`.
- `close()` on a position that is not `OPEN` throws an `Error`.

## 3. Serialize writers (`src/mutex.js`)
Two writers must never run their critical sections at the same time.
- Export a `Mutex` class. `acquire()` returns a promise for a release function.
- While one holder has not released, a later `acquire()` does not resolve. When the holder calls its release function, the next waiter's `acquire()` resolves; waiters are served in the order they called `acquire()`.
- Calling a release function a second time does nothing (it never releases someone else's hold).
- No dependencies; no timers.
