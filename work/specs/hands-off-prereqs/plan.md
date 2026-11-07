# Hands Off Prereqs — implementation plan

<!-- Written by /sir:plan from spec.md. Every decision traces to a story or constraint. -->

## Approach

### Context (Phase 0)
- The gate fails open in three places:
  - `hooks/bin/sir-hook.js:24-30`: `dispatch` catches every handler error and moves on, so `policy-gate` throwing means no output, and the call runs.
  - `hooks/bin/_io.js:5-13`, `:22-24`: `readStdin` resolves whatever arrived after 3 s, and a JSON parse error becomes `input = {}`.
  - `hooks/bin/policy-gate.js:42`: `decide` returns `null` without `tool_name`.
- Hooks are registered once per event through `sir-hook.js` (`hooks/hooks.json`, PreToolUse matcher `*`, 10 s timeout). `READ_TOOLS` is at `lib/policy.js:22` and is not exported (`lib/policy.js:741`).
- Existing hook tests that must keep passing:
  - `test/e2e/contracts.test.js:122-160` feeds `''`, `not json`, `{}` and `[]` to every event and accepts a `deny` on `pre-tool`, so it stays compatible with failing closed.
  - `test/hooks-v2.test.js:42-47` ("a crashing handler does not stop the others") expects `null` for Bash `ls` with a nonexistent cwd. Neither pre-tool handler throws there (checked), so it stays green.
- The parser is `lib/shell.js` (`parse`). It is called from `lib/policy.js:217-272` (`bashActions`), which recurses into `seg.subs`, `bash -c` and heredocs fed to a shell, and stops past depth 4 as `opaque`. The classes are listed in `lib/policy.js:15`.
- Running checks:
  - `lib/checks.js:32-52` (`run`) returns `pass`, `fail` or `error`, writes logs to `.sir/runs/logs`, and has no notion of a base.
  - `bin/commands/checks.js:9-16`: `all` means every key under `checks`.
  - `bin/commands/checks.js:35-40`: with `--task`, it keeps `{name, command, result, log}` in the run state.
  - `/sir:do` records `base_commit` at `skills/do/SKILL.md:37`.
- Shipping:
  - `lib/ship.js:290-306` (`shipped`) checks that the remote head equals local, that a PR exists, and that versions are consistent. Nothing looks at CI.
  - `lib/github.js` puts REST before `gh pr`, so as not to use up the GraphQL quota.
  - `test/fixtures/gh-stub/gh` is the `gh` stub the tests use.
  - `lib/ship.js:243-253` (`commit`) commits only what is already staged.
  - The ship marker comes from `bin/commands/policy.js:107` (`ship marker set|clear`).
- The multi-task path appears in:
  - `skills/do/SKILL.md:4,16-17,69-74`
  - `agents/implementer.md`
  - `lib/models.js:6`
  - `bin/commands/verify.js:6`
  - `schemas/returns.schema.json:58`
  - `skills/_shared/conventions.md:16`
  - `README.md:59,66,100`
  - `test/models.test.js:11,30,32,68`
  - `test/policy.test.js:115`
  - SPEC.md:162,324 and SPEC-v3.md:61,82 (SPEC.md:120 says "implement" as a model tier, not the agent, and stays)
- Tests that check skill text live in `test/checklist.test.js` (for example `:28`, `:148`).
- Lint and contract tests (merged in PR #12) that constrain this work:
  - `scripts/lint.js:66-67`: `ship` is in `WRITES_WITH_CLI`, so lint fails if `/sir:ship` lists `Edit` or `Write` (`:80-81`).
  - `test/e2e/contracts.test.js:68-91`: every `git …`, `gh …` or `sir …` line in a skill's code spans must match one of that skill's `Bash(…)` rules. `/sir:ship` allows `git push -u origin *`, `gh auth status*` and `gh pr view*`, but not plain `git push origin` or `gh run view`.
  - `test/e2e/contracts.test.js:34-52`: every `sir <command>` a skill names must be a real CLI command.
  - `test/e2e/contracts.test.js:160-168`: `agents/`, `AGENTS` (`bin/commands/verify.js:6`), `$defs` in `schemas/returns.schema.json` and `ROLE_OF` (`lib/models.js:5-13`) must name the same agents.
- Versioning and where the plugin runs:
  - `.sir/config.yaml:17-23` is `semver` over `package.json`, `.claude-plugin/plugin.json` and `.claude-plugin/marketplace.json`, with `CHANGELOG.md`.
  - `lib/ship.js:146`: `scheme: none` gives no next version, so `prepare` writes no version file (`:186-193`), and `updateChangelog` puts the tasks under `## [Unreleased]` (`:73-92`).
  - `prepare` stages every changed path under `.sir/` (`lib/gitinfo.js:5`, `lib/ship.js:204-205`), so `.sir/config.yaml` is committed by ship.
  - The running plugin is the install cache (`~/.claude/plugins/cache/sir/sir/4.0.0`), not this checkout. New CLI commands and skill text from this feature are not live in the session that ships it.
- `evals-live/ship-github-live/graders/` checks `/sir:ship` against the real sandbox repo, using `tool_used` graders such as `pr-created.md`.

### How it fits together
- **Gate (US-1).** Fail-closed logic lives in the dispatcher, not in each handler. For `pre-tool` only: if `./policy-gate` throws, or the input could not be read, `dispatch` returns a deny unless the tool is in `READ_TOOLS`. Other handlers and other events keep today's behaviour of logging to stderr and printing nothing. `_io.run` tells the handler why the input could not be read (`empty`, `unparseable`, `timeout`, or `no-tool-name` when the JSON is not an object or has no string `tool_name`, such as `{}` or `[]`) instead of quietly passing `{}`. `SIR_POLICY=off` is checked first, so the kill switch still works when sir is broken.
- **Pre-existing failures (US-2).** A new `checks.baseline(...)` in `lib/checks.js` does this:
  1. Looks up the cache at `.sir/runs/baseline/<base>-<name>-<hash(command+setup)>.json`.
  2. On a miss, creates `git worktree add --detach .sir/runs/baseline-wt/<id> <base>` and runs `checks.setup` (if set) and then the check.
  3. Always removes the worktree in a `finally` (`git worktree remove --force` plus `rm -rf`, then `git worktree prune`).
  4. Writes the cache.

  `bin/commands/checks.js` calls it only for a `fail` result with `--task` and a `base_commit`. `setup` is reserved: it is never part of `all`. `/sir:do` gets one line in Step 5 and one in Step 7: a `pre_existing: true` result is recorded and asked about once, and it never costs a repair attempt.
- **Ready check (US-3).** `lib/ship.js` gets `ready(cwd, {pr, wait, intervalSec, timeoutSec})`. It reads:
  - `gh pr view <n> --json number,url,headRefOid,mergeable,mergeStateStatus,baseRefName`
  - `gh pr checks <n> --json name,state,bucket,link`, parsed from the JSON while ignoring `gh`'s own exit code
  - review threads via `gh api graphql` (`reviewThreads.isResolved`). If that call fails, the output notes it and nothing else changes.

  Precedence:
  - Exit 4: the PR can't be read.
  - Exit 1: a check failed, the PR conflicts, `mergeStateStatus` is `BEHIND`, or `headRefOid` differs from local HEAD. All matching reasons are listed.
  - Exit 3: a check is still pending or `mergeable` is `UNKNOWN`.
  - Exit 0: none of the above.

  A PR with no checks is ready, with a note saying so. `--wait` sleeps synchronously (`Atomics.wait`, no dependencies) between polls and stops early on 0, 1 or 4.
- **Ship loop (US-4).** In the skill, `sir ship ready --pr <n> --wait` becomes the last step of Step 5. On exit 1 with only failing checks it does this, up to `verify.repair_cap` times:
  1. Read the failing check's log tail from `sir ship ready`'s output (`checks[].log_tail`). The skill runs no `gh` command for it.
  2. Fix the cause.
  3. Run `sir checks run all`.
  4. Write the message `Fix CI: <check>` (plus attribution lines) with the Write tool to `.sir/runs/input/`, then commit with `sir ship commit --paths <files> --message-file <that file>`. The new `--paths` stages exactly those paths and refuses paths under `.sir/runs/`.
  5. Re-set the ship marker, push with `git push -u origin <B>` (covered by the existing `Bash(git push -u origin *)` rule; no new rule), and wait again.

  Every other exit 1 reason, or exit 3 or 4, stops the run and reports why. The marker is cleared at the end on every path. `Edit` and `Write` go into `allowed-tools`, and `ship` moves from `WRITES_WITH_CLI` to `WRITES_WITH_TOOLS` in `scripts/lint.js`. Every command line the new text puts in a code span is either `sir …` or `git push -u origin <B>`, so `test/e2e/contracts.test.js` stays green without new rules.
- **Removal (US-5).** Pure deletion plus text edits. `/sir:do next` takes the first `pick`. `implementer` leaves all four agent lists together (`agents/`, `AGENTS`, `$defs`, `ROLE_OF`), so the agent-consistency contract test still passes.

### Shipping this feature (no version bump)
The release is on hold, so no version file may change:
1. Before `/sir:ship`, set `versioning.scheme: none` in `.sir/config.yaml`. `ship plan` then shows no next version, `prepare` writes no version file, the tasks go under `## [Unreleased]` in `CHANGELOG.md`, and the "versions consistent" check passes as "no versioning".
2. Don't pass `--bump` or `--version`.
3. `ship verify` and `git diff main --stat` on the ship branch must show none of `package.json`, `.claude-plugin/plugin.json` and `.claude-plugin/marketplace.json`.

Then revert the scheme in the same PR (owner, 2026-11-06). `ship verify` needs a clean tree except `.sir/runs/` (`lib/ship.js:265-266`), and it reads the version from the saved ship plan (`plan.json`, `version: null`), not from config (`:258-277`). So reverting after `prepare` is safe once the revert is committed:
4. After `sir ship prepare`, set `versioning.scheme` back to `semver` in `.sir/config.yaml` and stage it with `git add .sir/config.yaml`. This is one manual step: `/sir:ship`'s allowed-tools have no `git add`, so log it in the dry-run log.
5. Step 3's `sir ship commit` then commits `semver`. `ship verify` passes (clean tree, no version checks), and so does the "versions consistent" predicate ("no versioning").
6. Before the PR opens, check that `git show HEAD:.sir/config.yaml` says `scheme: semver` and that `git diff main --stat -- package.json .claude-plugin/` prints nothing.

The installed plugin is the 4.0.0 cache, so the `/sir:ship` that ships this has neither `sir ship ready` nor the repair loop. After the PR opens, run `node bin/sir.js ship ready --pr <n> --wait` from the ship branch checkout by hand (this is the success metric), and log it in the dry-run log.

### Merge safety (one worktree per task)
Each task is a worktree off `main`, and `/sir:ship` merges them with `--no-ff`. To avoid merge conflicts:
- Every story's new tests go in **their own new test file**, not appended to shared test files.
- The only file two tasks share is `skills/do/SKILL.md`. T-03 changes Steps 5 and 7, and T-05 changes the front matter, Step 0 and the Multi-task section, so their hunks are far apart.
- `depends_on` is set only where one task's work really builds on another's.

## Components & changes
| Area / file | Change | Serves |
|---|---|---|
| `hooks/bin/_io.js` | `readStdin` resolves `{raw, timedOut}`; `run` passes `(input, meta)` with `meta.inputError ∈ {null, 'empty', 'unparseable', 'timeout', 'no-tool-name'}` (`no-tool-name` is only checked for `pre-tool`) | US-1 |
| `hooks/bin/sir-hook.js` | `dispatch(event, input, meta)`: for `pre-tool`, deny when the input could not be read or `./policy-gate` throws (unless the tool is in `READ_TOOLS`); `SIR_POLICY=off` is checked first. Load `READ_TOOLS` defensively, falling back to `Read`/`Grep`/`Glob`/`LS` if `lib/policy` fails to load | US-1 |
| `lib/policy.js` | export `READ_TOOLS` | US-1 |
| `test/gate-fail-closed.test.js` (new) | AC-1.1 to AC-1.5, written first and failing | US-1 |
| `test/policy.test.js` | add the stress matrix (3 payloads × 8 wrappers, 24 cases) at the end; fix `lib/shell.js` or `lib/policy.js` only if a case fails, starting from that failing case | US-1 |
| `lib/checks.js` | `baseline({...})` with cache, a throwaway worktree, `finally` cleanup, and the setup step | US-2 |
| `bin/commands/checks.js` | exclude `setup` from `all`; on `fail` with `--task` and a `base_commit`, call `baseline` and add `pre_existing` (`true`, `false` or `null`) plus a `base` record; keep `pre_existing` in the run state | US-2 |
| `skills/do/SKILL.md` (Steps 5, 7) | a `pre_existing: true` failure is recorded, asked about once, and never repaired | US-2 |
| `test/checks-baseline.test.js` (new) | AC-2.1 to AC-2.8 | US-2 |
| `lib/ship.js`, `bin/commands/ship.js` | `ready()` and `sir ship ready --pr <n> [--wait] [--interval S] [--timeout S]` with exit codes 0, 1, 3, 4. Each failing check carries `log_tail`, the last 200 lines from `gh run view <run-id> --log-failed` with the run id parsed from its `link`. This is best effort: if it can't be fetched, there is a note and the exit code is unchanged | US-3 |
| `test/fixtures/gh-ready-stub/gh` (new) | a scenario-driven stub (`GH_READY_SCENARIO` JSON file) for `pr view`, `pr checks`, `run view --log-failed` and `api graphql` | US-3 |
| `test/ship-ready.test.js` (new) | every exit code, `--wait` with a short interval and timeout, review threads | US-3 |
| `lib/ship.js` `commit`, `bin/commands/ship.js` | `--paths` stages exactly the named paths before committing | US-4 |
| `skills/ship/SKILL.md` | add Step 5.5 (ready, wait, repair loop) and Step 6 (repair commits in the report); stop cases; clear the marker at the end; add `Edit` and `Write` to `allowed-tools`; push with `git push -u origin <B>` only | US-4 |
| `scripts/lint.js` | move `ship` from `WRITES_WITH_CLI` to `WRITES_WITH_TOOLS` | US-4 |
| `test/ship-repair.test.js` (new) | `commit --paths`; the skill text checks for AC-4.4 | US-4 |
| `evals-live/ship-github-live/graders/ship-ready.md` (new) | `tool_used` grader: `/sir:ship` calls `ship ready --pr` (live only, not part of `npm test`) | US-4 |
| `agents/implementer.md` | delete | US-5 |
| `skills/do/SKILL.md` (front matter, Step 0, Multi-task) | `argument-hint: "<ID> \| next"`; drop "Several ids" and the Multi-task section | US-5 |
| `lib/models.js` (`ROLE_OF`), `bin/commands/verify.js` (`AGENTS`), `schemas/returns.schema.json` (`$defs`), `skills/_shared/conventions.md` | drop `implementer` from all of them in one change, so they match `agents/` | US-5 |
| `test/models.test.js`, `test/policy.test.js:115` | point the assertions at `sir:fix-author` or `sir:surveyor` instead | US-5 |
| `README.md` | drop `IMP` from the diagram and the multi-ID paragraph | US-5 |
| `SPEC.md`, `SPEC-v3.md` | dated note "removed 2026-11 by hands-off-prereqs" at each mention | US-5 |

## Data & interfaces
- **Hook input meta:** `meta.inputError: null | 'empty' | 'unparseable' | 'timeout' | 'no-tool-name'`. This is internal to `hooks/bin/`.
- **Deny shape:** the usual `{hookSpecificOutput: {hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason}}`. The reason starts with `Blocked by sir (gate error): <message>` or `Blocked by sir (hook input could not be read: <kind>)` and ends with ` Set SIR_POLICY=off to bypass.`
- **Decision log:** a gate error is logged with `class: 'gate-error'` (best effort).
- **Check result (new fields, only on `fail` with a known base):** `pre_existing: true | false | null` and `base: {result, cached, log, setup?: {result, log}}`. `null` means the base could not be checked (setup failed, or the worktree could not be created).
- **Baseline cache:** `.sir/runs/baseline/<base12>-<name>-<hash8>.json` holds `{base_commit, name, command, setup, result, log, ts}`.
- **Config:** `checks.setup` is an optional string. The schema already allows extra string keys under `checks`, so no schema change is needed.
- **`sir ship ready` output:**
  ```json
  {"ok": true, "exit": 0, "pr": 12, "url": "...", "head": {"pr": "...", "local": "..."},
   "checks": [{"name": "...", "bucket": "pass|fail|pending|skipping|cancel", "link": "..."}],
   "reasons": [], "review_threads": [{"path": "...", "line": 3, "author": "...", "body": "..."}],
   "notes": [], "polls": 1}
  ```
- **`sir ship commit`:** adds `--paths a,b,c` (or `{"paths": [...]}` in `--json`).

## Risks & rollback
| Risk | Mitigation | Rollback |
|---|---|---|
| `{}` / `[]` input is now denied; if a Claude Code version ever sent PreToolUse without `tool_name`, every call would be blocked | Claude Code always sends `tool_name` on PreToolUse; the deny reason names `SIR_POLICY=off` | `SIR_POLICY=off`, or revert T-01 |
| A bug in the fail-closed gate denies every write in live sessions | Live hooks come from the install cache (4.0.0), so the new gate is live only once the plugin is reinstalled from merged `main`. Until then only tests and `npm run e2e` (which load the checkout) exercise it. Read-only tools still pass; tests cover the normal allow path | `SIR_POLICY=off`, or revert the T-01 merge commit |
| `lib/policy` fails to load, so `READ_TOOLS` is unavailable | Hard-coded fallback `Read`/`Grep`/`Glob`/`LS` in `sir-hook.js` | Same as above |
| A stress case shows a real parser hole | Repo rule: the failing case is the test, and the fix goes in `lib/shell.js` or `lib/policy.js` within T-02 | Revert T-02 |
| A base worktree is left behind after a crash or kill | `finally` cleanup plus `git worktree prune` at the start of every `baseline` call; the directory lives under gitignored `.sir/runs/` | `git worktree prune`; `rm -rf .sir/runs/baseline-wt` |
| A check fails at base for setup reasons and gets marked pre-existing | `checks.setup` (owner's decision); setup failure gives `null`, never `true`; `/sir:do` asks instead of skipping silently | — |
| `gh pr view` and `gh api graphql` use the GraphQL quota | One call each per poll at 30 s; a failed review-thread read becomes a note, not a failure | — |
| The ship marker (1 h) expires during long waits and repairs | Re-set the marker before every repair push | `sir ship marker clear` |
| Shipping changes a version file, or `scheme: none` gets committed | Shipping steps 1–6 above: `semver` is restored and staged before the commit; `git show HEAD:.sir/config.yaml` and `git diff main --stat` checked before the PR | Revert the version files on the ship branch; commit `scheme: semver` on it |
| New skill text names a command `/sir:ship` doesn't allow, so an unattended run stops at a prompt | `test/e2e/contracts.test.js` coverage test; CI log via `sir ship ready`, push via `git push -u origin` | — |
| Merge conflict in `skills/do/SKILL.md` at ship | Hunks are kept apart; `ship prepare` already stops on conflicts | Resolve by hand at ship |

## Test strategy
Every test runs offline, through `npm test` (`node scripts/test.js`). A single file can be run with `node --test test/<file>`.

| AC | How it's verified | Command |
|---|---|---|
| AC-1.1, AC-1.2, AC-1.4, AC-1.5 | in-process: put a throwing `decide` into `require.cache` for each handler module (`hooks/bin/policy-gate.js`, `state-spine.js` and the rest), then call `dispatch` from `hooks/bin/sir-hook.js`. No test-only switch goes into shipped code | `node --test test/gate-fail-closed.test.js` |
| AC-1.3 (empty, unparseable, no `tool_name`) | spawn `hooks/bin/sir-hook.js pre-tool` with `''`, `not json`, `{}` and `[]` on stdin; assert a deny that names `SIR_POLICY=off` | same |
| AC-1.3 (timeout) | spawn the hook with stdin held open past the timeout, using a test-only short timeout (`SIR_HOOK_STDIN_MS`) | same |
| AC-1.6 | table-driven `policy.evaluate` over 24 commands; assert the class is `destructive` or `protected` and that nothing throws | `node --test test/policy.test.js` |
| AC-2.1 to AC-2.7 | temp repo from `initRepo`: a base commit with a failing (or passing) check, then a task state with `base_commit`; run `sir checks run`; assert `pre_existing`, `cached`, the `git worktree list` output, no leftover directories, setup failure → `null`, and `all` excluding `setup` | `node --test test/checks-baseline.test.js` |
| AC-2.8 | `assert.match` on `skills/do/SKILL.md` | same file |
| AC-3.1 to AC-3.6 | scenario stub on `PATH`, one scenario per exit code; `--wait --interval 0 --timeout 1`; review threads present with exit 0 | `node --test test/ship-ready.test.js` |
| AC-4.1 to AC-4.4 | `commit --paths` stages only the named paths; `assert.match` on `skills/ship/SKILL.md` for `ship ready --pr`, `--wait`, `repair_cap`, `Fix CI:`, and the stop cases (conflict, behind, head, exit 3, exit 4, never rebase/force) | `node --test test/ship-repair.test.js` |
| AC-5.1 to AC-5.4 | grep and file checks (the ACs are the check) | `grep -rn implementer agents skills lib bin schemas hooks test README.md` (expect no output); `test ! -e agents/implementer.md` |
| T-05 lint and contracts (`ship` in `WRITES_WITH_TOOLS`; every new ship command allowed; `sir ship ready` is a real command) | lint plus the contract suite | `npm run lint && node --test test/e2e/contracts.test.js` |
| T-06 agent lists consistent | contract suite | `node --test test/e2e/contracts.test.js` |
| No version bump at ship | diff check on the ship branch | `git diff main --stat -- package.json .claude-plugin/` (expect no output) |
| AC-5.5, and the whole repo after each task | lint, test and plugin validation | `npm run lint && npm test && npm run validate` |

## Sequencing
Tasks run one at a time with `/sir:do next`, in this order. None depends on another: each task's worktree is cut from `main` and can't see another task's code, so work that builds on other work stays inside one task.
1. **T-01, gate fails closed (M):** the safety fix comes first.
2. **T-02, parser stress cases (S):** independent of T-01; may turn up parser fixes.
3. **T-03, pre-existing failure marking (M):** independent.
4. **T-04, `sir ship ready` plus the ship CI loop (L):** US-3 and US-4 in one task, because the skill text calls a CLI command a separate task couldn't see (owner-approved 2026-11-06; answer "proceed" at `/sir:do`'s size check).
5. **T-05, remove multi-task `/sir:do` (S):** last, so its `skills/do/SKILL.md` edit lands after T-03's. Their hunks don't overlap either way.

Then ship, following "Shipping this feature" above.
