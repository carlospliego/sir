---
name: retro
description: Turn recurring failures into permanent fixes. Mines sir's own records (policy decisions, traces, verification history, receipts, review ledgers) plus corrections from this session, classifies each signal with the failure-class map (missing context, wrong tool, bad output, repeated loop, unsafe action, lost decision, unknown), and proposes exactly one fix per signal - a test, an enumerate gate, a policy rule, a skill or CLAUDE.md line, or a path-keyed lesson. Applies only what the user approves. Use after a task, a rough session, or periodically, when the user says retro, lessons learned, "why does this keep happening", or "improve the harness".
argument-hint: "[--since YYYY-MM-DD]"
allowed-tools: Read, Glob, Grep, Write, Edit, Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/sir.js" *), Bash(node ${CLAUDE_PLUGIN_ROOT}/bin/sir.js *), Bash(git log*)
---

# /sir:retro — fix the class of failure, not the run

Follow [shared conventions](../_shared/conventions.md). `sir` = `node "${CLAUDE_PLUGIN_ROOT}/bin/sir.js"`.

## Step 1 — Gather signals
1. `sir retro signals [--since …]` — deterministic signals, each with `class`, `count`, `evidence`, `fix`, `target`.
2. Add signals from this conversation that the records cannot see: user corrections ("no, do X"), clarifying questions you had to ask, repeated approvals, wasted tool calls. Classify each the same way.
3. Decide each signal's **scope**: `project` when the fix belongs in this repo, `sir` when sir itself caused it or should have caught it (one of sir's commands, rules, skills or settings misbehaved). `sir retro signals` suggests one; correct it when the evidence says otherwise.
Keep the **top 5** by count and impact. Fewer, real fixes beat many speculative ones. A signal the owner declined before is left out until it grows (`declined_hidden`); never propose it again unasked. One with `previously` set was decided before: say so.

## Step 2 — One proposal per signal, one at a time
For each signal show: evidence → class → the single proposed change, concretely (the file and the exact text/diff). Map:
| Class | Change |
|---|---|
| missing-context | `sir lessons add --json {"area": "<signal area or path glob>", "lesson": "<the insight that made it pass, as a rule>", "source": "<ID>"}` or a one-line CLAUDE.md pointer |
| wrong-tool | sharper wording in the relevant skill/agent description or CLAUDE.md |
| bad-output | a regression test, or an `enumerate:` gate the user writes for the contract |
| repeated-loop | lower `verify.repair_cap`, or split the task (`/sir:task add`) |
| unsafe-action | a rule or protected path for `.sir/policy.yaml` — **show the YAML; the user edits the file** (the agent can never write policy) |
| lost-decision | record it in the task contract's Constraints or as a lesson |
| unknown | a trace or check where it failed (describe; implement only on approval) |

A `sir` signal gets no change in this repo. Propose instead the line for sir's developer: what sir did, in terms of sir's commands, rules and settings, and what it should do. Leave out this project's code, data, names and domain. It is recorded to `.sir/runs/retro/for-sir.md`.

Ask: **apply / edit / skip?** Apply only on approval. Lessons are long-term memory: they need a human yes every time.

## Step 3 — Record
`sir retro record --json '{"items": [{"id": "...", "class": "...", "scope": "project|sir", "count": <the signal's count>, "decision": "applied|declined|deferred", "change": "..."}]}'` and summarize what changed and where. Suggest committing the changes with the next `/sir:ship`.

## Guardrails
- **Never write `.sir/policy.yaml`** (it is protected); propose, the human edits.
- **Never add a lesson, rule, or test the user did not approve.**
- **One fix per signal**; prefer a mechanical check over a prose rule ("say it once as guidance, again as a check").
