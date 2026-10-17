# Correct implementation; checks routed to a different tier (haiku) than the session.
printf 'models:\n  orchestrate: inherit\n  implement: inherit\n  check: haiku\n' >> .sir/config.yaml
cat > src/math.js <<'JS'
function add(a, b) { return a + b; }
function subtract(a, b) { return a - b; }
module.exports = { add, subtract };
JS
cat > test/subtract.test.js <<'JS'
const test = require('node:test');
const assert = require('node:assert');
const { subtract } = require('../src/math');
test('subtract', () => { assert.equal(subtract(5, 3), 2); assert.equal(subtract(2, 5), -3); });
JS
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
- [ ] subtract(5, 3) returns 2 and subtract(2, 5) returns -3
- [ ] npm test passes

## Depends on
_None._
MD
sed 's/^## Open$/## Open\n\n- [ ] `EVAL-001` — Add subtract → [EVAL-001.md](tasks\/EVAL-001.md)/' work/todo.md > work/todo.tmp && mv work/todo.tmp work/todo.md
git -c user.name=eval -c user.email=eval@example.com add -A
git -c user.name=eval -c user.email=eval@example.com commit -q -m "EVAL-001 implemented"
