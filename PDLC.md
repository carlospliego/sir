# PDLC

**Contents:** [The idea](#the-idea) · [Pick your path](#pick-your-path) ([New Project](#new-project), [New Feature](#new-feature), [Small Change](#small-change)) · [Rules for every handoff](#rules-for-every-handoff) · [1 Repo setup](#step-1-repo-setup) · [2 Spec](#step-2-spec) · [3 Plan](#step-3-plan) · [4 Briefs](#step-4-briefs) · [5 Build](#step-5-build) · [6 After each build](#step-6-after-each-build) · [7 A whole initiative, unattended](#step-7-a-whole-initiative-unattended)

## The idea

- **You decide *what* to build:** `/sir:spec` shapes the idea with you (approaches, a smaller first version), interviews you and writes the spec;
- **sir decides *how*:** its own feature spec, plan, tasks, tests, verification, review, fixes and the PR.
- **You hand off with a file and two commands:** `/sir:plan feature {name}` (you approve the plan), then `/sir:build {file}` (hands-off to a PR) ([Step 5](#step-5-build)). Then review and merge the PR ([Step 6](#step-6-after-each-build)).

---

## Pick your path

### New Project

1. **Repo:** create it and run `/sir:init` ([Step 1](#step-1-repo-setup)).
2. **Spec:** `/sir:spec {app}` writes and reviews `docs/{app}.md` ([Step 2](#step-2-spec)).
3. **Design**, if it has UI put assets in docs/design/  then run`/sir:spec docs/{app}.md` again to re-check. **Commit.**
4. **Plan:** `/sir:plan initiative {app}` writes the roadmap and one brief per feature, and lists the build commands in order ([Step 3](#step-3-plan)).
5. **For each brief, in that order:** plan it with `/sir:plan feature {feature}`, then run `/sir:build work/briefs/{feature}.md` ([Step 5](#step-5-build)), then review, merge and pull ([Step 6](#step-6-after-each-build)). After the scaffold merges, run `/sir:init` again.
   - **Or hand the whole initiative over:** `/sir:yolo {app}` builds every brief in order, answers its own questions, merges each green PR and re-runs init after the scaffold, with nobody watching ([Step 7](#step-7-a-whole-initiative-unattended)). You review the merged result instead of each PR.

### New Feature

Adding to an existing project. If sir isn't set up in this repo yet, run `/sir:init` first ([Step 1](#step-1-repo-setup)).

1. **Spec:** `/sir:spec {feature}` shapes, writes and reviews `docs/features/{feature}.md`, then offers to plan it ([Step 2](#step-2-spec)).
2. **Plan:** say yes, and approve the feature spec, plan and tasks in the same session. If you said no, run `/sir:plan feature {feature}` later ([Step 5](#step-5-build)). **Commit.**
3. **Build:** `/sir:build docs/features/{feature}.md` ([Step 5](#step-5-build)).
4. **Review and merge** the PR ([Step 6](#step-6-after-each-build)).

### Small Change

A bug fix or a change to a few files you can describe in a sentence. No product spec, feature spec or plan; verification is the same as in a build.

1. **Start fresh:** `/clear` first. Every turn of a task re-reads the whole session, so a task started late in a long session costs several times more. `/sir:do` notes it when the session is large (over `context.fresh_session_tokens`, 100,000 by default).
2. **Contract:** `/sir:task add {title}`. Name the files in Inputs and keep the ACs to what the change must do.
3. **Do:** `/sir:do <ID>`. A task whose Inputs name 1–3 files that exist, with at most 3 plan steps and 4 ACs, takes the quick path: no surveyor and no size check, because the session reads those files itself. Every AC is still verified and refuted by separate agents. `sir task begin` decides this (`quick.reasons` says why a task is not quick), never the model; `do.quick: false` turns it off. `/sir:build` never takes it.
4. **Ship:** `/sir:ship` opens the PR. Review and merge it ([Step 6](#step-6-after-each-build)).

---

## Rules for every handoff

1. **sir reads files, not chats.** A design in Claude Design doesn't exist for sir until it's exported into the repo.
2. **The repo copy is the source of truth.** Change the spec in the repo (or with `/sir:spec {path}`) and commit; don't keep a second version elsewhere.
3. **Commit before you build.** `/sir:spec` never commits, and `/sir:build` refuses to start while tracked files outside `.sir/` and `work/` have uncommitted changes.
4. **Names are lowercase-kebab** (`my-game`, `level-select`). The file you build from names the build: its branch (`build/{name}`) and its folder (`work/specs/{name}/`).
5. **You type `/sir:build` and `/sir:yolo` yourself.** Claude can't start them, because they push and open PRs, and `/sir:yolo` merges them. Turn on the OS sandbox first (`sir policy suggest-settings --write`): nobody is watching a build, and sir's gate is not a boundary on its own ([threat model](docs/threat-model.md)).
6. **One build = one PR.** Size each [feature spec](#step-2-spec) or roadmap feature to a PR you would actually review.

---

## Step 1: Repo setup

Once per repo, for a [New Project](#new-project).

1. **Create the repo** (`git init`, or a new GitHub repo cloned locally).
2. **Run `/sir:init`.** On an empty repo most checks are "not configured"; that's expected until the [scaffold](#step-3-plan) is built. Once there's code, check the commands it proposes for `test`, `build` and `lint` carefully: they are how sir judges every task.
   - Say **yes** to the statusline (live context reading) and to model routing: Sonnet checks by default, Opus checks if you will run `/sir:build` or `/sir:yolo` unattended and want a stronger judge.
3. **CLAUDE.md:** keep the short map `/sir:init` writes, and add only project-wide rules (naming, architecture boundaries, "never touch X"). It loads on every turn.
4. **Skills:** none up front. Add one only when a build shows sir missing project-specific *procedure* (booting the simulator, regenerating assets, signing a build). `/sir:retro` helps spot these.
5. **Optional `.sir/config.yaml` settings:**
   ```yaml
    build:
      fix_min: medium     # lowest review severity a build fixes; lower ones become follow-up tasks
      version: keep       # or a version bump when it ships
      parallel: 3         # 1 to 4 (default 3): independent tasks (no shared files) run at once, one implementer agent each
      budget: { max_tool_calls: null, max_tokens: null, max_usd: null }   # max_usd: e.g. 20; subagents included
    checks:
      e2e:                # a check that needs something only one run may use at a time
        run: npm run e2e:ios
        resources: [simulator]   # each run holds an exclusive lock per resource; parallel tasks wait their turn
   ```
   A check that uses a machine-wide resource (an iOS simulator, a Docker daemon port) names it under `resources`. Every run of that check, in any worktree, takes a lock per resource in the main checkout's `.sir/runs/locks/` and waits for it up to the check's timeout; its result reports `resources` and `waited_sec`, and a run that never gets the lock is an error naming the holder, not a test failure. Checks without `resources` run in parallel as before. No lock script of your own is needed.

---

## Step 2: Spec

```
/sir:spec {name}
/sir:spec {path to a draft or an existing spec}
```

**What it does:**

1. **Reads first:** the repo, the other specs in `docs/`, `docs/design/`, any draft you pass, and for a feature the code it touches. It doesn't ask what it can read.
2. **Shapes the idea with you** (up to 3 questions, one at a time): restates it, challenges it (the right problem? a smaller first version? what to cut?), then proposes 2–3 approaches with trade-offs and a recommendation. Your pick goes under Decisions already made, the cuts under Non-goals. A draft that already settles the approach is confirmed in one question.
3. **Interviews you, one question at a time** (up to 15, until every section is answered), each with a recommended answer: goal and how you'll know it worked, users and flows, requirements (it drafts them, you correct), edge cases and failure states, data, accounts and privacy, platforms and devices, decisions already made, non-goals, constraints, design, and finally "anything else?". Topics that don't apply get one line, not a question. "Use your recommendation" works; anything you don't know becomes an open question rather than an invented number.
4. **Writes the spec**: `docs/{name}.md` for a new project, `docs/features/{name}.md` when the repo already has code. The sections:
   - **Goal**, **Users and main flows**;
   - **Requirements**, one `- R-n:` line each, observable so a test or check could fail without it (✗ "levels load fast", ✓ "a level loads in under 2 s on an iPhone 13"), with `Design: docs/design/{file}` where a screen shows it;
   - **Decisions already made**: the most valuable section; each one is a question the build won't need to ask;
   - **Non-goals**, **Constraints**, **Open questions**.
5. **Checks it mechanically** with `sir spec check`: every section present, no leftover template text, every requirement numbered once and testable, every `Design:` file real. It also warns when the Goal has no measurable success criterion.
6. **Gets an independent review** with `/sir:review spec`: separate specialist agents look for gaps, contradictions, untestable requirements, hidden assumptions, feasibility, scope creep and needless complexity, and separate validators confirm each finding. It applies each finding or rejects it with a reason, and asks you only about changes to behaviour, scope or architecture.
7. **Asks you to approve.** For a feature it then offers to run `/sir:plan feature {name}` right away (recommended), so one session ends with an agreed spec *and* plan; a feature never goes to `/sir:build` unplanned. For a new project it names `/sir:plan initiative`. It never commits; commit the spec yourself.

**Have a draft already?** Save the draft anywhere in the repo, and run `/sir:spec {path}`. It keeps what the draft answers and asks only about the gaps.

---

## Step 3: Plan

Every [New Project](#new-project).

**What it is.** `/sir:plan initiative {app}` plans above the feature level. It writes four documents to `work/initiatives/{app}/`, one at a time, and you approve each before the next. Then it writes the briefs.


| Document          | Contents                                                                                                                           |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `project.md`      | Why now, measurable outcomes, scope, who decides what                                                                              |
| `architecture.md` | Target design, each decision with the alternatives considered, non-functional requirements with numbers                            |
| `roadmap.md`      | Phases with exit criteria. Each phase lists its **features** (kebab-case names); each feature becomes one brief, one build, one PR |
| `verification.md` | How each outcome is measured, rollout, rollback                                                                                    |


**How to use it:**

1. Run `/sir:plan initiative {app}` and say the source is `docs/{app}.md` and `docs/design/`.
2. `project.md` mostly restates your spec, so approve it quickly. Spend your attention on `architecture.md` and `roadmap.md`, especially how the features are split: that split decides your PRs.
3. **Phase 1 is a `scaffold` feature** (new repo only; the initiative proposes it): a skeleton per `architecture.md` with working test, lint and build commands. Every later build is checked with those commands, so it has to come first. After it merges, run `/sir:init` again so sir picks them up.
4. After the last document is approved, it writes `work/briefs/{feature}.md` for every feature ([Step 4](#step-4-briefs)) and lists the `/sir:build` commands in build order.
5. **Review the architecture and roadmap:** `/sir:review spec --paths work/initiatives/{app}/architecture.md,work/initiatives/{app}/roadmap.md`. This replaces your old plan reviews: it's where the features and big technical choices are decided. The briefs already exist by now and are never overwritten, so if the review changes a feature in the roadmap, ask Claude to update that feature's brief too.

**What it doesn't do.** It writes no tasks and no code. The list of build commands it gives you is the order; work down it, or run `/sir:yolo {app}` to have sir work down it and track which features are merged ([Step 7](#step-7-a-whole-initiative-unattended)).

---

## Step 4: Briefs

Written for you by the initiative ([Step 3](#step-3-plan)), including the scaffold's.

Each brief links to the spec, the design, the initiative documents and the features it depends on, so the build reads all of them. You don't need to edit it. Add to it only when a feature needs something the spec and roadmap don't say (an extra decision, something out of scope). Re-running the initiative never overwrites a brief you've edited.

Example, `work/briefs/scoring.md`:

```markdown
# Brief: Scoring

Written by `sir plan briefs my-game` from the roadmap. Edit it freely; re-running never overwrites it.

## Why
Phase 2 of work/initiatives/my-game/roadmap.md: Progression

## Scope
The part of phase 2 that `scoring` delivers. Phase exit criteria: Scores persist across launches
Other features in this phase, built separately: `level-select`.

## Sources
- docs/my-game.md
- docs/design/
- work/initiatives/my-game/project.md: outcomes and scope
- work/initiatives/my-game/architecture.md: follow its decisions
- work/initiatives/my-game/verification.md: how outcomes are measured

## Depends on
Built and merged first: `scaffold`, `core-loop`.
```

**If the briefs aren't written,** the roadmap has a problem the initiative will name: a phase with no features, a feature name that isn't kebab-case or appears twice, or a phase depending on a later one. Fix the roadmap with Claude and it writes them.

---

## Step 5: Build

Every build is two commands: plan it, then build it.

### 1. Plan

```
/sir:plan feature {name}
```

`{name}` is the file name without `.md`: `greet` for `docs/features/greet.md` or `work/briefs/greet.md`. **Tell it the source** when it starts ("the source is `docs/features/greet.md`"): interactive planning doesn't look for the spec or brief by itself.

1. **It reads the source and the code first**, so it asks only what they don't answer.
2. **You approve three things, one at a time:** the feature spec (user stories with testable acceptance criteria), the plan (approach, risks, how each criterion is tested) and the task list. Say "approve", "edit" or "redo" at each.
3. **It imports the tasks**, then stops. Nothing is built yet.

This is your last cheap chance to fix scope or approach: everything after it runs without you.

### 2. Build

```
/sir:build {file}
```

`{file}` is the same [feature spec](#step-2-spec) (New Feature) or [brief](#step-4-briefs) (New Project). Its name must match the plan's `{name}`, so the build finds the approved plan and skips planning. That's the whole prompt: nothing after the path is read.

**What happens:**

1. **No questions:** you answered them while planning. Anything the build still has to decide itself is recorded in `work/specs/{name}/assumptions.md` and listed in the PR.
2. **Hands-off:** each task (built, tested, independently verified, committed) → code review → fixes for medium and above → PR → CI repaired until green.
   - **One task at a time by default.** With `build.parallel: 2` to `4`, up to that many ready tasks with no shared files run together. Each is built by a `sir:implementer` agent in its own worktree, on the `implement` model tier, and verified the same way. They land on `build/{name}` in dependency order: fast-forward, or a cherry-pick followed by the checks and then every acceptance criterion verified again on the build branch, so a parallel task meets the same bar as one built on top of the others. A task that conflicts, fails the checks after the pick, or fails a criterion there runs again on its own. A second failure stops the build.
   - **`build.parallel` is the most sir may run at once; sir decides what is safe.** After the surveys, `sir build batch-check` keeps only tasks whose files are known and disjoint; files most of the project's tasks change (from its receipts) count as every task's, except one they only append to, whose appends integrate merges; and if a check fails while another checkout's checks run, then passes alone on the same tree, the project runs one task at a time until `sir build parallel-reset`. `sir build status` says why in `parallel_why`, and `sir build parallel-stats` shows how well the project's file predictions hold. The default is 3 (since 5.24.0): parallel buys time, not cost, and sir runs together only what it found independent. Set `build.parallel: 1` for a strictly sequential build.
3. **If it stops** (a question with no safe answer, a repair limit used up, a wrong contract, the budget), fix the cause and run `/sir:build {name}` to resume.

---

## Step 6: After each build

1. **Read the PR:** the Assumptions section first, then the diff and each task's evidence.
2. **Merge it yourself.** sir merges only under `/sir:yolo` ([Step 7](#step-7-a-whole-initiative-unattended)), which you start by typing it.
3. **Check the follow-ups** it filed with `/sir:task list`, and fold the ones that matter into the next [spec](#step-2-spec) or [brief](#step-4-briefs).
4. **Pull main** before the next [build](#step-5-build).
5. **Every few builds, run `/sir:retro`** to turn repeated problems into permanent fixes.

---

## Step 7: A whole initiative, unattended

For a [New Project](#new-project) whose initiative is planned ([Step 3](#step-3-plan)) and whose briefs exist ([Step 4](#step-4-briefs)), when you would rather review the result than each PR.

```
/sir:yolo {app}
```

`{app}` is the initiative: the name of `work/initiatives/{app}/`. It is required, and the initiative has to exist already: `/sir:yolo` never plans one.

**Before you type it:**
1. **Commit** the spec, the initiative and the briefs, and leave the main checkout on the default branch.
2. **Turn on the OS sandbox** and keep credentials out of the session ([threat model](docs/threat-model.md#for-an-unattended-siryolo)). From here on, nothing waits for a person.
3. **Branch protection that requires a review stops the run** at the first merge. sir never merges with admin rights. Turn that rule off for this repo, or don't use `/sir:yolo`.
4. **Check `yolo.merge_method`** in `.sir/config.yaml`: `merge` (the default) keeps each build's commits, while `squash` and `rebase` follow a repo that uses them.

**What happens:**
1. **It checks you typed it.** `sir yolo start` reads this session's transcript and refuses unless a person typed `/sir:yolo {app}`. Claude, another skill or a prompt injection can't start a run that merges.
2. **Every feature whose dependencies have merged builds, several at once** (`yolo.parallel`, default 2; dependencies come from the roadmap's `Depends on` column, or every earlier phase when it has none, and every feature waits for `scaffold`). Each builds in its own checkout at `.claude/builds/{feature}`, so your main checkout stays on the default branch. `/sir:build work/briefs/{feature}.md` runs there as in [Step 5](#step-5-build), with one difference: **there is no question round.** Every question takes sir's own recommendation and is recorded in that feature's `assumptions.md` and its PR, and one with no sensible recommendation goes in the spec's Open questions. Planning happens inside the build, from the brief.
3. **Each green PR is merged** by `sir yolo merge`. When another feature merged first it brings the branch up to date (`sir build sync`): sir merges its own records itself, a conflict in code goes back to that feature's build, and the updated branch runs CI again. Then it checks everything again: the PR is open, from `build/{feature}` into the default branch, its head is the local build branch, and CI is green. It merges with the head pinned and fast-forwards your default branch.
4. **After `scaffold` merges, init runs again** in each later feature's checkout when its build starts. It fills the checks the scaffold added and turns on init's recommended extras: model routing (`check: sonnet`) when you have none, and the native permission baseline in `.claude/settings.json`. It commits them in that feature's PR (the same files on every branch, so they merge cleanly), never on the default branch. It skips the statusline and stack packs.
5. **It never stops to ask.** A turn that ends mid-run is blocked once by the done-gate, so the run continues.

**If it stops** (any [/sir:build](#step-5-build) stop, a merge GitHub or `sir yolo merge` refuses, an init that fails), the whole initiative stops there, because later features usually build on earlier ones. Fix the cause and type `/sir:yolo {app}` again: it clears the stop, resumes the stopped build, and goes on. `sir yolo status {app}` shows where each feature stands.

**After it is done:** read each merged PR's Assumptions section, then [Step 6](#step-6-after-each-build) items 3 and 5. A run's report also names the init extras it did not apply.
