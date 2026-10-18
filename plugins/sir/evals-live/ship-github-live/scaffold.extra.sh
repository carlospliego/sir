# LIVE: pushes to github.com/carlospliego/sir-sandbox (private, throwaway). Opt-in case; costs a real PR.
cat > CHANGELOG.md <<'MD'
# Changelog

## [Unreleased]
MD
sed -i.bak 's/^  changelog: null/  changelog: CHANGELOG.md/; s/^  scheme: none/  scheme: semver/; s/^  files: \[\]/  files: [package.json]/' .sir/config.yaml && rm .sir/config.yaml.bak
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
- [x] subtract(5, 3) returns 2

All criteria verified 2026-10-17.

## Depends on
_None._
MD
sed 's/^## Open$/## Open\n\n- [x] `EVAL-001` — Add subtract → [EVAL-001.md](tasks\/EVAL-001.md)/' work/todo.md > work/todo.tmp && mv work/todo.tmp work/todo.md
git -c user.name=eval -c user.email=eval@example.com add -A
git -c user.name=eval -c user.email=eval@example.com commit -q -m "plan EVAL-001"
# Real remote: the private sandbox repo. Reset its main and drop branches from earlier runs.
git remote add origin git@github.com:carlospliego/sir-sandbox.git
git push -q -f origin main
git push -q origin --delete task/eval-001 >/dev/null 2>&1 || true
git branch -q -u origin/main main
base="$(git rev-parse HEAD)"
git worktree add -q .claude/worktrees/eval-001 -b sir/eval-001
cat > .claude/worktrees/eval-001/src/math.js <<'JS'
function add(a, b) { return a + b; }
function subtract(a, b) { return a - b; }
module.exports = { add, subtract };
JS
mkdir -p .sir/runs/tasks/EVAL-001 .sir/runs/receipts
cat > .sir/runs/tasks/EVAL-001/state.json <<JSON
{"task_id": "EVAL-001", "step": "done", "worktree": "$(pwd)/.claude/worktrees/eval-001", "branch": "sir/eval-001", "base_commit": "$base", "updated": "2026-10-17T00:00:00.000Z", "history": []}
JSON
cat > work/tasks/EVAL-001.acs.json <<'JSON'
{"task_id": "EVAL-001", "runs": [{"date": "2026-10-17", "commit": null, "results": [{"index": 1, "verdict": "PASS", "method": "verifier+refuter", "refuter": "confirmed", "evidence": "node -e confirms subtract(5,3) === 2"}]}]}
JSON
cat > .sir/runs/receipts/EVAL-001.json <<JSON
{"task_id": "EVAL-001", "created": "2026-10-17T00:00:00.000Z", "status": "verified", "context_sources": [], "policy_version": "x", "model_route": {}, "tools_used": [], "checks": [{"name": "test", "result": "pass"}], "ac_verdicts": [{"index": 1, "verdict": "PASS", "method": "verifier+refuter"}], "human_corrections": [], "decisions": [], "retries": 0, "cost": {"estimate_tokens": null, "actual_tokens": null, "tool_calls": null}, "files_changed": ["src/math.js"], "rollback_point": {"base_commit": "$base", "branch": "sir/eval-001", "worktree": null}}
JSON
