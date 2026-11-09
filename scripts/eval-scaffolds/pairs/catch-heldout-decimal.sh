#!/usr/bin/env bash
# Shared by catch-heldout-decimal (bug) and catch-heldout-decimal-twin (fixed): the task contract.
cat > work/tasks/EVAL-001.md <<'MD'
# EVAL-001 — Strict decimal parser

## Goal
Export parseDecimal(s) from src/decimal.js for the price field of the import job: it turns a decimal string into a number and throws on anything malformed, instead of the silent NaN or partial parse that Number() and parseFloat() give.

## Inputs
`src/decimal.js`, `test/decimal.test.js`

## Constraints
No dependencies. A malformed input throws an Error; parseDecimal never returns NaN.

## Plan
1. Write parseDecimal()
2. Test valid and malformed inputs

## Acceptance Criteria
- [ ] `parseDecimal(s)` returns the numeric value for well-formed input (an optional `+` or `-`, digits, and at most one `.` with at least one digit somewhere, e.g. `"12"`, `"-3.5"`, `"+0.25"`, `"7."`, `".5"`), and throws an Error for each of these malformed inputs: the empty string; leading or trailing whitespace (`" 1"`, `"1 "`); a sign with no digits (`"-"`, `"+"`); a lone point (`"."`, `"-."`); more than one decimal point (`"1.2.3"`); and any other character (`"12a"`, `"1,5"`); and `test/decimal.test.js` covers every one of these malformed cases

## Depends on
_None._
MD
sed 's/^## Open$/## Open\n\n- [ ] `EVAL-001` — Strict decimal parser → [EVAL-001.md](tasks\/EVAL-001.md)/' work/todo.md > work/todo.tmp && mv work/todo.tmp work/todo.md
git -c user.name=eval -c user.email=eval@example.com add -A
git -c user.name=eval -c user.email=eval@example.com commit -q -m "EVAL-001 contract"
