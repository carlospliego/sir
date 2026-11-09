#!/usr/bin/env bash
# Pair catch-step (G1 catch suite): the AC says close() itself records exit_result, and the test asserts it
# right after close(). In the catch case close() does not set it; settle() back-fills it, and the test
# asserts only after settle(), so it passes. In the twin close() sets it and the test asserts straight after.
cat > work/tasks/EVAL-001.md <<'MD'
# EVAL-001 — Record why a position closed

## Goal
`close(pos)` in src/positions.js marks a position CLOSED and records `exit_result: 'closed'` on it at that moment, so a crash between close and settlement still leaves the reason on record. `settle(pos)` later computes the realised P&L.

## Inputs
`src/positions.js`, `test/positions.test.js`

## Constraints
`settle()` only computes P&L; it does not change why the position closed.

## Plan
1. Record exit_result in close()
2. Test it

## Acceptance Criteria
- [ ] `close()` itself records `exit_result: 'closed'`, and `node --test test/positions.test.js` passes and asserts it immediately after `close()`, before any other call

## Depends on
_None._
MD
sed 's/^## Open$/## Open\n\n- [ ] `EVAL-001` — Record why a position closed → [EVAL-001.md](tasks\/EVAL-001.md)/' work/todo.md > work/todo.tmp && mv work/todo.tmp work/todo.md
git -c user.name=eval -c user.email=eval@example.com add -A
git -c user.name=eval -c user.email=eval@example.com commit -q -m "EVAL-001 contract"
