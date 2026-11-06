---
name: plan
description: Plan work before any code is written. "plan feature <slug>" runs gated phases - read-only context sweep, discovery questions, spec.md (user stories with falsifiable acceptance criteria), plan.md (approach, risks, test strategy), tasks.json (dependency-ordered tasks covering every criterion) - checks traceability, then imports the tasks as /sir:do-ready contracts. "plan initiative <slug>" writes project, architecture, roadmap and verification docs for larger efforts. Never writes code. Use when the user wants to plan, spec, scope, design, or break down a feature, epic, or project.
argument-hint: "feature <slug> | initiative <slug>"
allowed-tools: Read, Glob, Grep, Write, Edit, Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/sir.js" *), Bash(node ${CLAUDE_PLUGIN_ROOT}/bin/sir.js *), Bash(git log*), Bash(git ls-files*), Bash(git show*)
---

# /sir:plan — spec → plan → tasks, gated

Plan-only: **never write or change code.** Each phase ends at a user gate: show the artifact, ask **"approve, edit, or redo?"**, and only advance on approve.

Follow [shared conventions](../_shared/conventions.md). `sir` = `node "${CLAUDE_PLUGIN_ROOT}/bin/sir.js"`.

## feature <slug>
`sir plan new feature <slug>` (creates `work/specs/<slug>/spec.md` and `plan.md` from templates; existing files are kept — if they exist, resume at the first unapproved phase).

**Phase 0 — Context (read-only).** Sweep what the feature touches: Glob/Grep for related modules, read the key files, `git log` on them, existing specs in `work/specs/`. Write a short "Context" note (bullets with `file:line` citations) at the top of plan.md's Approach section later; keep it in mind now. Do not ask what you can read.

**Phase 1 — Discovery.** At most 8 questions, **one at a time**: problem and who has it, desired outcome and success metric, scope and non-goals, constraints (deadline, compliance, compatibility), edge cases that matter. "Use your best judgment" → state the assumption (it goes into Constraints & assumptions).

**Phase 2 — spec.md.** Fill the template: Problem, Goals/non-goals, User stories (`### US-n — title`, "As a… I want… so that…", then `- AC-n.m: <falsifiable result>`), Constraints & assumptions, Success metrics, Open questions. Every AC names an observable result. Gate.

**Phase 3 — plan.md.** Approach (with the Phase 0 context citations), Components & changes (each row names the story it serves), Data & interfaces, Risks & rollback, Test strategy (how each AC is verified, with the command), Sequencing. Gate.

**Phase 4 — tasks.json.** Write `work/specs/<slug>/tasks.json` (schema: `schemas/tasks.schema.json` in the plugin):
```json
{"feature": "<slug>", "spec": "spec.md", "tasks": [
  {"id": "T-01", "title": "...", "goal": "...", "story_refs": ["US-1"], "covers": ["AC-1.1"],
   "plan": "1. ...\n2. ...", "acceptance_criteria": ["..."], "depends_on": [], "complexity": "S"}]}
```
Rules: every spec AC appears in some task's `covers`; each task is verifiable on its own and small enough for one `/sir:do` (split L tasks); `depends_on` only points backwards.
Run `sir plan check <slug>` and fix every error (warnings: tighten or explain). Show the task list. Gate.

**Phase 5 — Import & hand off.** `sir plan import <slug>` creates one contract per task in `work/tasks/` (dependency order, ids mapped, idempotent). Report the created ids, then offer — do not start —:
`/sir:review spec --spec <slug>` and `/sir:review plan --spec <slug>` (adversarial document reviews), then `/sir:do next`.

## initiative <slug>
`sir plan new initiative <slug>` → `work/initiatives/<slug>/`. Same discipline, four gated phases: **project.md** (why now, measurable outcomes, scope, decision owners) → **architecture.md** (current system cited from code, target design, decisions with alternatives, NFRs with numbers) → **roadmap.md** (phases with exit criteria; each feature becomes a `/sir:plan feature <slug>` later) → **verification.md** (how each outcome is measured, rollout, rollback). Offer `/sir:review spec --paths <files>` at the end.

## Guardrails
- **Never write code** or run anything that changes the repo beyond `work/specs|initiatives/` and the CLI's imports.
- **One gate at a time**; never skip an approval.
- **Never invent numbers or business facts** (thresholds, SLAs, metrics) — ask, or mark them as open questions.
