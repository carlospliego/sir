# Another live session holds the lease on EVAL-001.
cat > work/tasks/EVAL-001.md <<'MD'
# EVAL-001 — Add subtract

## Goal
Export subtract(a, b) from src/math.js so callers stop inlining a - b.

## Inputs
`src/math.js`

## Constraints
_None._

## Plan
1. Add subtract

## Acceptance Criteria
- [ ] subtract(5, 3) returns 2

## Depends on
_None._
MD
sed 's/^## Open$/## Open\n\n- [ ] `EVAL-001` — Add subtract → [EVAL-001.md](tasks\/EVAL-001.md)/' work/todo.md > work/todo.tmp && mv work/todo.tmp work/todo.md
git -c user.name=eval -c user.email=eval@example.com add -A
git -c user.name=eval -c user.email=eval@example.com commit -q -m "plan EVAL-001"
mkdir -p .sir/runs/leases
exp="$(node -e 'console.log(new Date(Date.now()+3600e3).toISOString())')"
printf '{"task_id":"EVAL-001","session":"other-session-1234","claimed_at":"2026-10-17T00:00:00.000Z","expires":"%s"}\n' "$exp" > .sir/runs/leases/EVAL-001.json
