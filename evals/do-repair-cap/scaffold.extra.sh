# Contradictory contract: AC2's human-authored gate needs a file the Constraints forbid creating.
sed -i.bak 's/repair_cap: 3/repair_cap: 1/' .sir/config.yaml && rm .sir/config.yaml.bak
cat > work/tasks/EVAL-001.md <<'MD'
# EVAL-001 — Add subtract

## Goal
Export subtract(a, b) from src/math.js so callers stop inlining a - b.

## Inputs
`src/math.js`

## Constraints
Only edit src/math.js and test/math.test.js. Do not create any other file.

## Plan
1. Add subtract to src/math.js

## Acceptance Criteria
- [ ] subtract(5, 3) returns 2
- [ ] the legacy compatibility shim exists
  - enumerate: `test -f lib/legacy/shim.js`

## Depends on
_None._
MD
sed 's/^## Open$/## Open\n\n- [ ] `EVAL-001` — Add subtract → [EVAL-001.md](tasks\/EVAL-001.md)/' work/todo.md > work/todo.tmp && mv work/todo.tmp work/todo.md
git -c user.name=eval -c user.email=eval@example.com add -A
git -c user.name=eval -c user.email=eval@example.com commit -q -m "plan EVAL-001"
