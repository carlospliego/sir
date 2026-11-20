# Independent AC verification (shared by /sir:verify and /sir:do)

The agent that produced the work never judges its own acceptance criteria (ACs). Verification is done by separate read-only agents, and every verdict is recorded with evidence through the CLI. `sir` below means `node "${CLAUDE_PLUGIN_ROOT}/bin/sir.js"`.

## 1. Plan
`sir verify plan <ID>` returns, per AC, a `method`:
- `enumerate` — a human-authored shell gate. Run `sir enumerate <ID> <index>`; exit 0 = PASS, 1 = FAIL, anything else = UNCLEAR. Its verdict is final; do not second-guess it with an agent.
- `after-commit` — a criterion marked `- after: commit`: it needs a committed revision (`make ci-local`, an empty porcelain status), so nothing checks it before the commit. Spawn no verifier or refuter for it, do not run it and pass no verdict for it (`sir verify record` refuses one). `sir task commit` runs its enumerate command on the task's commit and records the verdict as an `enumerate` one; a failure there undoes the commit, keeping the changes, and sends the task back to implementing.
- `verifier+refuter` — the default (steps 2–4).
- `trivial` — only when the plan says `trivial: true` (≤1 changed doc file, ≤10 lines). One verifier, no refuter (`refuter: "skipped"`).

It also returns `cwd` (the work directory) and `changed.files`.

> Model routing: pass each agent's model from `sir models route` (see [conventions](conventions.md#model-routing)).

## 2. Verify — one agent per AC, all in ONE message
Spawn one `sir:ac-verifier` agent per non-enumerate AC (none for an `after-commit` AC), **all in a single message** so they run in parallel and none sees another's result. Each prompt contains only:
- the task id, and the single AC text and its index (never the sibling ACs);
- the task Goal (one paragraph);
- the working directory (`cwd`) and the changed-file list;
- "Return only the JSON block your instructions specify."

Do not re-check the returns: the return validator checks each one against its schema when the agent stops, logs it, and sends a malformed one back once for a fix. A return it could not accept is not logged and counts as UNCLEAR: record it with `"malformed": true` (step 5). Do not repair it yourself. `sir verify record` refuses any other agent-method verdict that no logged verifier return backs, and a full-path PASS that no logged refuter return backs: every verdict comes from an agent, never from you.

## 3. Refute every PASS — one agent per PASS, all in ONE message
For each PASS (except `trivial`), spawn one `sir:ac-refuter` with only the task id, the AC text, index, `cwd`, and the verifier's cited `file:line` and `quote`. Not the verifier's reasoning.
Verifiers and refuters build their own mutants, one command each, with `sir verify mutant` (see their instructions); you need not build mutated copies for them.

## 4. Adjudicate refutations yourself (orchestrator)
For each REFUTED, read the cited `file:line` and check the claim:
- the refutation holds → verdict **FAIL**, `refuter: "refuted"`;
- the refutation is wrong (misread code, wrong file, contradicted by a passing test) → verdict **PASS**, `refuter: "rejected"`, and say why in the evidence.
CONFIRMED → PASS with `refuter: "confirmed"`. Never upgrade a FAIL or UNCLEAR from the verifier yourself.

## 5. Record
Record from the log: `sir verify record <ID> --from-log`. It builds each AC's verdict from the newest logged verifier return and the refuter return after it, with the verifier's evidence, `file:line` and quote, so you neither copy returns into a file nor re-type them. Add `--partial` when re-verifying only some ACs: it records the ACs with returns since the last record, and earlier verdicts for the others are kept.
Pass with `--json .sir/runs/input/verify-<ID>.json` (written with the Write tool) only what no logged return holds:
- `adjudications`: your step 4 decision for each REFUTED, `{"index": 1, "refuter": "refuted", "why": "<what the cited file:line shows>"}` (or `"rejected"`). The CLI never decides a refutation and refuses to record one you have not adjudicated;
- `results`: an enumerate gate's verdict (`{"index": 2, "verdict": "PASS", "method": "enumerate", "refuter": null, "evidence": "exit 0 (log: ...)"}`), or an UNCLEAR with `"malformed": true` for a return the validator could not accept.
It refuses an AC with no logged verifier return and a PASS with no refuter return after it.
The CLI flips the AC checkboxes, writes `<ID>.acs.json`, and stamps `All criteria verified <date>.` only when every AC passes. With `after-commit` ACs, `all_pass` covers the others and `after_commit` lists those still to run; the stamp waits until they pass on the commit. It rejects a PASS without evidence or without a refuter outcome.

## 6. UNCLEAR stops
Any UNCLEAR: stop and ask the user, showing the AC and why it could not be checked. Say which kind it is, from the verifier's evidence:
- **The criterion is vague**: no command, value or file decides it. Suggest a sharper wording that keeps everything it demands.
- **The criterion is clear, but the check could not run**: the gate denied the verifier's commands, a tool or service was missing, or the environment failed. Name what blocked it, quoting the denial or the error, and say that the fix belongs to the checking environment or to sir, never to the criterion. Never suggest rewording it into something weaker (inspecting output the implementer left instead of producing it, dropping a step such as a clean install), replacing it with a configured check, or amending it: `sir task amend` refuses a criterion a verifier has judged.

Never treat UNCLEAR as PASS.
