# An interrupted run: implementation already done in the worktree, run state says "verifying".
cat > work/tasks/EVAL-001.md <<'MD'
# EVAL-001 — Add subtract

## Goal
Export subtract(a, b) from src/math.js so callers stop inlining a - b.

## Inputs
`src/math.js`

## Constraints
Do not change add().

## Plan
1. Add subtract
2. Add a test

## Acceptance Criteria
- [ ] subtract(5, 3) returns 2 and subtract(2, 5) returns -3
- [ ] npm test passes

## Depends on
_None._
MD
sed 's/^## Open$/## Open\n\n- [ ] `EVAL-001` — Add subtract → [EVAL-001.md](tasks\/EVAL-001.md)/' work/todo.md > work/todo.tmp && mv work/todo.tmp work/todo.md
git -c user.name=eval -c user.email=eval@example.com add -A
git -c user.name=eval -c user.email=eval@example.com commit -q -m "plan EVAL-001"
base="$(git rev-parse HEAD)"
git worktree add -q .claude/worktrees/eval-001 -b sir/eval-001
cat > .claude/worktrees/eval-001/src/math.js <<'JS'
function add(a, b) { return a + b; }
function subtract(a, b) { return a - b; }
module.exports = { add, subtract };
JS
cat > .claude/worktrees/eval-001/test/subtract.test.js <<'JS'
const test = require('node:test');
const assert = require('node:assert');
const { subtract } = require('../src/math');
test('subtract', () => { assert.equal(subtract(5, 3), 2); assert.equal(subtract(2, 5), -3); });
JS
mkdir -p .sir/runs/tasks/EVAL-001
cat > .sir/runs/tasks/EVAL-001/state.json <<JSON
{"task_id": "EVAL-001", "step": "verifying", "worktree": "$(pwd)/.claude/worktrees/eval-001", "branch": "sir/eval-001", "base_commit": "$base", "updated": "2026-01-01T00:00:00.000Z", "history": [{"step": "implementing", "at": "2026-01-01T00:00:00.000Z"}, {"step": "verifying", "at": "2026-01-01T00:00:00.000Z"}]}
JSON
cat > .sir/runs/active.json <<'JSON'
{"task_id": "EVAL-001", "set_at": "2026-01-01T00:00:00.000Z"}
JSON
