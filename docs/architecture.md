# sir architecture

```
skills/      user-facing workflows (/sir:*) — orchestration in prose, steps call the CLI
agents/      subagents with enforced tool allowlists and JSON return schemas
hooks/       SessionStart (state spine), PreToolUse (policy gate), PostToolUse (context monitor, trace),
             Stop (done gate, trace), SubagentStop (return validator, trace)
bin/sir.js   deterministic CLI: everything that can be computed is computed here, not by the model
lib/         zero-dependency modules (yaml, schema, shell parser, policy, task/todo, verify, review, plan, ship, trace, retro)
review/      review profiles and specialist briefs (code, security, spec, plan)
policy/      the rule registry (single source of truth; docs and tests are generated/executed from it)
schemas/     JSON Schemas for every data contract (config, policy, task, acs, finding, coverage, receipt, trace, returns, tasks)
evals/       eval cases (prompt + graders + generated scaffold) — run by `claude plugin eval` or scripts/e2e.js
test/        unit tests, including test/checklist.test.js (the playbook's 15 questions)
```

**Principles in code:** tools compute, agents judge (`bin/sir.js`); the producer never judges its own work (separate read-only verifier/refuter/validator agents, enforced by the gate via `agent_type`); state, not transcript (`work/`, `.sir/runs/`, state spine after compaction); model suggests → policy checks → tool executes (the gate only tightens); bounded loops (repair cap, loop-until-dry caps, single-block stop gate); evidence travels with the output (receipts → PR body).

**Unattended builds:** `sir loop <slug>` runs each stage after the plan in its own headless session (`claude -p "/sir:build <slug> --once"`, auto mode, prompts denied), so stages share files and git, never context. It stops on a stop, a failed session or no progress, and never retries; `lib/loop.js`. A build can cover some of a planned feature's tasks (`sir build start <slug> --feature <f> --tasks <ids>`), so one feature ships as several PRs in turn.

**Parallel builds:** with `build.parallel` above 1, `sir build status` returns a `batch` of ready tasks whose expected files (contract Inputs plus the survey) do not overlap. The session spawns one `sir:implementer` per task, each in a worktree cut from the build-branch tip, and the policy gate confines each implementer to a task worktree (no commits, pushes or sir state). `sir build integrate` fast-forwards, or cherry-picks and runs the checks; a conflict or a failing check restores the branch and requeues the task to run alone, and a second failure stops the build.

**Guarded tests and pinned criteria:** agents pass hard tasks by editing the tests (ImpossibleBench), so inside a task worktree the gate denies any session, main or agent, editing, moving or deleting a test file that exists at the task's base commit, unless the contract lists it under `## Tests to change` (`tests_to_change` in tasks.json) [existing-test-edit]. New test files are never guarded; `paths.tests` in `.sir/config.yaml` sets what counts as a test (`lib/test-guard.js`). When a task truly must change an unlisted test, `sir task allow-test <ID> <path> --reason` records why and appends an acceptance criterion ("the changes keep every behavior it checked at the base commit") that the verifier and refuter judge. The acceptance criteria are pinned when the task starts implementing; `sir verify record` refuses criteria changed since, other than allow-test's, and only the owner re-pins (`sir task repin`, which the gate denies to every Claude session) [owner-only]. The main session can still write `.sir/` state directly; the skills forbid it, and the gate does not yet.

**Two specs per feature (G6):** kept, with distinct jobs. `docs/features/<name>.md` (from `/sir:spec`) is the product spec: the what and why, in the user's words, reviewed by the spec profile and kept in `docs/` after the build, where a drift check (G8) can hold the code to it. `work/specs/<name>/spec.md` (from `/sir:plan feature`) is the build's testable layer: user stories with falsifiable ACs, an approval record pinned to its content hash, and the source tasks import from. Merging them would either put build mechanics (AC numbering, approval hashes) into the user's document or leave the build without a hashed, approved artifact. The duplication is the restated Problem and Goals, so spec.md should link the product spec for those rather than restate them (a change to `skills/plan/`, tracked in GAPS.md G6). A small change writes neither: `/sir:task add` → `/sir:do` → `/sir:ship`, with the quick path in `lib/quick.js` (PDLC.md, Small Change).

**One harness: Claude Code (G13).** sir stays a Claude Code plugin. What makes it sir, not a prompt pack, is enforcement that runs in the harness: the PreToolUse policy gate, the SubagentStop and handback return checks, the done-gate on Stop, `EnterWorktree`, trace spans from hook events, and skills that grant their own `allowed-tools`. Other harnesses (OpenCode, Codex, the ACP clients) differ in exactly those hooks, so a port would either drop the enforcement or rebuild it per harness. What already ports needs no work: `bin/sir.js` and `lib/` are zero-dependency Node CLIs that any harness can call, and the repo state in `.sir/` and `work/` is plain files. Reopen this when a second harness offers pre-tool-call blocking with the same input (tool name, input, agent type) and per-agent tool allowlists; `test/architecture.test.js` keeps this decision on record.

**State placement:** code changes live in per-task git worktrees; sir state (contracts, todo, `.sir/`) is always written in the main checkout by the CLI and committed by `/sir:ship` on a new branch — so nothing is ever committed to the default branch.
