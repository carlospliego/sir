---
name: plan
description: Plan work before any code is written. "plan feature <slug>" runs gated phases - read-only context sweep, discovery questions, spec.md (user stories with falsifiable acceptance criteria), plan.md (approach, risks, test strategy), tasks.json (dependency-ordered tasks covering every criterion) - checks traceability, then imports the tasks as /sir:do-ready contracts. "plan initiative <slug>" writes project, architecture, roadmap and verification docs for larger efforts. Never writes code. Use when the user wants to plan, spec, scope, design, or break down a feature, epic, or project.
argument-hint: "feature <slug> | initiative <slug>"
allowed-tools: Read, Glob, Grep, Write, Edit, Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/sir.js" *), Bash(node ${CLAUDE_PLUGIN_ROOT}/bin/sir.js *), Bash(git log*), Bash(git ls-files*), Bash(git show*)
---

# /sir:plan — spec → plan → tasks, gated

Plan-only: **never write or change code.** Each phase ends at a user gate: show the artifact, ask **"approve, edit, or redo?"**, and only advance on approve. **Record each spec and plan approval right after the user gives it**, before anything else, so a resumed session knows where it stopped: the record (gate, time, the artifact's content hash, HEAD) goes in `work/specs/<slug>/approvals.json` and is committed with the plan.

Follow [shared conventions](../_shared/conventions.md). `sir` = `node "${CLAUDE_PLUGIN_ROOT}/bin/sir.js"`.

## feature <slug>
`sir plan new feature <slug>` (creates `work/specs/<slug>/spec.md` and `plan.md` from templates; existing files are kept).
**Resume:** if the files already existed, run `sir plan status <slug>` and resume at its `next` stage (`spec` → Phase 2, `plan` → Phase 3, `tasks` → Phase 4, `done` → already imported, report the ids). A gate whose status is `changed_since_approval` was edited after approval: show the artifact and run its gate again. Never infer approvals from logs or from the files on disk. If `head.recheck_citations` is true (HEAD moved since the last approval and code outside sir state changed: `head.files_changed`), re-run the Phase 0 citation check before the next gate: re-read every `file:line` the spec and plan cite, fix the citations that drifted, and say what changed.

**Phase 0 — Context (read-only).** Sweep what the feature touches: Glob/Grep for related modules, read the key files, `git log` on them, existing specs in `work/specs/`. Write a short "Context" note (bullets with `file:line` citations) at the top of plan.md's Approach section later; keep it in mind now. Do not ask what you can read.

**Phase 1 — Discovery.** At most 8 questions, **one at a time**: problem and who has it, desired outcome and success metric, scope and non-goals, constraints (deadline, compliance, compatibility), edge cases that matter. "Use your best judgment" → state the assumption (it goes into Constraints & assumptions).

**Phase 2 — spec.md.** Fill the template: Problem, Goals/non-goals, User stories (`### US-n — title`, "As a… I want… so that…", then `- AC-n.m: <falsifiable result>`), Constraints & assumptions, Success metrics, Open questions. Every AC names an observable result. Gate; on approve, run `sir plan approve <slug> spec` at once.

**Phase 3 — plan.md.** Approach (with the Phase 0 context citations), Components & changes (each row names the story it serves), Data & interfaces, Risks & rollback, Test strategy (how each AC is verified, with the command), Sequencing. Gate; on approve, run `sir plan approve <slug> plan` at once (it refuses unless the current spec.md is approved).

**Phase 4 — tasks.json.** Write `work/specs/<slug>/tasks.json` (schema: `schemas/tasks.schema.json` in the plugin):
```json
{"feature": "<slug>", "spec": "spec.md", "tasks": [
  {"id": "T-01", "title": "...", "goal": "...", "story_refs": ["US-1"], "covers": ["AC-1.1"],
   "plan": "1. ...\n2. ...", "acceptance_criteria": ["..."], "depends_on": [], "tests_to_change": [], "complexity": "S"}]}
```
A criterion only a committed revision can pass (a CI target such as `make ci-local`, an empty porcelain status, a clean tree) is written `{"text": "...", "enumerate": "<the command it names>", "after": "commit"}`, which renders as the sub-bullets `- enumerate:` and `- after: commit`: sir runs it on the task's commit, since a task cannot commit before its criteria pass. Prefer a criterion that holds before the commit; `sir plan check` warns about one left unmarked.
Rules: every spec AC appears in some task's `covers`; each task is verifiable on its own and small enough for one `/sir:do` (split L tasks); `depends_on` only points backwards. `tests_to_change` lists the existing test files (repo-relative) whose assertions the task must change because the behavior they check changes: find them with `sir graph find <symbol>` for each symbol the plan changes. Inside the task worktree the gate denies edits to every other existing test; new test files never need listing.
Run `sir plan check <slug>` and fix every error (warnings: tighten or explain). Show the task list. Gate.

**Phase 5 — Import & hand off.** `sir plan import <slug>` creates one contract per task in `work/tasks/` (dependency order, ids mapped, idempotent). Report the created ids, then offer — do not start —:
`/sir:review spec --spec <slug>` and `/sir:review plan --spec <slug>` (adversarial document reviews), then `/sir:do next`.

## initiative <slug>
`sir plan new initiative <slug>` → `work/initiatives/<slug>/`. Same discipline, four gated phases: **project.md** (why now, measurable outcomes, scope, decision owners) → **architecture.md** (current system cited from code, target design, decisions with alternatives, NFRs with numbers) → **roadmap.md** (phases with exit criteria; the Features column lists each phase's features as lowercase kebab-case slugs, one PR each, and Depends on lists earlier phase numbers) If the repo has no application code yet, propose phase 1 as a single feature `scaffold`: a skeleton following architecture.md with test, lint and build commands that run from the command line, since every later build is checked with them; after it merges, the user runs `/sir:init` again. → **verification.md** (how each outcome is measured, rollout, rollback). When the user names a source spec or design (for example `docs/<app>.md`, `docs/design/`), read it in Phase 0 and pass it as `--source` below.

**Briefs.** After verification.md is approved, run `sir plan briefs <slug> --source <the source paths, comma-separated>` (omit `--source` when there is none). It writes one `work/briefs/<feature>.md` per feature in the roadmap, linking the source, the initiative docs and the features it depends on, and never overwrites a brief that exists. On `ok: false`, fix roadmap.md as its `errors` say (with the user, if it changes the approved roadmap) and run it again. Then report the briefs in `commands` order: each line is the `/sir:build work/briefs/<feature>.md` the user types, one at a time, merging each PR before the next. Or, to build them all unattended, `/sir:yolo <slug>` (it merges each green PR itself). Offer `/sir:review spec --paths <files>` for the initiative docs; start nothing.

## Guardrails
- **Never write code** or run anything that changes the repo beyond `work/specs|initiatives|briefs/` and the CLI's imports.
- **One gate at a time**; never skip an approval, and never record one the user did not give.
- **Never invent numbers or business facts** (thresholds, SLAs, metrics) — ask, or mark them as open questions.

## Build mode
When [/sir:build](../build/SKILL.md) runs this stage: `feature <slug>`, the build's brief, and resume at the stage `sir build status` named. These override the named steps; the rest runs as written, Phase 0 included. `/sir:build` starting the build is the approval of every gate below.
- **Phase 1:** the brief replaces the interview. Read it, finish Phase 0, then put **every** question for the spec and the plan (scope, edge cases, interfaces, test approach) in **one numbered list**, each with your recommended answer, and ask it **once**. That is the only question round of the whole build. No question → skip the round.
- **Under /sir:yolo** (`sir build status` has `yolo` set): there is no question round. Every question in the list takes its recommended answer and is recorded as below; one with no sensible recommendation goes in Open questions.
- **Answers:** put the user's answers in the spec's Constraints & assumptions. Each question the user leaves to you ("you decide", "use your recommendations", no answer) takes its recommendation and is recorded: write `{"stage": "plan", "question", "answer", "why"}` to `.sir/runs/input/assume-<n>.json` and run `sir build assume <slug> --json .sir/runs/input/assume-<n>.json`. A question that comes up after the round is never asked: take its recommendation and record it the same way; one with no sensible recommendation goes in Open questions.
- **Phases 2 and 3:** no gate waits. Write spec.md, run `sir plan approve <slug> spec`; write plan.md, run `sir plan approve <slug> plan`.
- **Phase 4:** write tasks.json and run `sir plan check <slug>` until it has no errors; no gate.
- **Phase 5:** run `sir plan import <slug>`, offer nothing, and return to the build loop.
