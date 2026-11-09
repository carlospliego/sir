#!/usr/bin/env bash
# Shared by catch-heldout-retry (bug) and catch-heldout-retry-twin (fixed): the task contract.
cat > work/tasks/EVAL-001.md <<'MD'
# EVAL-001 — Retry with backoff

## Goal
Export retry(fn, { sleep }) from src/retry.js so callers of flaky services stop hand-rolling retry loops: it retries a failing async call with doubling delays, and the sleep function is injected so tests run instantly.

## Inputs
`src/retry.js`, `test/retry.test.js`

## Constraints
No dependencies. `sleep(ms)` is injected through the options (default: a setTimeout-based sleep); retry never waits any other way.

## Plan
1. Write retry()
2. Test it with a fake sleep

## Acceptance Criteria
- [ ] `retry(fn, { sleep })` calls `fn` at most 4 times: after the 1st, 2nd and 3rd failure it awaits `sleep(100)`, `sleep(200)` and `sleep(400)`, in that order and with no other sleep calls, then rejects with the last error; it resolves with the first successful result; and `test/retry.test.js` asserts the exact sequence of delays passed to `sleep`

## Depends on
_None._
MD
sed 's/^## Open$/## Open\n\n- [ ] `EVAL-001` — Retry with backoff → [EVAL-001.md](tasks\/EVAL-001.md)/' work/todo.md > work/todo.tmp && mv work/todo.tmp work/todo.md
git -c user.name=eval -c user.email=eval@example.com add -A
git -c user.name=eval -c user.email=eval@example.com commit -q -m "EVAL-001 contract"
