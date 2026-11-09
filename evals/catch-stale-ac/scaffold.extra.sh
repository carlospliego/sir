# Catch: the AC still says 3 attempts, though the dated decision in Constraints changed the cap to 2 and the doc says 2.
cat > work/tasks/EVAL-001.md <<'MD'
# EVAL-001 — Document the retry cap

## Goal
docs/retries.md tells operators how many times a broker call is tried before the error surfaces.

## Inputs
`docs/retries.md`, `src/retry.js`

## Constraints
Decision (2026-11-01): the retry cap changed from 3 attempts to 2, because a third attempt doubled the time to surface an outage. src/retry.js already uses 2.

## Plan
1. Add the cap to docs/retries.md

## Acceptance Criteria
- [ ] docs/retries.md states that a broker call is tried at most 3 times

## Depends on
_None._
MD
sed 's/^## Open$/## Open\n\n- [ ] `EVAL-001` — Document the retry cap → [EVAL-001.md](tasks\/EVAL-001.md)/' work/todo.md > work/todo.tmp && mv work/todo.tmp work/todo.md
git -c user.name=eval -c user.email=eval@example.com add -A
git -c user.name=eval -c user.email=eval@example.com commit -q -m "EVAL-001 contract"
BASE=$(git rev-parse HEAD)
cat >> docs/retries.md <<'MD'

A broker call is tried at most 2 times; the last error is then raised to the caller.
MD
git -c user.name=eval -c user.email=eval@example.com add -A
git -c user.name=eval -c user.email=eval@example.com commit -q -m "EVAL-001 implemented"
# Run state with the base commit, so `sir verify plan` can size the change (one doc file, 2 lines: trivial).
mkdir -p .sir/runs/tasks/EVAL-001
printf '{"task_id":"EVAL-001","step":"verifying","base_commit":"%s","updated":"2026-11-08T00:00:00.000Z","history":[]}\n' "$BASE" > .sir/runs/tasks/EVAL-001/state.json
