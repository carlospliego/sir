---
name: yolo
description: Unattended, a whole initiative from its briefs to merged code. Takes an initiative /sir:plan initiative already wrote, then builds every roadmap feature with /sir:build from its brief, several at once when their dependencies have merged (each in its own checkout), answers every question with its own recommendation and corrects a criterion it finds wrong before it is judged (each recorded as an assumption), brings each green PR up to date with the default branch, merges it and fast-forwards the default branch. Every feature after the scaffold re-runs init in its checkout with the checks it detects, plus init's recommended extras. Asks nothing after it starts and runs to the end of the initiative: a feature that cannot be finished is retried, then parked with the features that depend on it, and the rest go on; secret-guard denials block the action and are reported. Halts only on a merge GitHub refuses, a main checkout sir cannot fast-forward, or a stage session without sir's hooks. Typing /sir:yolo <initiative> again resumes it and retries what was parked. Runs only when a person types it.
argument-hint: "<initiative>"
disable-model-invocation: true
allowed-tools: Read, Glob, Grep, Write, Edit, Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/sir.js" *), Bash(node ${CLAUDE_PLUGIN_ROOT}/bin/sir.js *), Bash(git status*), Bash(git diff*), Bash(git log*), Bash(git show*), Bash(git ls-files*), Bash(git fetch*), Bash(git pull --ff-only*), Bash(git worktree*), Bash(git rev-parse*), Bash(git ls-remote*), Bash(git push -u origin *), Bash(gh auth status*), Bash(gh pr view*)
---

# /sir:yolo — initiative → merged features, unattended

A conductor over [/sir:build](../build/SKILL.md). `sir yolo status <initiative>` says what comes next, from files sir already writes. You do that step, then ask again, until it says `done` or `stopped`. Typing `/sir:yolo` is the one approval: from here on **never ask the user anything**, and nobody is watching. The run goes to the end of the initiative: whatever sir can work around never stops it.

Follow [shared conventions](../_shared/conventions.md). `sir` = `node "${CLAUDE_PLUGIN_ROOT}/bin/sir.js"`.

## Step 0 — Start or resume
- The argument (its first word) is the initiative: the `<slug>` of `work/initiatives/<slug>/`, written by `/sir:plan initiative`. It is required. Without it, say `usage: /sir:yolo <initiative>` and stop.
- `sir yolo start <initiative> --session ${CLAUDE_SESSION_ID}`. It queues every roadmap feature in phase order with its brief. It refuses when:
  - the initiative or a brief is missing;
  - sir's hooks are not running in this session;
  - this session's transcript has no `/sir:yolo <initiative>` a person typed;
  - another run is active;
  - the sandbox is on and its run settings cannot be written, or this call ran inside the sandbox (it checks both before gh, which fails there);
  - gh is not authenticated;
  - the main checkout is on a branch that is neither the default branch nor one of this initiative's build branches.

  On a refusal (`ok: false`), report its `reason` and stop.
- Report `steps` and `warnings` once, then the queue as one line (`<slug> · <slug> · …`). A resumed run's `steps` say which stop it cleared and which parked features it gave a fresh start.

## Step 1 — The loop
Run `sir yolo status <initiative>`. Its `actions` are everything you can do now: merges first, then the builds that fit in the free `slots` (`yolo.parallel` features build at once, default 2; a feature builds once every feature it depends on has merged). Do every action, in order, in this turn:
- `merge` (`slug`'s PR is green): `sir yolo merge <initiative> --feature <slug> --wait --session ${CLAUDE_SESSION_ID}`, alone in its own Bash call (no `;`, `&&`, `|` or `cd`; pass the Bash tool a 600000 ms timeout): a compound command stays inside the OS sandbox, where a merge cannot work. A refusal with `sandboxed: true` changed nothing and did not stop the run: run it again alone. It brings the branch up to date with the default branch when another feature merged first, checks the PR again, merges it, and fast-forwards the main checkout's default branch. Report `PR #<pr> merged` in one line. A refusal with `pending: true` changed nothing that needs you: CI is still running (or runs again after the update, `synced: true`); its next status lists the merge again. One with `resync: true` sent the feature back to its build (a conflict or a check that needs a session): a stage resolves it. One with `parked` set the feature aside (the PR cannot be merged as built) and the run goes on: report it in one line. One with `stopped: true` has stopped the run.
- `build`: one stage of feature `slug` in a fresh session: `sir yolo stage <initiative> --feature <slug> --session ${CLAUDE_SESSION_ID}`, alone in its own Bash call with `run_in_background: true` (a stage can outlast a foreground call). Start one for every `build` action, all in this turn. Each hands its feature to a new headless session that runs `/sir:build <brief|slug> --once` in the feature's own checkout (`.claude/builds/<slug>`: plan, a task, review, fix, sync or ship, every check as written; under the run plan has no question round and `/sir:ship` opens the PR without a prompt), then hands it back.

Then wait for a stage's completion notification: never poll, never sleep. Report each in one line from its JSON: `<slug> <stage> · exit <exit> · $<usd> · <seconds>s`, plus any `denied_calls` (Claude Code's denials, each with its command or path) or `gate` rows, and `deps` when it ran (sir installs the dependencies in the stage's checkout before it, with no prompt). A stopped build is recovered here too: the stage resumes it once in a fresh session (`retried`), or parks it (`parked`, with the features it `blocked`). A failed stage session (`failed`) is tried again by the next stage. Add `retried`, `failed` or `parked: <reason>` to the line when present. A refusal (`ok: false`) with `stopped: true` has stopped the run; any other refusal changed nothing: report it. Then run status again.

`next` is the first action's kind; `wait` when stages are running and nothing else can start (wait for a notification); `stopped` or `done`: go to Step 2 once no stage is running. **Never build in this session**: no /sir:build, /sir:do, /sir:review, /sir:fix or /sir:ship here, so this session's context stays small.

If a feature's stage ends and status gives that feature the same action and `detail` as twice before (three times in a row), park it and go on: `sir yolo park <initiative> <slug> --session ${CLAUDE_SESSION_ID} --reason "no progress at <kind>: <detail>"`.

## What never stops the run
The purpose of the run is the whole initiative, unattended. sir works around everything it can and keeps going:
- **A build that stops** (a criterion judged FAIL or UNCLEAR, the repair cap, a red→green proof that fails): the next stage resumes it once in a fresh session for that stop, three times at most in all; then the feature is **parked**. A build out of budget is parked at once.
- **A parked feature** is set aside with its reason. Every feature that depends on it (by the roadmap's `Depends on` column; every feature, for the `scaffold`) is **blocked**: skipped, not built. Everything else goes on.
- **A stage session that fails** is tried again by the next stage; two failures in a row park the feature.
- **A PR behind the default branch** (another feature merged first): `sir yolo merge` carries the default branch into it (`sir build sync`): sir state is merged by sir, the checks run, and a clean update is pushed for CI. A conflict in code, or a check that fails after it, goes back to the feature's next stage, which resolves it; then the feature is reviewed, fixed and shipped again. A build that stopped because its PR conflicts with or is behind the default branch is synced the same way by `sir yolo stage` before its session starts, and that recovery spends no retry: never run `sir build sync` yourself.
- **A PR that cannot be merged as built** (not green, closed, a head that is not the local build branch): the feature is parked. Checks still running: its merge comes up again.
- **An init after the scaffold that fails** in a feature's checkout: that build goes on with the checks from before it, and the report says so.
- **A policy deny**: never a stop. The deny names what to do instead; do that. Never retry a denied call in another form.
- **Something only a person could do** (a git step the gate denies, a fix sir needs): never a stop and never a command handed to the person. Park the feature with what blocks it and what would let it finish (`sir yolo park <initiative> <slug> --session ${CLAUDE_SESSION_ID} --reason "…"`) and go on; the final report says it. Only sir ends the run (`done`, or `stopped` from a stop condition below); the gate refuses `sir yolo stop` from you.
- **The secret guard**: a denial during the run of [credential-read], [credential-print], [secret-env] or [network-upload] blocks that action in every mode. The run goes on without it; `guard_denials` in status lists each for the final report. Never look for the secret another way.

## Stop conditions
Only what a person must act on halts the run:
- GitHub refuses a merge (branch protection that requires a review). sir never merges with admin rights.
- The main checkout cannot be fast-forwarded to the merge (tracked changes outside sir state, a pull that fails, files that do not match after it).
- A stage session sir's hooks did not run in: the policy gate was off, and every later stage would be the same.

Typing `/sir:yolo <initiative>` again clears the stop, gives every parked feature a fresh start, resumes a stopped build, and goes on from where it stopped. To throw a run away instead, the person runs `sir yolo abandon <initiative> [--reset]` in their own terminal.

## Step 2 — Report
From the last `sir yolo status`:
```
/sir:yolo <initiative> — done | stopped: <detail>
Merged: <merged>/<total>   <slug> #<pr> · …
Parked: <slug>: <reason> · … | none
Blocked: <slug> (needs <by>) · … | none
Guard denials: <rule> (<what>) · … | none
Now: <slug> <state> · … | none
Init after scaffold: <checks> · extras: <extras> on <branches> | failed: <reason> (the run went on with the checks from before) | not reached
Assumptions: <per merged build: count, from its PR; amended criteria are among them> — read them in each PR
```
For each parked feature, say in one line what would let it finish. On a stop, say what to do about it. Either way, `/sir:yolo <initiative>` resumes and retries what was parked. Never report `done` unless `sir yolo status` said `done`.

## Guardrails
- **Only `sir yolo merge` merges.** Never merge with gh or the GitHub API yourself, never with admin rights, never a PR the status did not name.
- **Never ask; recommend.** Every question takes your recommendation and is recorded (`sir build assume`), including a `/sir:do` question with no clear one, which `/sir:build` alone would stop for. A criterion found wrong before it is judged is corrected with `sir task amend`, not stopped for ([/sir:do's build mode](../do/SKILL.md#build-mode)). A judged criterion, an exhausted repair cap, a red→green proof that fails and the budget still stop a build; the run recovers or parks it and goes on.
- **Stay inside the OS sandbox.** Never set `dangerouslyDisableSandbox` [sandbox-bypass]. If `sir yolo start` refuses because the sandbox protects its settings, report the command it names: the person who typed `/sir:yolo` runs it once in their own terminal.
- **This session conducts; stage sessions build.** Every `/sir:build` guardrail holds in every stage session: never commit or push yourself, never skip verification, a red→green proof or `sir ship verify`, never shorten a stage.
- **Never edit `.sir/runs/yolo/`, `.sir/runs/yolo-marker.json` or `.sir/runs/build/`** by hand: the gate denies it. State changes go through `sir yolo …` and `sir build …`.
- **Never switch branches yourself**: each feature builds on `build/<slug>` in its own checkout under `.claude/builds/`, and the main checkout stays on the default branch; `sir yolo merge` fast-forwards it.
- **Follow the [shared conventions](../_shared/conventions.md) exactly**: JSON input written with the Write tool, one simple command per Bash call, the CLI called by its full path, no heredocs or `sed -i` edits.
