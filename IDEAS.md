# Ideas

Ideas that are worth doing but are not scheduled. Each entry says what, why, and what it would take.

## Cost budgets that actually stop work

- **What:** Turn the token and tool-call totals sir already records (traces, receipts) into enforced budgets: a per-task budget derived from `sir estimate` (or set in the contract), a per-session ceiling, and an org/repo ceiling in `.sir/config.yaml`. Crossing a soft threshold warns the agent (like the context monitor); crossing the hard threshold blocks new tool calls for that task and asks the human to raise the budget, split the task, or stop.
- **Why:** The playbook's tracing component calls for "budgets and alerts on overruns", and its token-economics section argues for stopping loops that no longer make measurable progress and comparing cost per accepted change, not per token. v1 measures cost but never acts on it.
- **Sketch:** a `budget` block in config (`task_tokens`, `session_tokens`, `soft_pct`); the PostToolUse dispatcher reads the running total for the active task from traces and injects a warning at the soft threshold; the PreToolUse gate returns `ask` with the reason at the hard threshold (never `deny`, so a human can always continue); receipts record budget vs. actual; `/sir:retro` flags tasks that overran.
- **Open questions:** reliable live token counts mid-turn (transcript usage lags one turn); budgets for parallel subagents (sum vs. per-agent); how to keep it from blocking a human-approved long task repeatedly.
- **Status:** deferred from v2 by the project owner (2026-10-17).


## Non-fiction book kit

- **What:** A kit for non-fiction books whose bible is a claims/sources ledger instead of characters, timeline and threads.
- **Why:** v3 ships fiction first; non-fiction needs different continuity: every factual claim must trace to a source.
- **Sketch:** `sources.yaml` + claim tags in the manuscript; a mechanical check that each tagged claim cites a known source; a fact-check reviewer replacing the continuity reviewer. Should need only a new `kit.yaml`, bible schemas and specialists — a test that the v3 kit format is really general.
- **Status:** deferred from v3 by the project owner (2026-10-17).
