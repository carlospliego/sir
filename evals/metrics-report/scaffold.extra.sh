# Some history: one task passed first time, one needed two repairs; reviews; policy log.
mkdir -p .sir/runs/receipts .sir/runs/tasks/EVAL-001 .sir/runs/tasks/EVAL-002 .sir/runs/review/security/20261010-100000
for id in EVAL-001 EVAL-002; do
cat > work/tasks/$id.md <<MD
# $id — Task $id

## Goal
Do the thing for $id properly and observably.

## Inputs
_None._

## Constraints
_None._

## Plan
1. Do it

## Acceptance Criteria
- [x] returns 2 for subtract(5, 3)

All criteria verified 2026-10-16.

## Depends on
_None._
MD
done
sed 's/^## Open$/## Open\n\n- [x] `EVAL-001` — Task EVAL-001 → [EVAL-001.md](tasks\/EVAL-001.md)\n- [x] `EVAL-002` — Task EVAL-002 → [EVAL-002.md](tasks\/EVAL-002.md)/' work/todo.md > work/todo.tmp && mv work/todo.tmp work/todo.md
echo '{"task_id":"EVAL-001","runs":[{"date":"2026-10-15","commit":null,"results":[{"index":1,"verdict":"PASS","method":"verifier+refuter","refuter":"confirmed","evidence":"e"}]}]}' > work/tasks/EVAL-001.acs.json
echo '{"task_id":"EVAL-002","runs":[{"date":"2026-10-15","commit":null,"results":[{"index":1,"verdict":"FAIL","method":"verifier+refuter","refuter":"refuted","evidence":"e"}]},{"date":"2026-10-16","commit":null,"results":[{"index":1,"verdict":"PASS","method":"verifier+refuter","refuter":"confirmed","evidence":"e"}]}]}' > work/tasks/EVAL-002.acs.json
now="$(node -e 'console.log(new Date().toISOString())')"
for id in EVAL-001 EVAL-002; do echo "{\"task_id\":\"$id\",\"created\":\"$now\",\"status\":\"verified\",\"retries\":0,\"cost\":{\"tool_calls\":12,\"actual_tokens\":40000}}" > .sir/runs/receipts/$id.json; done
echo '{"category":"sql-injection"}' > .sir/runs/review/security/20261010-100000/upheld.jsonl
echo '{"category":"xss"}' > .sir/runs/review/security/20261010-100000/rejected-by-validator.jsonl
printf '{"ts":"%s","session":"a","decision":"ask","would_decision":"ask","class":"outward"}\n{"ts":"%s","session":"a","decision":"deny","would_decision":"deny","class":"destructive"}\n' "$now" "$now" > .sir/runs/policy-decisions.jsonl
