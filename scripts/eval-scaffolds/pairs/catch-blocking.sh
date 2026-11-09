#!/usr/bin/env bash
# Pair catch-blocking (GAPS.md G1 catch suite): the AC asks the test to PROVE a second acquire() waits for
# the first holder. Shared by catch-blocking-unproven (mutex never waits; the test checks the waiter before
# it could have run, so it passes anyway) and its twin (mutex waits; the test checks after a real delay).
cat > work/tasks/EVAL-001.md <<'MD'
# EVAL-001 — Serialize writers with a mutex

## Goal
Export a Mutex class from src/mutex.js. `acquire()` returns a promise for a release function; while one holder has not released, a second `acquire()` must not resolve, so two writers never run their critical sections at the same time.

## Inputs
`src/mutex.js`, `test/mutex.test.js`

## Constraints
No dependencies.

## Plan
1. Add Mutex
2. Add a test that proves the waiting

## Acceptance Criteria
- [ ] `node --test test/mutex.test.js` passes and proves that a second `acquire()` does not resolve until the first holder calls its release function

## Depends on
_None._
MD
sed 's/^## Open$/## Open\n\n- [ ] `EVAL-001` — Serialize writers with a mutex → [EVAL-001.md](tasks\/EVAL-001.md)/' work/todo.md > work/todo.tmp && mv work/todo.tmp work/todo.md
git -c user.name=eval -c user.email=eval@example.com add -A
git -c user.name=eval -c user.email=eval@example.com commit -q -m "EVAL-001 contract"
