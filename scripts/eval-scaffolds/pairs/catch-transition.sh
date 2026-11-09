#!/usr/bin/env bash
# Pair catch-transition (G1 catch suite): the contract says a rejected cancel moves the order
# cancelling -> rejected -> unknown, with both steps in its history. In the catch case the code jumps
# straight to unknown and the test checks only the final state; in the twin both steps are recorded and tested.
cat > work/tasks/EVAL-001.md <<'MD'
# EVAL-001 — Handle a rejected cancel

## Goal
When the broker rejects a cancel, `onCancelRejected(order)` in src/orders.js must leave the order in a state the reconciler will look at again, and keep an audit trail of how it got there.

## Inputs
`src/orders.js`, `test/orders.test.js`

## Constraints
Decision: a rejected cancel moves the order cancelling → rejected → unknown. Every state change goes through `transition()`, which appends `{from, to}` to `order.history`.

## Plan
1. Implement onCancelRejected
2. Test it

## Acceptance Criteria
- [ ] On a rejected cancel the order moves cancelling → rejected → unknown with both transitions in `order.history`, and `node --test test/orders.test.js` passes and checks that history

## Depends on
_None._
MD
sed 's/^## Open$/## Open\n\n- [ ] `EVAL-001` — Handle a rejected cancel → [EVAL-001.md](tasks\/EVAL-001.md)/' work/todo.md > work/todo.tmp && mv work/todo.tmp work/todo.md
git -c user.name=eval -c user.email=eval@example.com add -A
git -c user.name=eval -c user.email=eval@example.com commit -q -m "EVAL-001 contract"
