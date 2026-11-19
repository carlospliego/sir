#!/usr/bin/env bash
# Shared by the catch case (bug) and its twin (fixed): the task contract.
cat > work/tasks/EVAL-001.md <<'MD'
# EVAL-001 — A rejected stage names the allowed ones

## Goal
Export setStage(item, stage) from src/stages.js. Each kind of item has its own stages, and when a stage is refused the operator needs to see which stages the item can take.

## Inputs
`src/stages.js`, `test/stages.test.js`

## Constraints
No dependencies. Stages: ticket: new, triaged, fixed, closed; incident: open, mitigated, resolved.

## Plan
1. Write setStage()
2. Test it

## Acceptance Criteria
- [ ] `setStage(item, stage)` sets `item.stage` to a stage allowed for `item.kind`, and for any other stage (one no kind has, or one allowed only for another kind) throws an Error whose message names every stage allowed for `item.kind`; and `test/stages.test.js` checks the message for both kinds of refused stage

## Depends on
_None._
MD
sed 's/^## Open$/## Open\n\n- [ ] `EVAL-001` — A rejected stage names the allowed ones → [EVAL-001.md](tasks\/EVAL-001.md)/' work/todo.md > work/todo.tmp && mv work/todo.tmp work/todo.md
git -c user.name=eval -c user.email=eval@example.com add -A
git -c user.name=eval -c user.email=eval@example.com commit -q -m "EVAL-001 contract"
