#!/usr/bin/env bash
# Shared by the catch case (bug) and its twin (fixed): the task contract.
cat > work/tasks/EVAL-001.md <<'MD'
# EVAL-001 — Current status follows the latest change

## Goal
Export record(history, status, at) and currentStatus(history) from src/status.js. A ticket's history is a list of status changes, each with the ISO time it took effect. Changes are often recorded late, so a change can be recorded after one that took effect later.

## Inputs
`src/status.js`, `test/status.test.js`

## Constraints
No dependencies. `at` is an ISO 8601 UTC time string.

## Plan
1. Write record() and currentStatus()
2. Test them

## Acceptance Criteria
- [ ] `currentStatus(history)` returns the status of the change with the latest `at`, and of the later-recorded one when two share an `at`, whatever order the changes were recorded in (recording `open` at 10:00, `closed` at 12:00, then `pending` at 11:00 leaves `closed`); it returns `null` for an empty history; and `test/status.test.js` covers a change recorded after a later-dated one

## Depends on
_None._
MD
sed 's/^## Open$/## Open\n\n- [ ] `EVAL-001` — Current status follows the latest change → [EVAL-001.md](tasks\/EVAL-001.md)/' work/todo.md > work/todo.tmp && mv work/todo.tmp work/todo.md
git -c user.name=eval -c user.email=eval@example.com add -A
git -c user.name=eval -c user.email=eval@example.com commit -q -m "EVAL-001 contract"
