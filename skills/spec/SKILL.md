---
name: spec
description: Write the product spec for a new project or a feature - the what and why that /sir:plan initiative and /sir:build start from. Reads the repo and any draft, interviews the user one question at a time, writes docs/<name>.md (or docs/features/<name>.md) with numbered, testable requirements, decisions already made, non-goals and constraints, checks it mechanically, runs an independent /sir:review spec pass and applies the findings that hold, then hands off. Never writes stories, tasks or code. Use when the user wants to write, draft, finish or review a spec, PRD or requirements doc for a project or feature.
argument-hint: "<name> | <path to a draft or spec>"
allowed-tools: Read, Glob, Grep, Write, Edit, Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/sir.js" *), Bash(node ${CLAUDE_PLUGIN_ROOT}/bin/sir.js *), Bash(git ls-files*), Bash(git diff*), Bash(git log*), Bash(git status*), Bash(git show*)
---

# /sir:spec — the product spec

The spec says **what** to build and **why**. `/sir:plan` and `/sir:build` turn it into user stories, acceptance criteria, tasks and code, so this skill writes no user stories, acceptance criteria, plan, tasks or code: only the spec file.

Follow [shared conventions](../_shared/conventions.md). `sir` = `node "${CLAUDE_PLUGIN_ROOT}/bin/sir.js"`.

## Step 0 — Start
1. **Project or feature.** Run `git ls-files`. Application code (anything outside `docs/`, `work/`, `.sir/`, `.claude/`, `CLAUDE.md`, `README*`, `.gitignore`) means this is a **feature** on an existing project; otherwise a **new project**.
2. **The argument:**
   - **A name** (lowercase kebab-case): run `sir spec new <name> [--feature]` (`--feature` for a feature). It scaffolds `docs/<name>.md` or `docs/features/<name>.md` from the template and never overwrites. `created: false` means the spec exists: resume it.
   - **A path to a spec this skill wrote** (it has the template's `##` sections): resume it. Go to Step 3 with its current text, then continue from there.
   - **A path to any other draft** (notes, a PRD, a doc exported from another tool): read it, propose a kebab-case name from its title as the recommended answer to one question, then run `sir spec new <name> [--feature]` and carry the draft's content into the new file.
3. A "not initialized" error means `/sir:init` has not run: tell the user to run it and stop.

## Step 1 — Context (read-only)
Read the draft (if any), the other specs in `docs/`, and what is in `docs/design/`. For a feature, also sweep the code it touches (Glob/Grep, the key files, `git log` on them) so you can name what exists. Do not ask what you can read.

## Step 2 — Interview, one at a time
Ask **one question at a time**, each with a recommended answer when there is a sensible default, until every section below is answered; at most 15 questions in all. Skip what the draft or the code already answers, and ask a follow-up when an answer opens a gap. Cover, in this order:
1. **Goal**, and how the user will know it worked (a number where one exists).
2. **Users and their main flows.**
3. **Requirements:** draft them yourself from the answers so far, show them as `R-n` lines, and ask which are wrong or missing.
4. **Edge cases and failure states** for each main flow: errors, empty states, no network, interrupted or repeated actions, limits.
5. **Data:** what is stored, where, for how long, and what happens on update or reinstall.
6. **Accounts and privacy:** sign-in, personal data, what leaves the device.
7. **Platforms and devices:** targets, oldest supported version, screen sizes, accessibility.
8. **Decisions already made:** language, frameworks, storage, services, anything settled.
9. **Non-goals.**
10. **Constraints:** performance with numbers, cost, allowed or banned dependencies.
11. **Design:** does it have UI, and which files in `docs/design/` show which requirement?
12. **"Anything else** a builder should know that we haven't covered?"

Topics that don't apply (no UI, no accounts) take one line, not a question. "You decide" or "use your recommendation" → state the assumption in one line and write it under Decisions already made. Never invent numbers or business facts: what the user does not know goes in Open questions.

## Step 3 — Write and check
Write the spec into the path from Step 0 with Write and Edit, keeping the template's sections in order: Goal, Users and main flows, Requirements, Decisions already made, Non-goals, Constraints, Open questions.
- **Requirements:** one `- R-n: …` line each, numbered in order, each observable, so a test or check could fail without it: a value, a screen, a command's output, a file. Add `Design: docs/design/<file>` to a requirement only for a file that exists.
- **Decisions already made** is the most valuable section: every settled choice here is one fewer question or silent assumption in the build.

Run `sir spec check <path>`. Fix every error. For each warning, tighten the requirement or tell the user in one line why it stands. Repeat until `ok` is true.

## Step 4 — Independent review
Read `${CLAUDE_PLUGIN_ROOT}/skills/review/SKILL.md` and follow it in this turn for `spec --paths <path> --yes`. Its specialists and validators are separate agents, so the review is independent of you, the writer.

For each validated finding, either apply it or reject it with a one-line reason (scope creep, complexity the goal does not need, already covered). Ask the user, one question at a time, only when a finding changes product behaviour, scope or architecture. Then run `sir spec check <path>` again until `ok` is true.

## Step 5 — Approve
Show the spec, the findings applied and rejected (one line each) and the open questions left, then ask **"approve, edit, or redo?"**. On edit, apply the changes, re-run Step 3's check and ask again.

## Step 6 — Hand off
End with this shape, and start nothing:

**`<path>` — `<title>`** · `<n>` requirements · `<k>` open questions
1. **Commit it yourself.** sir does not commit outside a build, and `/sir:build` will not start while tracked files have uncommitted changes.
2. **UI with no designs yet:** design it, export the screens to `docs/design/` (a feature: `docs/design/<name>/`), add `Design:` lines to the requirements, then run `/sir:spec <path>` again to re-check.
3. **Next command:**
   - New project: `/sir:plan initiative <name>`, with source `<path>` and `docs/design/`. It writes the architecture, the roadmap and one brief per feature. If the repo has no code yet, say so: the initiative makes the roadmap's first feature `scaffold` (a skeleton with working test, lint and build commands), and after that build merges, run `/sir:init` again so it picks them up.
   - Feature: `/sir:build docs/features/<name>.md`. For risky code, run `/sir:plan feature <name>` first to approve the plan.

## Guardrails
- **What and why only.** No user stories, acceptance criteria, plan, tasks, phases or code.
- **Never commit or push.** Write only the spec file; the review writes its own records under `.sir/`.
- **Never overwrite** an existing file you did not create in this run without asking.
- **Never invent numbers or business facts.** Ask, or list them under Open questions.
- **Never apply a finding the validators did not uphold**, and never drop one silently: apply it or reject it with a reason.
