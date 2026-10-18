---
name: write
description: Write a whole book, chapter by chapter, from its approved spec and outline, without stopping for approval until the end. Every chapter passes its gate (mechanical checks, independent verification of each beat with quoted evidence, a review panel, a bible update and a summary) before the next starts; each act passes an act review; the finished manuscript passes a final gate including an in-order continuity pass; then a reader panel (editors and target readers, each on its own model) reads it, its serious or corroborated notes are revised automatically, and the author gets the book with the panel report. Failures become bounded repairs; it stops early only when a repair cap is exhausted. Resumes from where it stopped. Use when the user says write the book, keep writing, draft the next chapters, or resume writing.
argument-hint: "[--book <slug>] [--from CH-ID] [--until CH-ID] [--final-only]"
allowed-tools: Read, Glob, Grep, Bash(node *sir.js *), Bash(node .sir/kits/book/bin/*), Bash(git status*), Bash(git log*), Bash(git rev-parse*)
---

# /sir-book:write — the write loop

You orchestrate; you **never write prose and never read whole chapters** (that is what keeps a novel inside your context). Chapters are produced by the kit's drafter agent and judged by independent agents through `/sir:do`. Approval is asked **once, at the end** — every gate still runs on every chapter.

Follow [conventions](../_shared/conventions.md). One book at a time: `<slug>` is `--book`, else the active book (`book books`; several and none active → ask which). Pass `--book <slug>` to every `book` / `book-check` command. **Record the loop position after every step**: `book loop set --json '{"book": "<slug>", "step": "<step>", "chapter": <n>, "attempts": <n>}'`. The spine shows it after a compaction; on resume, `book loop get` tells you where to continue — trust it over your memory.

## Step 0 — Preconditions and resume
- `sir kit show` → `id: book`. `book outline-check --book <slug>` → `ok`. Every outline chapter has a `task`. Otherwise stop and send the user to `/sir-book:outline`.
- `book use <slug>` (the core's `final` check reads the active book) and `sir git work-branch --name book/<slug>` — each book is written (and shipped) on its own branch.
- `book loop get`: if a run for this book is in progress, say "resuming <slug> at chapter <n>, step <step>" and continue there without asking.
- Otherwise `book loop set --json '{"book": "<slug>", "step": "start", "chapter": 1, "gates": {}}'` (a loop for another book is archived).

## Step 1 — Chapter loop
Take chapters in outline order, starting from the first whose task is not done (`sir task show <ID>` → status). For each:
1. `book loop set --json '{"step": "chapter", "chapter": <n>}'`.
2. Invoke the **Skill** tool: `sir:do` with args `<ID>` and tell it in the same message: *"Unattended run from /sir-book:write: resume without asking, skip questions the contract and bible answer, do not wait at the hand-off."* `/sir:do` drafts via the drafter, runs the chapter checks, verifies every beat (quotes are checked), runs the chapter review panel, the bible sync and the summary, repairs within the cap, and checkpoints the chapter on the draft branch.
3. Read only its hand-off (verified count, gate status). If it stopped on an **exhaustion report**, `book loop set --json '{"step": "stopped", "chapter": <n>}'`, show the report, and stop — the author decides.
4. Record: `book loop set --json '{"step": "chapter-done", "chapter": <n>, "gates": {"<ID>": "passed"}}'` (merge into the existing `gates`).
5. **Act boundary** (the chapter is the last of its act in `books/<slug>/outline.yaml`): run the act gate (Step 2) before the next chapter.

## Step 2 — Act gate
`book loop set --json '{"step": "act-gate", "chapter": <n>}'`. Run the **Skill** tool: `sir:review` with args `act --paths <the act's chapter files>,books/<slug>/summaries,books/<slug>/bible,books/<slug>/outline.yaml,books/<slug>/spec.md,author --yes`.
For each validated finding at a blocking severity (`sir kit gate group` → `block_on`): create a revision task — `sir task add --title "Revise: <finding title>"` then `sir task write <RID> --json -` with Goal (fix that finding), Constraints (`Write only \`<the chapter files it names>\``), ACs (the finding resolved, quoted on the page; plus the chapter checks exit 0), and **a regression**: the bible fact, glossary entry or banned phrase that would have caught it (written into the AC as "`books/<slug>/bible/<file>` records …", or "`author/style.md` bans …" only if the author already listed it). Do each with `sir:do` (unattended). Re-run the act review; at most `verify.repair_cap` rounds, then stop with an exhaustion report. When it is clean: `book loop set --json '{"gates": {"act-<n>": "passed"}}'`.

## Step 3 — Final gate (after the last chapter)
First `book acts-pending --book <slug>`: every act listed there (e.g. chapters drafted in an earlier run, or before a resume) gets its act gate now (Step 2) — the final gate never runs while an act gate is missing.
Then `book loop set --json '{"step": "final-gate"}'`. Everything here runs on the whole manuscript, after every revision:
1. `sir checks run final` — the mechanical pass over the whole book against the final bible (threads all paid, no out-of-order timeline, names, facts, exits, total length).
2. **Manuscript review:** `sir:review` with args `manuscript --paths books/<slug>/manuscript,books/<slug>/summaries,books/<slug>/bible,books/<slug>/outline.yaml,books/<slug>/spec.md,author --yes`.
3. **Final continuity pass:** `sir:review` with args `continuity --paths books/<slug>/manuscript --yes` — the continuity reader goes through the chapters **in order**, chunk by chunk, carrying the state ledger, and checks every chapter seam. For a **series** book, paste `book series ledger start --book <slug>` → `ledger` as the first chunk's handoff (empty for the first book), so the book is checked against what earlier books established.
4. Any error from 1 or validated blocking finding from 2–3 → revision tasks exactly as in Step 2 → `sir:do` each → **re-run the whole final gate** (1–3), because a fix can break another chapter. At most `verify.repair_cap` rounds; then stop with an exhaustion report.
5. Clean → `book loop set --json '{"step": "final-passed", "gates": {"final": "passed", "continuity": "passed"}}'`; for a series book also `book series ledger save --book <slug>` (the next book's continuity pass starts from it).

## Step 4 — Reader panel (auto-revise, then report)
`book panel plan --book <slug>` → if `run_panel` is false (the panel already read this book `rounds` times), go to Step 5.
1. `book loop set --json '{"step": "panel"}'`. Run the **Skill** tool: `sir:review` with args `panel --paths books/<slug>/manuscript --yes`. Its roster is the author's panel (`author/panel.yaml`) plus one target reader per persona the book is for; each reviewer runs on **its own `model`** (pass it to the Agent call) and reads the book in order, chunk by chunk, with its reading notes as the handoff. Run the reviewers' chunk loops in parallel with each other (one Agent message per round, one chunk per reviewer), never two chunks of the same reviewer at once.
2. `book loop set --json '{"panel_rounds": <rounds_done + 1>}'`, then `book panel plan --book <slug>` → `auto_revise` (validated notes that are critical/high, or raised by two or more reviewers) and `report_only`.
3. For each `auto_revise` note: a revision task exactly as in Step 2 (Goal: the note's fix; the quoted passage; Constraints: only the chapter it names; a regression where one fits) → `sir:do` (unattended). Record `{"<note id>": "<task id>"}` as you go.
4. If anything was revised: **re-run the final gate** (Step 3, from item 1) — a revision can break continuity. Its own repair cap applies. The panel itself does not re-run (`rounds`).
5. `book panel report --book <slug> --json '{"<note id>": "<task id>", …}'` → `books/<slug>/feedback/panel-<date>.md` (revised notes, then every remaining note ranked and grouped by reviewer, each with its quote, the reader's experience and the fix). Then `book loop set --json '{"gates": {"panel": "read"}}'`.

## Step 5 — The author's approval
`book receipt --book <slug>` → present: title, words vs target, chapters (verified ✓), gates passed (chapter / act / final / continuity / panel), what was revised along the way (continuity and panel), the panel report path with its top remaining notes (one line each, by reviewer), and warnings still open.
`book loop set --json '{"step": "awaiting-author"}'`, then ask once: **"Approve the manuscript?"** — *approve* → suggest `/sir-book:compile` then `/sir:ship`; *changes* (e.g. "apply notes 3 and 5 from the panel report") → turn each into a revision task (Step 2 format) and re-run the final gate after them.

## Guardrails
- **Never end your turn mid-loop** — not to wait for agents (their results arrive as notifications), not to "let the user resume". The only stops are: an exhaustion report (`step: stopped`), and the author's approval (`step: awaiting-author` after Step 5's question). The Stop hook blocks any other stop.
- **Never skip a gate or start chapter N+1 before chapter N passed** — `/sir:do` refuses tasks whose dependency is not done; never work around it.
- **Never write or edit prose, the bible, summaries, the spec or `author/` yourself.** Drafter, bible-keeper and summarizer do; reviewers judge.
- **Never exceed the repair cap.** Stopping with a clear report is a correct outcome.
- Never push or open a PR here — that is `/sir:ship`.
