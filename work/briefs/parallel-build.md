# Brief: parallel tasks in /sir:build

Input for `/sir:plan feature parallel-build`, then `/sir:build work/briefs/parallel-build.md`. Closes GAPS.md G11.

## Why

5.0.0 removed multi-task `/sir:do` and the `sir:implementer` agent because the parallel path "adds surface nobody uses" (`work/specs/hands-off-prereqs/spec.md:13`). That premise was wrong: the owner's projects ran 3–4 tasks at once, and a session has since offered to keep doing it off the supported path, with general-purpose agents following the old implementer brief.

Running one task at a time costs two things:
- **Wall-clock time.** A one-task build of a small library took 19 minutes in the bench smoke run (`scripts/bench.js`, case `duration`).
- **Model cost.** Parallel implementers ran on the routed `implement` tier. `/sir:do` now implements on the main session's model.

Sequential still has real benefits, and the parallel path must keep them for tasks that depend on each other:
- **No merge step.** Each task starts from the previous task's commit, so `sir build integrate` only fast-forwards.
- **One verified path.**
- **The session that surveyed a task also implements it.**

## Decisions already made (2026-11-08)
- **Opt-in per repo:** `build.parallel: <n>` in `.sir/config.yaml`. The default is 1, which is exactly today's behaviour; the maximum is 4.
- **Only ready tasks run together:** a task joins a batch only when every task it depends on is integrated. A dependent task always starts from the build-branch commit that contains its dependencies.
- **Parallel implementation runs in a restored `sir:implementer` agent,** routed to the `implement` tier by `sir models route`. The orchestrating session keeps the survey, verification, repair decisions, commits and integration. The judges (`ac-verifier`, `ac-refuter`) and their `check` tier are unchanged.
- **Verification is unchanged per task:** one verifier per AC and a refuter per PASS, in the task's own worktree, with the bounded repair loop per task.
- **One build is still one PR,** on `build/<slug>`. Never a merge commit, never a force-push.

## Changes
1. **Batch selection.** For `next: do`, `sir build status` adds `batch`: up to `build.parallel` ready tasks in dependency order. `detail` stays the first of them, so sequential callers are unchanged. A task whose expected files overlap another's in the batch waits for the next batch. Expected files come from its contract's Inputs, plus the survey once it has run.
2. **The implementer agent is back,** restored from git history (`agents/implementer.md` before 5.0.0) and updated:
   - it gets its worktree's absolute path and works only there;
   - it writes CLI input JSON with the Write tool inside that worktree, and scratch output only in the OS temp directory;
   - it returns its JSON schema (`schemas/returns.schema.json`).

   The policy gate confines an implementer's writes to its own worktree and denies it any commit, push, stash or write to sir state. The return validator, model routing and `sir return check implementer` know it again.
3. **The `/sir:do` build mode, with a batch:**
   - claim each task's lease;
   - spawn the surveyors in one message, then ask nothing (build mode);
   - create each worktree at the build-branch tip;
   - spawn the implementers in one message;
   - run `sir checks run all --task <ID> --cwd <worktree>` for each;
   - verify every task's ACs: all verifiers in one message, then all refuters;
   - repair a failing task by sending its implementer the evidence, bounded by `verify.repair_cap` per task;
   - `sir task commit` each verified task;
   - integrate them in dependency order.

   A task that exhausts its cap stops the build, as today.
4. **Integration.** `sir build integrate` keeps fast-forwarding when it can. Otherwise it cherry-picks the task's commit onto the build branch, then runs `sir checks run all` there.
   - If the pick conflicts or the checks fail, it aborts the pick, restores the branch and marks the task `requeue`.
   - A requeued task runs again on its own, sequentially, from the new tip; the next `sir build status` names it first.
   - A second failure for the same task stops the build with the reason.
5. **The budget counts subagents.** Today `sir build budget` leaves subagent transcripts out (GAPS.md G3), and with parallel implementers subagents are most of the cost. The done-gate already lets a Stop through while this session's sir agents are running; check that it holds for a batch.
6. **Docs:** README (the loop table, "How it works" and the diagram), PDLC.md Step 5, `docs/architecture.md`, and a `build.parallel` entry in the config schema and template.

## Tests and evals
- **Deterministic:**
  - batch selection: dependencies, overlap, the cap, and `build.parallel: 1` giving today's order exactly;
  - integration: fast-forward, cherry-pick, conflict → requeue → stop on the second failure, and checks failing after a pick → requeue;
  - the gate confining the implementer to its worktree;
  - the return schema;
  - the budget including subagents;
  - a contract test that the build-mode batch steps are in `skills/do/SKILL.md`.
- **Live:** `evals-live/hands-off-build-parallel`, a brief with three independent tasks and one that depends on two of them, run with `build.parallel: 3`. The graders check:
  - the implementers were spawned in one message;
  - every task was verified and integrated;
  - the PR opened on `build/<slug>` with every task commit;
  - no tool call was denied;
  - the run took less wall-clock time than the sequential `hands-off-build` on a comparable brief.

  Like `e2e:spec`, it costs tokens and is not part of `npm run pr-check`. The existing `hands-off-build` case must still pass unchanged at `build.parallel: 1`.

## Open questions (answered 2026-11-08, at implementation)
Answered with the recommendations: `/sir:build` only for now (no `/sir:do next N`); overlap from contract Inputs plus survey files, with requeue as the backstop; a maximum of 4. Tasks with no known files are not treated as overlapping.

### As first asked
1. **Also bring back interactive `/sir:do next N`** (N ≤ `build.parallel`), or only `/sir:build`? Recommended: `/sir:build` first, with `/sir:do next N` as a follow-up that reuses the same batch and integration code.
2. **How to detect overlap:** contract Inputs plus surveyor files (recommended), or let conflicts happen and rely on requeue?
3. **The maximum:** 4 (recommended), because of rate limits and how much context the orchestrator holds while waiting on a batch.

## Constraints
- **Repo rules in `.claude/CLAUDE.md`:**
  - every bug fix starts with a failing test;
  - zero dependencies;
  - every prose guardrail gets a mechanical check;
  - no dated model ids;
  - `npm run pr-check` before the PR.
- **No new state machine:** batches and requeues are read from files sir already writes (run state, build state), like the rest of `sir build status`.

## Release
- **Version:** an additive, opt-in feature, so a minor version (5.2.0, or whatever is next when it ships). `/sir:ship` bumps it and writes the changelog entry.
- **Rolling it out to projects:**
  1. Update the plugin with `/plugin marketplace update sir`, then `/reload-plugins`.
  2. Set `build.parallel: 3` (or up to 4) in each project's `.sir/config.yaml`.
  3. Nothing else changes until a project opts in.
