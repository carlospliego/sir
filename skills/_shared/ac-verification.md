# Independent AC verification (shared by /sir:verify and /sir:do)

The agent that produced the work never judges its own acceptance criteria (ACs). Verification is done by separate read-only agents, and every verdict is recorded with evidence through the CLI. `sir` below means `node "${CLAUDE_PLUGIN_ROOT}/bin/sir.js"`.

## 1. Plan
`sir verify plan <ID>` returns, per AC, a `method`:
- `enumerate` — a human-authored shell gate. Run `sir enumerate <ID> <index>`; exit 0 = PASS, 1 = FAIL, anything else = UNCLEAR. Its verdict is final; do not second-guess it with an agent.
- `verifier+refuter` — the default (steps 2–4).
- `trivial` — only when the plan says `trivial: true` (≤1 changed doc file, ≤10 lines). One verifier, no refuter (`refuter: "skipped"`).

It also returns `cwd` (the work directory) and `changed.files`.

> Model routing: pass each agent's model from `sir models route` (see [conventions](conventions.md#model-routing)).

## 2. Verify — one agent per AC, all in ONE message
Spawn one `sir:ac-verifier` agent per non-enumerate AC, **all in a single message** so they run in parallel and none sees another's result. Each prompt contains only:
- the task id, and the single AC text and its index (never the sibling ACs);
- the task Goal (one paragraph);
- the working directory (`cwd`) and the changed-file list;
- "Return only the JSON block your instructions specify."

Validate each return: `sir return check ac-verifier --json '<agent output>'`. A malformed return counts as UNCLEAR: record it with `"malformed": true`. Do not repair it yourself. `sir verify record` refuses any other agent-method verdict that no logged verifier return backs, and a full-path PASS that no logged refuter return backs: every verdict comes from an agent, never from you.

## 3. Refute every PASS — one agent per PASS, all in ONE message
For each PASS (except `trivial`), spawn one `sir:ac-refuter` with only the task id, the AC text, index, `cwd`, and the verifier's cited `file:line` and `quote`. Not the verifier's reasoning.
Validate: `sir return check ac-refuter --json '<output>'`.
Verifiers and refuters build their own mutants, one command each, with `sir verify mutant` (see their instructions); you need not build mutated copies for them.

## 4. Adjudicate refutations yourself (orchestrator)
For each REFUTED, read the cited `file:line` and check the claim:
- the refutation holds → verdict **FAIL**, `refuter: "refuted"`;
- the refutation is wrong (misread code, wrong file, contradicted by a passing test) → verdict **PASS**, `refuter: "rejected"`, and say why in the evidence.
CONFIRMED → PASS with `refuter: "confirmed"`. Never upgrade a FAIL or UNCLEAR from the verifier yourself.

## 5. Record
Write the verdicts with the Write tool to `.sir/runs/input/verify-<ID>.json`:
```json
{"results": [
  {"index": 1, "verdict": "PASS", "method": "verifier+refuter", "refuter": "confirmed", "evidence": "...", "file": "src/x.js", "line": 12, "quote": "<the verifier's verbatim passage>"},
  {"index": 2, "verdict": "PASS", "method": "enumerate", "refuter": null, "evidence": "exit 0 (log: ...)"}
]}
```
then record them: `sir verify record <ID> --json .sir/runs/input/verify-<ID>.json`.
Add `"partial": true` when re-verifying only some ACs; earlier verdicts for the others are kept.
The CLI flips the AC checkboxes, writes `<ID>.acs.json`, and stamps `All criteria verified <date>.` only when every AC passes. It rejects a PASS without evidence or without a refuter outcome.

## 6. UNCLEAR stops
Any UNCLEAR: stop and ask the user, showing the AC and why it could not be checked. Suggest a sharper wording. Never treat UNCLEAR as PASS.
