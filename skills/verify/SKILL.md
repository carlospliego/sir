---
name: verify
description: Independently verify a sir task's acceptance criteria. Runs human-authored enumerate gates, then one read-only verifier agent per criterion plus an adversarial refuter for every PASS, records verdicts with evidence, and checks off only what was proven. Use when the user asks to verify, check, or prove a task's acceptance criteria, or asks "is <ID> done?".
argument-hint: "<ID>"
allowed-tools: Read, Glob, Grep, Write, Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/sir.js" *), Bash(node ${CLAUDE_PLUGIN_ROOT}/bin/sir.js *), Bash(git diff*), Bash(git status*)
---

# /sir:verify — prove the acceptance criteria

Verification only — this skill never edits code. Follow [shared conventions](../_shared/conventions.md). `sir` = `node "${CLAUDE_PLUGIN_ROOT}/bin/sir.js"`.

## Steps
1. Resolve `<ID>` (ask if missing; `sir task list --open` helps). `sir task validate <ID>` — on errors, stop: the contract must be fixed first (`/sir:task` or `/sir:do <ID>` plan mode).
2. Run `sir checks run all --task <ID> --cwd <worktree or repo>` to capture the current test/lint state (the worktree comes from `sir task show <ID>` → `run_state.worktree`). Failing checks are evidence for verifiers, not a verdict.
3. Follow [the AC verification procedure](../_shared/ac-verification.md) exactly: plan → enumerate gates → parallel verifiers → parallel refuters → adjudicate → record.
4. Report one line per AC: `AC<n> PASS|FAIL|UNCLEAR — <evidence, file:line>`, then the summary from `sir verify record`.
   - All PASS: "<ID> verified" and suggest `/sir:ship`.
   - Any FAIL: list what is missing; suggest `/sir:do <ID>` to repair.
   - Any UNCLEAR: ask the user (see the procedure, step 6).

## Guardrails
- **Never mark an AC checked by hand** — only `sir verify record` does, with evidence.
- **Never verify inside the session that just wrote the code without spawning the independent agents** — self-judgment is not verification.
- **Never add or edit `enumerate:` lines** — they are human-authored.
