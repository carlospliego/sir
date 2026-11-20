---
name: task
description: Create and manage sir task contracts. "task add" interviews the user one question at a time and writes a contract with falsifiable acceptance criteria to work/tasks/ plus an entry in work/todo.md; "task next" ranks what is ready to work on; "task list" and "task show <ID>" report status. Use when the user wants to add, capture, file, or log a task, bug, or change, asks what to work on next, or asks about a task id.
argument-hint: "add [title] | next [N] | list | show <ID>"
allowed-tools: Read, Glob, Grep, Write, Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/sir.js" *), Bash(node ${CLAUDE_PLUGIN_ROOT}/bin/sir.js *), Bash(git log*), Bash(git status*)
---

# /sir:task — task contracts

A task contract is the definition of done agreed **before** any code is written: Goal, Inputs, Constraints, Plan, falsifiable Acceptance Criteria (ACs), and dependencies. `/sir:do` refuses to execute a task whose contract has lint errors.

Follow [shared conventions](../_shared/conventions.md). CLI: `node "${CLAUDE_PLUGIN_ROOT}/bin/sir.js"` (below: `sir`).
If the CLI says the repo is not initialized, tell the user to run `/sir:init` and stop.

## `add [title]`
Interview **one question at a time**, in this order. Skip any question the user already answered in their request.
1. **Goal** — what should change and why it matters (business/user context, not implementation).
2. **Inputs** — relevant files, links, prior decisions. Offer to find them yourself (read-only Glob/Grep) and confirm what you found.
3. **Constraints** — scope limits, areas not to touch, allowed actions. "None" is fine.
4. **Acceptance criteria** — draft 2–5 ACs yourself from the goal and inputs, then ask the user to accept or edit. Each AC must name an observable result: a command outcome, a value, a file state, a response, a behavior a test can check. Reject vague wording ("works well", "is clean").
   - An AC may carry a deterministic gate line `- enumerate: \`<command>\`` (exit 0 = pass). **Only add one when the user writes it or explicitly approves the exact command.**
   - A criterion that only a committed revision can pass (a CI target such as `make ci-local`, an empty porcelain status, a clean tree, a command that stashes or archives the tree) can never pass before the task commits. Mark it with a second sub-bullet `- after: commit` under its `- enumerate:` line (in the JSON, `"after": "commit"` next to `"enumerate"`): sir runs that command on the task's commit (`sir task commit`), and a failure undoes the commit, keeping the changes. It needs an enumerate command, the one the criterion names; without one it is a lint error, and `sir task add` warns about such a criterion left unmarked. Or reword it to hold before the commit.
5. **Plan** — draft numbered steps yourself (you may read code); show them; the user may edit.
6. **Depends on** — ask only if other open tasks look related (`sir task list --open`).

Then write it: save the contract with the Write tool to `.sir/runs/input/task.json`:
```json
{"title": "...", "goal": "...", "inputs": "...", "constraints": "...", "plan": "1. ...\n2. ...",
 "acceptance_criteria": ["...", {"text": "...", "enumerate": "..."}, {"text": "...", "enumerate": "...", "after": "commit"}], "depends_on": []}
```
and run `sir task add --json .sir/runs/input/task.json`.
- If the result has `errors`, fix them with the user and retry. Never pass `--force` unless the user explicitly wants a draft.
- If it has `warnings`, show them and ask once whether to tighten the ACs.
- For a quick capture with no contract yet, `sir task add --title "..."` records the entry; it reports `needs_plan: true`, `sir task next` lists it under needs plan (never ready), and `/sir:do <ID>` plans it later.

Hand off: **`<ID> — <title>`**, contract path, todo updated, and "run `/sir:do <ID>` to execute".

## `next [N]`
Run `sir task next N` and present three groups: **ready** (valid contract, deps met), **needs plan** (with the reason), **blocked** (waiting on which ids). Recommend the first ready id and offer `/sir:do <ID>`. Do not start it unasked.

## `list` / `show <ID>`
`sir task list --open` (or without `--open`), `sir task show <ID>` — summarize; show lint errors/warnings if any.

## Guardrails
- **Never edit `work/todo.md` by hand**; ids are allocated under a lock by the CLI.
- **Never renumber or reuse ids.**
- **Never mark an AC checked here** — only `/sir:verify` does that, with evidence.
