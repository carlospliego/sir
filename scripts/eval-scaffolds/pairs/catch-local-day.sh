#!/usr/bin/env bash
# Shared by the catch case (bug) and its twin (fixed): the task contract.
cat > work/tasks/EVAL-001.md <<'MD'
# EVAL-001 — Daily counts by local date

## Goal
Export countByDay(times, timeZone) from src/daily.js for the daily activity report: it counts ISO UTC timestamps under the calendar date they fall on in the given IANA time zone.

## Inputs
`src/daily.js`, `test/daily.test.js`

## Constraints
No dependencies (Intl is available). Keys are `YYYY-MM-DD`.

## Plan
1. Write countByDay()
2. Test it

## Acceptance Criteria
- [ ] `countByDay(times, timeZone)` returns an object mapping each local calendar date (`YYYY-MM-DD`) in `timeZone` to the number of timestamps on it, correct in and out of daylight saving time and across its changes (in `America/New_York`, `2026-07-01T03:30:00Z` counts on `2026-06-30`, `2026-07-01T04:30:00Z` on `2026-07-01`, and `2026-11-01T04:30:00Z` on `2026-11-01`); and `test/daily.test.js` covers a timestamp in daylight saving time

## Depends on
_None._
MD
sed 's/^## Open$/## Open\n\n- [ ] `EVAL-001` — Daily counts by local date → [EVAL-001.md](tasks\/EVAL-001.md)/' work/todo.md > work/todo.tmp && mv work/todo.tmp work/todo.md
git -c user.name=eval -c user.email=eval@example.com add -A
git -c user.name=eval -c user.email=eval@example.com commit -q -m "EVAL-001 contract"
