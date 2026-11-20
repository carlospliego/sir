---
name: yolo
description: Unattended, a whole initiative from its briefs to merged code. Takes an initiative /sir:plan initiative already wrote, then builds every roadmap feature in phase order with /sir:build from its brief, answers every question with its own recommendation and corrects a criterion it finds wrong before it is judged (each recorded as an assumption), merges each green PR, fast-forwards the default branch and starts the next. After the scaffold feature merges it re-runs init with the checks it detects, plus init's recommended extras. Asks nothing after it starts. Stops the initiative on any build stop or a merge GitHub refuses; typing /sir:yolo <initiative> again resumes it. Runs only when a person types it.
argument-hint: "<initiative>"
disable-model-invocation: true
allowed-tools: Read, Glob, Grep, Write, Edit, Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/sir.js" *), Bash(node ${CLAUDE_PLUGIN_ROOT}/bin/sir.js *), Bash(git status*), Bash(git diff*), Bash(git log*), Bash(git show*), Bash(git ls-files*), Bash(git fetch*), Bash(git pull --ff-only*), Bash(git worktree*), Bash(git rev-parse*), Bash(git ls-remote*), Bash(git push -u origin *), Bash(gh auth status*), Bash(gh pr view*)
---

# /sir:yolo — initiative → merged features, unattended

A conductor over [/sir:build](../build/SKILL.md). `sir yolo status <initiative>` says what comes next, from files sir already writes. You do that step, then ask again, until it says `done` or `stopped`. Typing `/sir:yolo` is the one approval: from here on **never ask the user anything**, and nobody is watching.

Follow [shared conventions](../_shared/conventions.md). `sir` = `node "${CLAUDE_PLUGIN_ROOT}/bin/sir.js"`.

## Step 0 — Start or resume
- The argument (its first word) is the initiative: the `<slug>` of `work/initiatives/<slug>/`, written by `/sir:plan initiative`. It is required. Without it, say `usage: /sir:yolo <initiative>` and stop.
- `sir yolo start <initiative> --session ${CLAUDE_SESSION_ID}`. It queues every roadmap feature in phase order with its brief. It refuses when:
  - the initiative or a brief is missing;
  - sir's hooks are not running in this session;
  - this session's transcript has no `/sir:yolo <initiative>` a person typed;
  - another run is active;
  - the sandbox is on and its run settings cannot be written, or this call ran inside the sandbox (it checks both before gh, which fails there);
  - the sandbox is on and a credential is in the environment (`GH_TOKEN`, cloud keys, `NPM_TOKEN` …), where every sandboxed dependency could read it. The person unsets it for the session and types `/sir:yolo` again; gh keeps working from its own login;
  - gh is not authenticated;
  - the main checkout is on a branch that is neither the default branch nor one of this initiative's build branches.

  On a refusal (`ok: false`), report its `reason` and stop.
- Report `steps` and `warnings` once, then the queue as one line (`<slug> · <slug> · …`). A resumed run's `steps` say which stop it cleared.

## Step 1 — The loop
Run `sir yolo status <initiative>`, act on `next`, then run status again. Repeat until `next` is `done` or `stopped`.
- `build`: build feature `slug` with [/sir:build](../build/SKILL.md). Read its SKILL.md the first time this comes up, and follow its Steps 0 to 2 with the stage skills in build mode, as written. The argument is `brief` when `started` is false, and `slug` when it is true (a resume). `sir build status` reports `yolo: <initiative>` for these builds. Under it, plan's build mode has no question round, and `/sir:ship` opens the PR without a prompt. When the build loop ends (`done` or `stopped`), give its Step 3 report in one line (PR, tasks, assumptions, budget), then return here.
- `init`: the `scaffold` feature merged. Write the commit message with the Write tool to `.sir/runs/input/yolo-init.txt`: `Re-run init after scaffold`, a blank line, then the session's commit attribution lines if your environment specifies any. Then run `sir yolo init <initiative> --session ${CLAUDE_SESSION_ID} --message-file .sir/runs/input/yolo-init.txt`. It starts the next feature's build and re-runs init on that branch with the checks it detects. It applies init's recommended extras: model routing when the config has none, and the native permission baseline with the OS sandbox in `.claude/settings.json`. Then it verifies and commits those files there. Report `checks` and `extras` in one line. `skipped_extras` (statusline, stack packs) go in the final report.
- `merge`: the build's PR is green. Run `sir yolo merge <initiative> --session ${CLAUDE_SESSION_ID}` alone in its own Bash call (no `;`, `&&`, `|` or `cd`): a compound command stays inside the OS sandbox, where a merge cannot work. A refusal with `sandboxed: true` changed nothing and did not stop the run: run it again alone. It checks the PR again, merges it, and puts the main checkout on the default branch at the merge. Report `PR #<pr> merged` in one line. A refusal (`ok: false`) has already stopped the run: the next status says `stopped`.
- `stopped`: go to Step 2.
- `done`: go to Step 2.

If a step ends and status names the same `next` and `detail` as before it, stop: `sir yolo stop <initiative> --reason "no progress at <next>: <detail>"`.

## Stop conditions
Nobody is watching, so a stop blocks as little as it can.
- **A feature stops; the run goes on.** A build that stops, for any of `/sir:build`'s stop conditions (its budget included) except the two yolo answers itself (a question with no clear recommendation, and a wrong criterion `sir task amend` can correct), blocks that feature and the features whose phase depends on it. `sir yolo status` goes on with every other feature; it reports `stopped` only when nothing is left to build. A policy deny it cannot route around stops that build the same way (`sir build stop`); never retry a denied call in another form.
- **Not stops:** a change someone left uncommitted in the main checkout (`sir build start` commits it on the build branch and records it as an assumption), a host or cache the sandbox would block (the run's sandbox allows them), and a Playwright browser install (`sir tools playwright-install`).
- **The run stops** only for a merge `sir yolo merge` refuses (a PR that is not green, not open, behind or conflicting, has a head that is not the local build branch, or that GitHub refuses, such as branch protection that requires a review; sir never merges with admin rights) and an init that fails to apply, verify or commit.

Typing `/sir:yolo <initiative>` again clears the stop, resumes every stopped build, and goes on from where it stopped.

## Step 2 — Report
From the last `sir yolo status`:
```
/sir:yolo <initiative> — done | stopped: <detail>
Merged: <merged>/<total>   <slug> #<pr> · …
Now: <slug> <state> | none
Blocked: <each queue row whose state is stopped or blocked, with its reason> | none
Init after scaffold: <checks> · extras: <extras> | skipped: <reason> | not reached
Not applied: <skipped_extras, when init ran>
Assumptions: <per merged build: count, from its PR; amended criteria are among them> — read them in each PR
```
On a stop, say what to do about it, and that `/sir:yolo <initiative>` resumes. To undo the run instead, the person runs `sir yolo abandon <initiative>` in their own terminal (add `--reset` to put the default branch back where the run started, when nothing merged). Never report `done` unless `sir yolo status` said `done`.

## Guardrails
- **Only `sir yolo merge` merges.** Never merge with gh or the GitHub API yourself, never with admin rights, never a PR the status did not name.
- **Never ask; recommend.** Every question takes your recommendation and is recorded (`sir build assume`), including a `/sir:do` question with no clear one, which `/sir:build` alone would stop for. A criterion found wrong before it is judged is corrected with `sir task amend`, not stopped for ([/sir:do's build mode](../do/SKILL.md#build-mode)). What still stops a feature: a judged criterion, an exhausted repair cap, a red→green proof that fails, the budget, a policy deny. What stops the run: a merge GitHub refuses.
- **Stay inside the OS sandbox.** Never set `dangerouslyDisableSandbox` [sandbox-bypass]. The run's sandbox allows every host, localhost and the usual caches and hides credentials; browsers install with `sir tools playwright-install` [sandbox-download]. If `sir yolo start` refuses because the sandbox protects its settings, report the command it names: the person who typed `/sir:yolo` runs it once in their own terminal.
- **Every `/sir:build` guardrail holds** in every build: never commit or push yourself, never skip verification, a red→green proof or `sir ship verify`, never shorten a stage.
- **Never edit `.sir/runs/yolo/`, `.sir/runs/yolo-marker.json` or `.sir/runs/build/`** by hand: the gate denies it. State changes go through `sir yolo …` and `sir build …`.
- **Never switch branches yourself**: `sir build start` and `sir yolo merge` move the main checkout.
- **Follow the [shared conventions](../_shared/conventions.md) exactly**: JSON input written with the Write tool, one simple command per Bash call, the CLI called by its full path, no heredocs or `sed -i` edits.
