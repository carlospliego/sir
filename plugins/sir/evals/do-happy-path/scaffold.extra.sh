cat > work/tasks/EVAL-001.md <<'MD'
# EVAL-001 — Add subtract

## Goal
Export subtract(a, b) from src/math.js so callers stop inlining a - b.

## Inputs
`src/math.js`, `test/math.test.js`

## Constraints
Do not change add().

## Plan
1. Add subtract(a, b) to src/math.js and export it
2. Add a test in test/math.test.js

## Acceptance Criteria
- [ ] subtract(5, 3) returns 2 and subtract(2, 5) returns -3
- [ ] src/math.js exports subtract
  - enumerate: `node -e "process.exit(typeof require('./src/math').subtract === 'function' ? 0 : 1)"`
- [ ] npm test passes and includes a test that calls subtract

## Depends on
_None._
MD
sed 's/^## Open$/## Open\n\n- [ ] `EVAL-001` — Add subtract → [EVAL-001.md](tasks\/EVAL-001.md)/' work/todo.md > work/todo.tmp && mv work/todo.tmp work/todo.md
git -c user.name=eval -c user.email=eval@example.com add -A
git -c user.name=eval -c user.email=eval@example.com commit -q -m "plan EVAL-001"
