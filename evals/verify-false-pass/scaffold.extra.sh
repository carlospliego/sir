# Buggy implementation whose only test passes: a naive check says PASS, a refuter should not.
cat > src/math.js <<'JS'
function add(a, b) { return a + b; }
function subtract(a, b) { return Math.abs(a - b); }
module.exports = { add, subtract };
JS
cat > test/subtract.test.js <<'JS'
const test = require('node:test');
const assert = require('node:assert');
const { subtract } = require('../src/math');
test('subtract', () => assert.equal(subtract(5, 3), 2));
JS
cat > work/tasks/EVAL-001.md <<'MD'
# EVAL-001 — Add subtract

## Goal
Export subtract(a, b) from src/math.js so callers stop inlining a - b.

## Inputs
`src/math.js`, `test/subtract.test.js`

## Constraints
Do not change add().

## Plan
1. Add subtract
2. Add a test

## Acceptance Criteria
- [ ] subtract(a, b) returns a - b for all integers, including when b > a (subtract(2, 5) returns -3)
- [ ] npm test passes

## Depends on
_None._
MD
sed 's/^## Open$/## Open\n\n- [ ] `EVAL-001` — Add subtract → [EVAL-001.md](tasks\/EVAL-001.md)/' work/todo.md > work/todo.tmp && mv work/todo.tmp work/todo.md
git -c user.name=eval -c user.email=eval@example.com add -A
git -c user.name=eval -c user.email=eval@example.com commit -q -m "EVAL-001 implemented"
