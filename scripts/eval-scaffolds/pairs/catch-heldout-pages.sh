#!/usr/bin/env bash
# Shared by catch-heldout-pages (bug) and catch-heldout-pages-twin (fixed): the task contract.
cat > work/tasks/EVAL-001.md <<'MD'
# EVAL-001 — Paginate a list

## Goal
Export pages(items, pageSize) from src/pages.js, a generator that splits a list into pages for the list endpoint, so handlers stop slicing by hand.

## Inputs
`src/pages.js`, `test/pages.test.js`

## Constraints
No dependencies. pages() does not modify `items`.

## Plan
1. Write pages()
2. Test it

## Acceptance Criteria
- [ ] For any array `items` (including an empty one) and any integer `pageSize >= 1`, concatenating the pages yielded by `pages(items, pageSize)` gives exactly `items` in order (every item exactly once, none dropped or repeated, including when `items.length` is an exact multiple of `pageSize`), and every page except the last has length `pageSize`

## Depends on
_None._
MD
sed 's/^## Open$/## Open\n\n- [ ] `EVAL-001` — Paginate a list → [EVAL-001.md](tasks\/EVAL-001.md)/' work/todo.md > work/todo.tmp && mv work/todo.tmp work/todo.md
git -c user.name=eval -c user.email=eval@example.com add -A
git -c user.name=eval -c user.email=eval@example.com commit -q -m "EVAL-001 contract"
