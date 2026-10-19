---
name: write
description: Write a whole book, chapter by chapter, from its approved spec and outline, without stopping for approval until the end. Every chapter passes its gate (mechanical checks, independent verification of each beat with quoted evidence, a review panel, a bible update and a summary) before the next starts; each act passes an act review; the finished manuscript passes a final gate including an in-order continuity pass; then a reader panel (editors and target readers, each on its own model) reads it, its serious or corroborated notes are revised automatically, and the author gets the book with the panel report. Failures become bounded repairs; it stops early only when a repair cap is exhausted. Resumes from where it stopped. Use when the user says write the book, keep writing, draft the next chapters, or resume writing.
argument-hint: "[--book <slug>] [--from CH-ID] [--until CH-ID] [--final-only] [--unattended]"
allowed-tools: Read, Glob, Grep, Agent, Bash(node *sir.js *), Bash(node .sir/kits/book/bin/*), Bash(git status*), Bash(git log*), Bash(git rev-parse*)
---

# /sir-book:write — the write loop

You orchestrate a loop of **units**: one chapter's gate, an act gate, the final gate, the reader panel. You run **none of them yourself**: each unit runs in a fresh **`sir-book:gate-runner`** agent, in its own context, which spawns the drafter, verifiers, reviewers and validators and hands back a few lines of JSON. You keep only those hand-offs — that is what keeps a 30-chapter novel inside your context with few or no compactions. You **never read prose, never invoke `sir:do` or `sir:review` yourself**, and never write anything but loop state — not the manuscript, bible, summaries, outline, contracts, a spec or `author/`. Approval is asked **once, at the end** — every gate still runs on every chapter.

Follow [conventions](../_shared/conventions.md). One book at a time: `<slug>` is `--book`, else the active book (`book books`; several and none active → ask which). Pass `--book <slug>` to every `book` / `book-check` command. **Record the loop position after every step**: `book loop set --json '{"book": "<slug>", "step": "<step>", "chapter": <n>}'`. The spine shows it after a compaction; on resume, `book loop get` tells you where to continue — trust it over your memory.

## Running a unit
Spawn **one** `sir-book:gate-runner` agent (foreground — wait for it; never end your turn while it runs) with the prompt: *"Unit: <unit>. Book: <slug>. Repair cap: <verify.repair_cap from `sir kit show`>. Unattended run from /sir-book:write."* It returns one JSON hand-off: `status` (`passed` | `stopped` | `blocked`), a two-sentence `summary`, `revisions`, and for the panel its report. Keep the hand-off; do not ask it for more. If it returns malformed output, re-spawn it once with the error (the work it did is in files, so it resumes).
- `stopped` → `book loop set --json '{"step": "stopped", "chapter": <n>}'`, show its exhaustion report, and stop — the author decides.
- `blocked` → show the reason and stop with `step: stopped`.
- A hand-off that reports something left to fix (an outline conflict, a stray task, an unplanned thread) → **re-spawn a gate-runner for the same unit** with *"Finish: <what it reported>"* added to the prompt. Never fix it yourself: while the loop runs, the policy gate lets you write only `.sir/` (loop state) and denies inline scripts.

## Through usage limits
A long book outlasts the account's usage limit, and the loop **continues by itself** after each reset — nobody has to type "continue":
- **Automatic:** when this session hits the usage limit mid-loop, the sir core's StopFailure hook hands the loop to `sir loop run` in the background. It waits for the reset, then continues the book from its loop state in fresh headless sessions (waiting again at each later limit) until the loop is idle. It steps aside if the loop is resumed elsewhere first (this session continuing, or the author). It keeps running after Claude Code is closed; the computer must stay awake.
- **Unattended from the start (`--unattended`, or whenever the author asks to run it in the background):** `sir loop run --detach -- --book <slug>`, then stop — the background run carries the loop, so do not also run it here.
When you start (or resume) a book in an interactive session, tell the author once, in one line, that it continues by itself after a usage limit. The log is `.sir/runs/autorun.log`, `sir loop status` shows where it is (`waiting_until` while it waits for a reset), and at the end (`awaiting-author`) they approve by resuming the session it names (`claude --resume <id>`) or by running `/sir-book:write` again.

## Step 0 — Preconditions and resume
- `sir loop status`: when `driven_here` is true you are that background run — carry on. Otherwise, if a background run is `running`: while it only waits for a reset (`waiting_until` set), the author has taken over — `sir loop stop --reason "resumed in the author's session"` and continue here; while it is writing, do not start a second loop on the same book — tell the author it is going (its step) and stop. — tell the author it is going (its step, and `waiting_until` if it is waiting for a reset) and stop.
- `sir kit show` → `id: book`. `book outline-check --book <slug>` → `ok`. Every outline chapter has a `task`. Otherwise stop and send the user to `/sir-book:outline`.
- `book use <slug>` and `sir git work-branch --name book/<slug>` — each book is written (and shipped) on its own branch.
- `book loop get`: if a run for this book is in progress, say "resuming <slug> at chapter <n>, step <step>" and continue there without asking (re-run the unit that was in progress — it resumes from its files).
- Otherwise `book loop set --json '{"book": "<slug>", "step": "start", "chapter": 1, "gates": {}}'` (a loop for another book is archived).

## Step 1 — Chapters, in outline order
From the first chapter whose task is not done (`sir task show <ID>` → status), for each chapter:
1. `book loop set --json '{"step": "chapter", "chapter": <n>}'` → run unit `chapter <ID>`.
2. `passed` → `book loop set --json '{"step": "chapter-done", "chapter": <n>, "gates": {"<ID>": "passed"}}'`.
3. **Act boundary** (the chapter is the last of its act in `books/<slug>/outline.yaml`): `book loop set --json '{"step": "act-gate", "chapter": <n>}'` → unit `act <a>` → `passed` → `book loop set --json '{"gates": {"act-<a>": "passed"}}'`.

## Step 2 — Final gate (after the last chapter)
Every act in `book acts-pending --book <slug>` gets its act unit first — the final gate never runs while an act gate is missing. Then `book loop set --json '{"step": "final-gate"}'` → unit `final` → `passed` → `book loop set --json '{"step": "final-passed", "gates": {"final": "passed", "continuity": "passed"}}'`.

## Step 3 — Reader panel (auto-revise, then report)
`book panel plan --book <slug>` → if `run_panel` is true: `book loop set --json '{"step": "panel"}'` → unit `panel` (the panel reads the book, its critical/high or corroborated notes are revised and the final gate re-runs, the rest go to the report) → `passed` → `book loop set --json '{"step": "final-passed", "gates": {"panel": "read"}}'`.

## Step 4 — The author's approval
`book receipt --book <slug>` → present: title, words vs target, chapters (verified ✓), gates passed (chapter / act / final / continuity / panel), what was revised along the way (from the hand-offs' `revisions`), the panel report path with its top remaining notes (one line each), and warnings still open.
`book loop set --json '{"step": "awaiting-author"}'`, then ask once: **"Approve the manuscript?"** — *approve* → suggest `/sir-book:compile` then `/sir:ship`; *changes* (e.g. "apply notes 3 and 5 from the panel report") → `book loop set --json '{"step": "final-gate"}'` and run unit `final` with the requested changes listed in its prompt as revisions to make first.

## Guardrails
- **Never end your turn mid-loop** — not to wait for agents, not to "let the user resume". The only stops are: an exhaustion report (`step: stopped`), and the author's approval (`step: awaiting-author` after Step 4's question). The Stop hook blocks any other stop.
- **Never run a gate inline.** Every chapter, act, final and panel unit runs in a `sir-book:gate-runner`; you never invoke `sir:do` or `sir:review` here.
- **Never skip a gate or start chapter N+1 before chapter N passed** — `/sir:do` refuses tasks whose dependency is not done; never work around it.
- **Never write or edit anything but loop state yourself** — not prose, the bible, summaries, the outline, contracts, `work/`, the spec or `author/` — and never read whole chapters. The policy gate enforces it while the loop runs (`loop.orchestrator_writes` in the kit).
- Never push or open a PR here — that is `/sir:ship`.
