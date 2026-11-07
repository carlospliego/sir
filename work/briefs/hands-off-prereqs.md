# Brief: prerequisites for a hands-off sir pipeline

Input for `/sir:plan feature hands-off-prereqs`. This is also the dry run: run the whole chain by hand and log every time you have to step in (see the end of this file).

## Why

The goal is a thin `/sir:build <spec>`: hand sir a spec, answer one round of questions, and come back to a green PR. It is designed in a later feature, from what this dry run shows. Unattended runs must first be safe and end in a state that has really been checked. These four changes do that. Decisions already made (2026-11-05):
- If the pipeline is unsure, it asks once and then goes. Tasks run one by one on one branch and ship as one PR. It stops at a green PR, and the owner merges.
- sir has one user and one developer. There is no organisation, team or multi-user machinery.

## Changes

1. **The gate refuses calls when it fails.** Today an exception in the policy gate lets the call run, including destructive ones. So does a stdin read timeout that leaves the input empty. See `hooks/bin/sir-hook.js` (`dispatch` try/catch), `hooks/bin/_io.js` (`run`, `readStdin` 3 s timeout) and `hooks/bin/policy-gate.js` (`decide` returns null without `tool_name`). Wanted: when the gate errors on a PreToolUse call, deny it with a reason naming the error, unless the tool is read-only (Read, Grep, Glob and the rest of `READ_TOOLS` in `lib/policy.js`), so the owner can still debug. Other hook events keep failing safe (no output). Also add a few parser stress cases to `test/policy.test.js`: `bash -c` nested 2–3 deep, heredocs, `$(…)`, env prefixes and `command`/`env`/`nohup` wrappers around `git push --force`, `rm -rf src` and `cat .env`. Each must still be classified destructive or protected, and the parser must never throw.

2. **Mark failures already on the base branch.** `sir checks run` (`lib/checks.js`) reports only pass or fail. When a check fails during a task, run that same check at the task's `base_commit` in a throwaway worktree under `.sir/runs/`, then remove it. If it fails there too, mark the result `pre_existing: true`. Cache the result per base commit and check. `/sir:do` must not spend repair attempts on a pre-existing failure: it records it and asks (later, the pipeline records it as an assumption).

3. **Watch the PR until CI is green.** `/sir:ship` stops once the PR exists. Add `sir ship ready --pr <n> [--wait]`, using `gh pr view --json` and `gh pr checks`, with exit codes 0 ready, 1 not ready (failing check, conflict, behind base, PR head ≠ local HEAD), 3 still running (`--wait` polls up to a cap), 4 the PR could not be read. Unresolved review threads are listed and never block. `/sir:ship` calls it after opening the PR. On exit 1 it feeds the failing check's log into the bounded repair loop, pushes the same branch and waits again.

4. **Delete multi-task `/sir:do`.** Tasks run one by one. Remove the parallel path and the `implementer` agent rather than testing them: `skills/do/SKILL.md` (argument hint `[<ID>...]`, "Several ids", the "Multi-task mode" section), `agents/implementer.md`, `lib/models.js`, `bin/commands/verify.js` (`AGENTS`), `schemas/returns.schema.json`, `skills/_shared/conventions.md`, `README.md` (diagram and the paragraph under it), and tests in `test/models.test.js` and `test/policy.test.js`. `/sir:do next` stays.

## Constraints
- Repo rules in `.claude/CLAUDE.md`: every bug fix starts with a failing test, zero dependencies, `npm run lint && npm test` pass.
- No new policy mode, grant system or state machine.

## Dry-run log

While running the chain, append one line per intervention to `work/briefs/dry-run-log.md`:
`<stage> | what sir stopped for or got wrong | what you did | could a hands-off run have decided it? (yes / no / with an assumption)`
Also note context size at each stage boundary if `/context` is handy, and any time the session compacted.
