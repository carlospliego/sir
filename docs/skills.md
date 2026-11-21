# sir skills reference

<!-- GENERATED from skills/*/SKILL.md by scripts/gen-skills-doc.js — do not edit by hand. -->

What each skill may use and do, before you run it: the tools it is allowed, its sections, the agents it starts, the skills it hands off to and the `sir` commands it runs (including the shared references it links to). Agents declare their own tool allowlists in `agents/*.md`; the policy gate judges every call either way (docs/policy-reference.md).

## /sir:build

Hands-off, from a brief to a green pull request.

- **Allowed tools:** `Read`, `Glob`, `Grep`, `Write`, `Edit`, `Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/sir.js" *)`, `Bash(node ${CLAUDE_PLUGIN_ROOT}/bin/sir.js *)`, `Bash(git status*)`, `Bash(git diff*)`, `Bash(git log*)`, `Bash(git show*)`, `Bash(git ls-files*)`, `Bash(git fetch*)`, `Bash(git pull --ff-only*)`, `Bash(git worktree*)`, `Bash(git rev-parse*)`, `Bash(git ls-remote*)`, `Bash(git push -u origin *)`, `Bash(gh auth status*)`, `Bash(gh pr view*)`
- **Agents:** none
- **Hands off to:** `/sir:do`, `/sir:fix`, `/sir:plan`, `/sir:retro`, `/sir:review`, `/sir:ship`, `/sir:yolo`
- **sir commands:** `build assume`, `build budget`, `build parallel-reset`, `build parallel-stats`, `build resume`, `build start`, `build status`, `build stop`, `build sync`, `fix apply`, `loop`, `models route`, `retro signals`, `ship commit`, `ship ready`, `ship verify`, `task commit`, `task finish`, `yolo merge`
- **Sections:** Step 0 — Start or resume · Step 1 — Read the stages · Step 2 — The loop · Stop conditions · Step 3 — Report · Guardrails

## /sir:do

Execute a sir task end to end.

- **Allowed tools:** `Read`, `Glob`, `Grep`, `Write`, `Edit`, `Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/sir.js" *)`, `Bash(node ${CLAUDE_PLUGIN_ROOT}/bin/sir.js *)`, `Bash(git status*)`, `Bash(git diff*)`, `Bash(git log*)`, `Bash(git fetch*)`, `Bash(git pull --ff-only*)`, `Bash(git worktree*)`, `Bash(git rev-parse*)`
- **Agents:** `sir:ac-refuter`, `sir:ac-verifier`, `sir:implementer`, `sir:surveyor`
- **Hands off to:** `/sir:build`, `/sir:fix`, `/sir:plan`, `/sir:review`, `/sir:ship`, `/sir:task`, `/sir:verify`, `/sir:yolo`
- **sir commands:** `build assume`, `build batch-check`, `build integrate`, `build parallel-stats`, `build reverify`, `build status`, `build stop`, `checks run`, `config get`, `enumerate`, `estimate`, `git preflight`, `graph file`, `graph find`, `models route`, `receipt write`, `return check`, `ship ready`, `ship repair`, `task active`, `task add`, `task allow-test`, `task amend`, `task begin`, `task claim`, `task commit`, `task done`, `task finish`, `task next`, `task release`, `task repin`, `task show`, `task state`, `task validate`, `task write`, `verify mutant`, `verify plan`, `verify record`
- **Sections:** Step 0 — Resolve the task · Step 1 — Contract gate (plan mode) · Step 2 — Survey (read-only) · Step 3 — Size check · Step 4 — Sync & isolate · Step 5 — Implement · Step 6 — Verify independently · Step 7 — Repair loop (bounded) · Step 8 — Receipt & mark done · Step 9 — Hand off · Guardrails · Build mode · A batch

## /sir:fix

Turn validated review findings into fix branches with regression tests and pull requests.

- **Allowed tools:** `Read`, `Glob`, `Grep`, `Write`, `Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/sir.js" *)`, `Bash(node ${CLAUDE_PLUGIN_ROOT}/bin/sir.js *)`, `Bash(git status*)`, `Bash(git diff*)`, `Bash(git log*)`, `Bash(gh auth status*)`, `Bash(gh pr view*)`
- **Agents:** `sir:fix-author`
- **Hands off to:** `/sir:build`, `/sir:do`, `/sir:plan`, `/sir:review`, `/sir:ship`
- **sir commands:** `build assume`, `build mark`, `build status`, `build stop`, `config get`, `fix apply`, `fix prepare`, `git preflight`, `models route`, `return check`, `review findings`, `task add`, `task commit`, `task finish`
- **Sections:** Step 1 — Select · Step 2 — Propose (parallel, confined) · Step 3 — Review each proposal with the user (one at a time) · Step 4 — Apply (deterministic) · Step 5 — Push & PR (each needs the user's go-ahead) · Guardrails · Build mode

## /sir:init

Set up sir in the current repository.

- **Allowed tools:** `Read`, `Glob`, `Grep`, `Write`, `Edit`, `Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/sir.js" *)`, `Bash(node ${CLAUDE_PLUGIN_ROOT}/bin/sir.js *)`, `Bash(git status*)`, `Bash(git rev-parse*)`, `Bash(gh auth status*)`
- **Agents:** none
- **Hands off to:** `/sir:build`, `/sir:do`, `/sir:fix`, `/sir:plan`, `/sir:ship`, `/sir:task`, `/sir:yolo`
- **sir commands:** `init apply`, `init detect`, `init verify`, `lessons add`, `models route`, `pack add`, `pack suggest`, `policy log`, `policy suggest-settings`, `task commit`, `task finish`, `yolo init`
- **Sections:** Step 1 — Detect · Step 2 — Confirm the proposal (one question) · Step 3 — Apply · Step 4 — Verify on disk · Step 5 — Optional extras (ask one at a time; default is skip) · Step 6 — Hand off · Under /sir:yolo · Guardrails

## /sir:metrics

Report sir's impact metrics for this repo - throughput, cycle times, first-pass verification rate, repairs per task, cost per accepted change, spec-to-plan time, review validation precision, repeat-incident rate, and policy friction - always as speed/quality pairs computed from sir's own records.

- **Allowed tools:** `Read`, `Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/sir.js" *)`, `Bash(node ${CLAUDE_PLUGIN_ROOT}/bin/sir.js *)`
- **Agents:** none
- **Hands off to:** `/sir:build`, `/sir:do`, `/sir:fix`, `/sir:plan`, `/sir:retro`, `/sir:ship`
- **sir commands:** `diagnose`, `metrics`, `models route`, `policy readiness`, `task commit`, `task finish`
- **Sections:** Guardrails

## /sir:plan

Plan work before any code is written.

- **Allowed tools:** `Read`, `Glob`, `Grep`, `Write`, `Edit`, `Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/sir.js" *)`, `Bash(node ${CLAUDE_PLUGIN_ROOT}/bin/sir.js *)`, `Bash(git log*)`, `Bash(git ls-files*)`, `Bash(git show*)`
- **Agents:** none
- **Hands off to:** `/sir:build`, `/sir:do`, `/sir:fix`, `/sir:init`, `/sir:review`, `/sir:ship`, `/sir:yolo`
- **sir commands:** `build assume`, `build status`, `graph find`, `models route`, `plan approve`, `plan briefs`, `plan check`, `plan import`, `plan new`, `plan status`, `task commit`, `task finish`
- **Sections:** feature <slug> · initiative <slug> · Guardrails · Build mode

## /sir:retro

Turn recurring failures into permanent fixes.

- **Allowed tools:** `Read`, `Glob`, `Grep`, `Write`, `Edit`, `Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/sir.js" *)`, `Bash(node ${CLAUDE_PLUGIN_ROOT}/bin/sir.js *)`, `Bash(git log*)`
- **Agents:** none
- **Hands off to:** `/sir:build`, `/sir:do`, `/sir:fix`, `/sir:plan`, `/sir:ship`, `/sir:task`
- **sir commands:** `lessons add`, `models route`, `retro record`, `retro signals`, `task commit`, `task finish`
- **Sections:** Step 1 — Gather signals · Step 2 — One proposal per signal, one at a time · Step 3 — Record · Guardrails

## /sir:review

Multi-agent review with a validated, severity-ranked report.

- **Allowed tools:** `Read`, `Glob`, `Grep`, `Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/sir.js" *)`, `Bash(node ${CLAUDE_PLUGIN_ROOT}/bin/sir.js *)`, `Bash(git diff*)`, `Bash(git log*)`, `Bash(git status*)`, `Bash(git show*)`
- **Agents:** `sir:review-specialist`, `sir:review-validator`
- **Hands off to:** `/sir:build`, `/sir:do`, `/sir:fix`, `/sir:init`, `/sir:plan`, `/sir:ship`
- **sir commands:** `build stop`, `models route`, `review consolidate`, `review init`, `review prepass`, `review profiles`, `review report`, `task commit`, `task finish`
- **Sections:** Step 1 — Scope & roster · Step 2 — Confirm (skip with `--yes`) · Step 3 — Deterministic pre-pass · Step 4 — Specialists (parallel, read-only) · Step 5 — Consolidate · Step 6 — Validate (parallel, independent) · Step 7 — Report · Guardrails · Build mode

## /sir:ship

Ship finished, verified sir work to GitHub.

- **Allowed tools:** `Read`, `Glob`, `Grep`, `Edit`, `Write`, `Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/sir.js" *)`, `Bash(node ${CLAUDE_PLUGIN_ROOT}/bin/sir.js *)`, `Bash(git status*)`, `Bash(git diff*)`, `Bash(git log*)`, `Bash(git rev-parse*)`, `Bash(git ls-remote*)`, `Bash(git push -u origin *)`, `Bash(gh auth status*)`, `Bash(gh pr view*)`
- **Agents:** none
- **Hands off to:** `/sir:build`, `/sir:do`, `/sir:fix`, `/sir:init`, `/sir:plan`, `/sir:verify`, `/sir:yolo`
- **sir commands:** `build mark`, `build stop`, `checks run`, `config get`, `models route`, `ship cleanup`, `ship commit`, `ship marker`, `ship plan`, `ship pr`, `ship prepare`, `ship ready`, `ship repair`, `ship shipped`, `ship verify`, `task commit`, `task finish`, `task state`
- **Sections:** Step 1 — Plan · Step 2 — Prepare (local only) · Step 3 — Commit (user approves the message) · Step 4 — Independent verification · Step 5 — Push & PR · Step 6 — Report · Guardrails · Build mode

## /sir:spec

Write the product spec for a new project or a feature - the what and why that /sir:plan initiative and /sir:build start from.

- **Allowed tools:** `Read`, `Glob`, `Grep`, `Write`, `Edit`, `Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/sir.js" *)`, `Bash(node ${CLAUDE_PLUGIN_ROOT}/bin/sir.js *)`, `Bash(git ls-files*)`, `Bash(git diff*)`, `Bash(git log*)`, `Bash(git status*)`, `Bash(git show*)`
- **Agents:** none
- **Hands off to:** `/sir:build`, `/sir:do`, `/sir:fix`, `/sir:init`, `/sir:plan`, `/sir:review`, `/sir:ship`
- **sir commands:** `models route`, `spec check`, `spec new`, `task commit`, `task finish`
- **Sections:** Step 0 — Start · Step 1 — Context (read-only) · Step 2 — Shape the idea · Step 3 — Interview, one at a time · Step 4 — Write and check · Step 5 — Independent review · Step 6 — Approve · Step 7 — Hand off · Guardrails

## /sir:task

Create and manage sir task contracts.

- **Allowed tools:** `Read`, `Glob`, `Grep`, `Write`, `Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/sir.js" *)`, `Bash(node ${CLAUDE_PLUGIN_ROOT}/bin/sir.js *)`, `Bash(git log*)`, `Bash(git status*)`
- **Agents:** none
- **Hands off to:** `/sir:build`, `/sir:do`, `/sir:fix`, `/sir:init`, `/sir:plan`, `/sir:ship`, `/sir:verify`
- **sir commands:** `models route`, `task add`, `task commit`, `task finish`, `task list`, `task next`, `task show`
- **Sections:** `add [title]` · `next [N]` · `list` / `show <ID>` · Guardrails

## /sir:verify

Independently verify a sir task's acceptance criteria.

- **Allowed tools:** `Read`, `Glob`, `Grep`, `Write`, `Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/sir.js" *)`, `Bash(node ${CLAUDE_PLUGIN_ROOT}/bin/sir.js *)`, `Bash(git diff*)`, `Bash(git status*)`
- **Agents:** `sir:ac-refuter`, `sir:ac-verifier`
- **Hands off to:** `/sir:build`, `/sir:do`, `/sir:fix`, `/sir:plan`, `/sir:ship`, `/sir:task`
- **sir commands:** `checks run`, `enumerate`, `models route`, `task amend`, `task commit`, `task finish`, `task list`, `task show`, `task validate`, `verify mutant`, `verify plan`, `verify record`
- **Sections:** Steps · Guardrails

## /sir:yolo

Unattended, a whole initiative from its briefs to merged code.

- **Allowed tools:** `Read`, `Glob`, `Grep`, `Write`, `Edit`, `Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/sir.js" *)`, `Bash(node ${CLAUDE_PLUGIN_ROOT}/bin/sir.js *)`, `Bash(git status*)`, `Bash(git diff*)`, `Bash(git log*)`, `Bash(git show*)`, `Bash(git ls-files*)`, `Bash(git fetch*)`, `Bash(git pull --ff-only*)`, `Bash(git worktree*)`, `Bash(git rev-parse*)`, `Bash(git ls-remote*)`, `Bash(git push -u origin *)`, `Bash(gh auth status*)`, `Bash(gh pr view*)`
- **Agents:** none
- **Hands off to:** `/sir:build`, `/sir:do`, `/sir:fix`, `/sir:plan`, `/sir:review`, `/sir:ship`
- **sir commands:** `build assume`, `build sync`, `models route`, `ship verify`, `task amend`, `task commit`, `task finish`, `yolo abandon`, `yolo merge`, `yolo park`, `yolo stage`, `yolo start`, `yolo status`, `yolo stop`
- **Sections:** Step 0 — Start or resume · Step 1 — The loop · What never stops the run · Stop conditions · Step 2 — Report · Guardrails
