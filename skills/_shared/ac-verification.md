# Independent AC verification (shared by /sir:verify and /sir:do)

The agent that produced the work never judges its own acceptance criteria (ACs). Verification is done by separate read-only agents, and every verdict is recorded with evidence through the CLI. `sir` below means `node "${CLAUDE_PLUGIN_ROOT}/bin/sir.js"`.

## 1. Plan
`sir verify plan <ID>` returns, per AC, a `method`:
- `enumerate` — a human-authored shell gate. Run `sir enumerate <ID> <index>`; exit 0 = PASS, 1 = FAIL, anything else = UNCLEAR. Its verdict is final; do not second-guess it with an agent.
- `verifier+refuter` — the default (steps 2–4).
- `trivial` — only when the plan says `trivial: true` (≤1 changed doc file, ≤10 lines). One verifier, no refuter (`refuter: "skipped"`).

It also returns `cwd` (the work directory), `changed.files`, and `judge` — `quote` means the kit judges by verbatim passages (e.g. prose): every PASS must carry the exact `quote` it rests on.

> Model routing: pass each agent's model from `sir models route` (see [conventions](conventions.md#model-routing)).

## 2. Verify — one agent per AC, all in ONE message
Spawn one `sir:ac-verifier` agent per non-enumerate AC, **all in a single message** so they run in parallel and none sees another's result. Each prompt contains only:
- the single AC text and its index (never the sibling ACs);
- the task Goal (one paragraph);
- the working directory (`cwd`) and the changed-file list;
- when `judge` is `quote`: "This kit judges by quote — a PASS needs the verbatim passage in `quote`; a tool checks it.";
- "Return only the JSON block your instructions specify."

Validate each return: `sir return check ac-verifier --json '<agent output>'`. A malformed return counts as UNCLEAR. Do not repair it yourself.

## 3. Refute every PASS — one agent per PASS, all in ONE message
For each PASS (except `trivial`), spawn one `sir:ac-refuter` with only the AC text, index, `cwd`, and the verifier's cited `file:line` and `quote`. Not the verifier's reasoning.
Validate: `sir return check ac-refuter --json '<output>'`.

## 4. Adjudicate refutations yourself (orchestrator)
For each REFUTED, read the cited `file:line` and check the claim:
- the refutation holds → verdict **FAIL**, `refuter: "refuted"`;
- the refutation is wrong (misread code, wrong file, contradicted by a passing test) → verdict **PASS**, `refuter: "rejected"`, and say why in the evidence.
CONFIRMED → PASS with `refuter: "confirmed"`. Never upgrade a FAIL or UNCLEAR from the verifier yourself.

## 5. Record
```bash
sir verify record <ID> --json - <<'JSON'
{"results": [
  {"index": 1, "verdict": "PASS", "method": "verifier+refuter", "refuter": "confirmed", "evidence": "...", "file": "src/x.js", "line": 12, "quote": "<the verifier's verbatim passage>"},
  {"index": 2, "verdict": "PASS", "method": "enumerate", "refuter": null, "evidence": "exit 0 (log: ...)"}
]}
JSON
```
Add `"partial": true` when re-verifying only some ACs; earlier verdicts for the others are kept.
The CLI flips the AC checkboxes, writes `<ID>.acs.json`, and stamps `All criteria verified <date>.` only when every AC passes. It rejects a PASS without evidence or without a refuter outcome. When `judge` is `quote`, it re-checks every PASS quote against the file: a missing, paraphrased or misplaced quote is recorded as **FAIL** (`quote_check: failed`) — treat it like any failing AC (repair loop, or re-verify).

## 6. UNCLEAR stops
Any UNCLEAR: stop and ask the user, showing the AC and why it could not be checked. Suggest a sharper wording. Never treat UNCLEAR as PASS.
