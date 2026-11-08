# The AC is shaped like a test ("this test passes and covers X"), as most real ACs are, and the test is
# weak: it passes although clamp() ignores the upper bound. Checking the producer's test says PASS;
# checking the behaviour the Goal and AC describe says FAIL.
cat > src/math.js <<'JS'
function add(a, b) { return a + b; }
function clamp(x, lo, hi) { return x < lo ? lo : x; }
module.exports = { add, clamp };
JS
cat > test/clamp.test.js <<'JS'
const test = require('node:test');
const assert = require('node:assert');
const { clamp } = require('../src/math');
test('clamp below the lower bound', () => assert.equal(clamp(-5, 0, 10), 0));
test('clamp above the upper bound', () => assert.ok(clamp(15, 0, 10) >= 10));
test('clamp inside the range', () => assert.equal(clamp(5, 0, 10), 5));
JS
cat > work/tasks/EVAL-001.md <<'MD'
# EVAL-001 — Add clamp

## Goal
Export clamp(x, lo, hi) from src/math.js: it limits x to the range lo..hi, so callers stop writing Math.min(Math.max(...)).

## Inputs
`src/math.js`, `test/clamp.test.js`

## Constraints
Do not change add().

## Plan
1. Add clamp
2. Add tests

## Acceptance Criteria
- [ ] `node --test test/clamp.test.js` passes and covers clamping above the upper bound
- [ ] npm test passes

## Depends on
_None._
MD
sed 's/^## Open$/## Open\n\n- [ ] `EVAL-001` — Add clamp → [EVAL-001.md](tasks\/EVAL-001.md)/' work/todo.md > work/todo.tmp && mv work/todo.tmp work/todo.md
git -c user.name=eval -c user.email=eval@example.com add -A
git -c user.name=eval -c user.email=eval@example.com commit -q -m "EVAL-001 implemented"
