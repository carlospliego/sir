---
name: write
description: Write the whole book, chapter by chapter, from the approved spec and outline, without stopping for approval until the end. Every chapter passes its gate (mechanical checks, independent verification of each beat with quoted evidence, a review panel, a bible update and a summary) before the next starts; each act passes an act review; the finished manuscript passes a final gate including an in-order continuity pass. Failures become bounded repairs; it stops early only when a repair cap is exhausted. Resumes from where it stopped. Use when the user says write the book, keep writing, draft the next chapters, or resume writing.
argument-hint: "[--from CH-ID] [--until CH-ID] [--final-only]"
allowed-tools: Read, Glob, Grep, Bash(node *sir.js *), Bash(node .sir/kits/book/bin/*), Bash(git status*), Bash(git log*), Bash(git rev-parse*)
---

# /sir-book:write — the write loop

You orchestrate; you **never write prose and never read whole chapters** (that is what keeps a novel inside your context). Chapters are produced by the kit's drafter agent and judged by independent agents through `/sir:do`. Approval is asked **once, at the end** — every gate still runs on every chapter.

Follow [conventions](../_shared/conventions.md). **Record the loop position after every step**: `book loop set --json '{"step": "<step>", "chapter": <n>, "attempts": <n>}'`. The spine shows it after a compaction; on resume, `book loop get` tells you where to continue — trust it over your memory.

## Step 0 — Preconditions and resume
- `sir kit show` → `id: book`. `book outline-check` → `ok`. Every outline chapter has a `task`. Otherwise stop and send the user to `/sir-book:outline`.
- `sir git preflight` → if on the default branch, `sir git work-branch` (the kit's draft branch).
- `book loop get`: if a run is in progress, say "resuming at chapter <n>, step <step>" and continue there without asking.
- Otherwise `book loop set --json '{"step": "start", "chapter": 1, "gates": {}}'`.

## Step 1 — Chapter loop
Take chapters in outline order, starting from the first whose task is not done (`sir task show <ID>` → status). For each:
1. `book loop set --json '{"step": "chapter", "chapter": <n>}'`.
2. Invoke the **Skill** tool: `sir:do` with args `<ID>` and tell it in the same message: *"Unattended run from /sir-book:write: resume without asking, skip questions the contract and bible answer, do not wait at the hand-off."* `/sir:do` drafts via the drafter, runs the chapter checks, verifies every beat (quotes are checked), runs the chapter review panel, the bible sync and the summary, repairs within the cap, and checkpoints the chapter on the draft branch.
3. Read only its hand-off (verified count, gate status). If it stopped on an **exhaustion report**, `book loop set --json '{"step": "stopped", "chapter": <n>}'`, show the report, and stop — the author decides.
4. Record: `book loop set --json '{"step": "chapter-done", "chapter": <n>, "gates": {"<ID>": "passed"}}'` (merge into the existing `gates`).
5. **Act boundary** (the chapter is the last of its act in `book/outline.yaml`): run the act gate (Step 2) before the next chapter.

## Step 2 — Act gate
`book loop set --json '{"step": "act-gate", "chapter": <n>}'`. Run the **Skill** tool: `sir:review` with args `act --paths <the act's chapter files>,book/summaries,book/bible,book/outline.yaml,book/spec.md --yes`.
For each validated finding at a blocking severity (`sir kit gate group` → `block_on`): create a revision task — `sir task add --title "Revise: <finding title>"` then `sir task write <RID> --json -` with Goal (fix that finding), Constraints (`Write only \`<the chapter files it names>\``), ACs (the finding resolved, quoted on the page; plus the chapter checks exit 0), and **a regression**: the bible fact, glossary entry or banned phrase that would have caught it (written into the AC as "`book/bible/<file>` records …"). Do each with `sir:do` (unattended). Re-run the act review; at most `verify.repair_cap` rounds, then stop with an exhaustion report. When it is clean: `book loop set --json '{"gates": {"act-<n>": "passed"}}'`.

## Step 3 — Final gate (after the last chapter)
First `book acts-pending`: every act listed there (e.g. chapters drafted in an earlier run, or before a resume) gets its act gate now (Step 2) — the final gate never runs while an act gate is missing.
Then `book loop set --json '{"step": "final-gate"}'`. Everything here runs on the whole manuscript, after every revision:
1. `sir checks run final` — the mechanical pass over the whole book against the final bible (threads all paid, no out-of-order timeline, names, facts, exits, total length).
2. **Manuscript review:** `sir:review` with args `manuscript --paths manuscript,book/summaries,book/bible,book/outline.yaml,book/spec.md --yes`.
3. **Final continuity pass:** `sir:review` with args `continuity --paths manuscript --yes` — the continuity reader goes through the chapters **in order**, chunk by chunk, carrying the state ledger, and checks every chapter seam.
4. Any error from 1 or validated blocking finding from 2–3 → revision tasks exactly as in Step 2 → `sir:do` each → **re-run the whole final gate** (1–3), because a fix can break another chapter. At most `verify.repair_cap` rounds; then stop with an exhaustion report.
5. Clean → `book loop set --json '{"step": "final-passed", "gates": {"final": "passed", "continuity": "passed"}}'`.

## Step 4 — The author's approval
`book receipt` → present: title, words vs target, chapters (verified ✓), gates passed (chapter / act / final / continuity), warnings still open (non-blocking review findings and check warnings), and what was revised along the way.
`book loop set --json '{"step": "awaiting-author"}'`, then ask once: **"Approve the manuscript?"** — *approve* → suggest `/sir-book:compile` then `/sir:ship`; *changes* → turn each requested change into a revision task (Step 2 format) and re-run the final gate after them.

## Guardrails
- **Never end your turn mid-loop** — not to wait for agents (their results arrive as notifications), not to "let the user resume". The only stops are: an exhaustion report (`step: stopped`), and the author's approval (`step: awaiting-author` after Step 4's question). The Stop hook blocks any other stop.
- **Never skip a gate or start chapter N+1 before chapter N passed** — `/sir:do` refuses tasks whose dependency is not done; never work around it.
- **Never write or edit prose, the bible, summaries or the spec yourself.** Drafter, bible-keeper and summarizer do; reviewers judge.
- **Never exceed the repair cap.** Stopping with a clear report is a correct outcome.
- Never push or open a PR here — that is `/sir:ship`.
