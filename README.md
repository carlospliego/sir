# sir

**A stack-agnostic software-development harness for Claude Code**, built from the [FSAD playbook](https://github.com/tbeack/fsad_playbook): plan with falsifiable acceptance criteria, execute in isolated worktrees, have *independent* agents verify every criterion, review with validated findings, and ship to GitHub behind an enforced permission gate.

> Agent = Model + Harness. The model decides; the harness executes, checks, and remembers.

- **Works with any stack.** Test/lint/typecheck/build/format commands are *detected* at `/sir:init` (Node, Python, Rust, Go, JVM, Ruby, .NET, Elixir, PHP, Makefile/justfile) and saved per repo. Skills only ever call `checks.*`. A check that needs a machine-wide resource only one run may use (a simulator, a Docker port) lists it under `resources`, and sir locks it across parallel tasks.
- **Stack packs** add stack-specific review lenses, check hints, policy rules and lessons without touching the core (`sir pack add python`, `node-typescript`; write your own `pack.yaml`).
- **Zero dependencies.** Node ≥18 and git. `gh` for shipping.
- **Meets the playbook's 15-question harness checklist** — each question is an executable check ([docs/checklist.md](docs/checklist.md)).

## Install

Needs **Claude Code 2.1.319 or later**: it fixes a sandbox escape when creating a worktree, which every sir task uses. `sir build start` refuses older versions and `sir init` warns about them.

```
/plugin marketplace add carlospliego/sir
/plugin install sir@sir
```
Or for one session from a checkout: `claude --plugin-dir /path/to/sir`. Then, in your repo: `/sir:init`.

## The loop

**New to sir?** [PDLC.md](PDLC.md) walks through a whole project or feature, from spec to merged PR: which command to run at each step, and what you hand off.

| Step | Skill | What it does |
|---|---|---|
| Set up | `/sir:init` | Detect the stack, confirm checks, scaffold `.sir/` (config, policy, lessons) and `work/` (todo index, task contracts). Idempotent. |
| Spec | `/sir:spec <name>` | The product spec, *what* and *why*: one-question-at-a-time interview → `docs/<name>.md` (a feature: `docs/features/<name>.md`) with numbered, testable requirements, decisions, non-goals and constraints → `sir spec check` → an independent `/sir:review spec` pass → your approval. Hands off to `/sir:plan initiative` or `/sir:build`. Never writes stories, tasks or code. |
| Plan | `/sir:plan feature <slug>` | Context sweep → discovery → `spec.md` → `plan.md` → `tasks.json`, each gated; traceability check; imports tasks as contracts. `initiative <slug>` for bigger efforts: architecture and roadmap docs, then one brief per roadmap feature (`work/briefs/<feature>.md`) for `/sir:build`. |
| Capture | `/sir:task add` | One-question-at-a-time interview → a task contract with falsifiable ACs. `task next` ranks what is ready. |
| Execute | `/sir:do <ID>` | Survey → one round of blocking questions → worktree → implement → checks → **independent verification** → bounded repair → receipt. Resumable. Never commits. |
| Verify | `/sir:verify <ID>` | Human-authored `enumerate:` gates, one read-only verifier per AC, an adversarial refuter per PASS, recorded evidence. |
| Review | `/sir:review [code\|security\|spec\|plan]` | Pre-pass linters/scanners → parallel read-only specialists → validators uphold or reject every finding against a proof standard → validated report + re-review ledger. |
| Fix | `/sir:fix` | Validated findings → fix-author proposal → regression test proven red→green → commit on a fix branch → PR on approval. |
| Ship | `/sir:ship` | Ship branch (never the default), merge task worktrees, archive tasks, changelog + version, approved commit, from-disk verify, push, PR with evidence, shipped predicates. |
| Build | `/sir:build <brief>` | Hands-off, from a brief to a green PR: one question round, then plan → do (each task committed onto `build/<slug>`; with `build.parallel` above 1 (the default is 3), independent tasks run together, each built by a `sir:implementer` in its own worktree) → review → fix → ship. Assumptions it made are listed in the PR. Optional budget, subagents included. |
| Initiative | `/sir:yolo <initiative>` | Unattended, a whole planned initiative: `/sir:build` for every roadmap feature in order with no question round (its own recommendations, recorded as assumptions, including a wrong criterion it corrects before it is judged), several features at once when their dependencies have merged, each in its own checkout under `.claude/builds/`; each green PR brought up to date with the default branch and merged by `sir yolo merge` after it re-checks the PR; init re-run in each feature's checkout after the scaffold. Starts only from a `/sir:yolo` a person typed; stops the initiative on any build stop. The typing session only conducts: every build stage runs in a fresh headless session (`sir yolo stage`), so no stage re-reads the context of the ones before it. |
| Measure | `/sir:metrics` | Paired speed/quality KPIs (first-pass verification, repairs, cycle time, cost per accepted change, review precision, repeat incidents, policy friction) computed from sir's own records. |
| Improve | `/sir:retro` | Mine policy decisions, traces, verification history and reviews → one approved fix per recurring failure (test, rule, lesson, description). |

## How it works

Skills orchestrate, subagents do scoped work under explicit tool allowlists, and every state change goes through the deterministic CLI (`bin/sir.js`, backed by `lib/`) into files in your repo.

```mermaid
flowchart LR
    U([You]) --> INIT["/sir:init<br/>detect stack, scaffold .sir/ + work/"]
    INIT --> SPEC["/sir:spec name<br/>docs/name.md: what and why"]
    SPEC --> PLAN["/sir:plan feature|initiative<br/>spec.md → plan.md → tasks.json"]
    U --> TASK["/sir:task add|next|list|show<br/>contracts with falsifiable ACs"]
    PLAN -->|imports tasks| CONTRACTS[("work/tasks/*<br/>work/todo.md")]
    TASK --> CONTRACTS
    CONTRACTS --> DO["/sir:do ID | next<br/>survey → worktree → implement → verify → repair"]
    DO --> VERIFY["/sir:verify ID<br/>(also run inside /sir:do)"]
    DO --> REVIEW["/sir:review code|security|spec|plan"]
    REVIEW --> FIX["/sir:fix<br/>patch + regression test → fix branch → PR"]
    DO --> SHIP["/sir:ship<br/>ship branch, merge worktrees, changelog, PR"]
    U --> BUILD["/sir:build brief<br/>hands-off: plan → do → review → fix → ship"]
    BUILD -.->|build mode| PLAN & DO & REVIEW & FIX & SHIP
    U --> YOLO["/sir:yolo initiative<br/>every brief: build → merge, unattended"]
    YOLO -.->|each feature| BUILD
    FIX --> GH[(GitHub PR)]
    SHIP --> GH
    STATE[(".sir/runs/<br/>traces, receipts, verdicts,<br/>review ledgers, policy log")] --> METRICS["/sir:metrics<br/>paired speed/quality KPIs"]
    STATE --> RETRO["/sir:retro<br/>one fix per failure signal"]
    RETRO -->|"approved fixes: tests, policy rules, lessons"| STATE

    subgraph Agents["Subagents"]
        SUR[surveyor · read-only]
        ACV[ac-verifier · read-only]
        ACR[ac-refuter · read-only]
        RS[review-specialist · read-only]
        RV[review-validator · read-only]
        FA["fix-author · writes .sir/runs/fix/ only"]
    end
    DO -.-> SUR
    VERIFY -.-> ACV & ACR
    REVIEW -.-> RS & RV
    FIX -.-> FA

    CLI["bin/sir.js: deterministic CLI<br/>checks, task, verify, receipt, git, ship, …"]
    DO & VERIFY & REVIEW & FIX & SHIP & PLAN & TASK & INIT & BUILD -->|"node sir.js …"| CLI
    CLI --> STATE
    CLI --> CONTRACTS
```

### One `/sir:do` run

```mermaid
flowchart TD
    A[Resolve task ID] --> B{Valid contract?}
    B -- no --> P["/sir:plan first"]
    B -- yes --> C["surveyor agent<br/>files, conventions, overlaps, blocking questions"]
    C --> Q{Blocking questions?}
    Q -- yes --> ASK[Ask the user once] --> D
    Q -- no --> D[Size check]
    D --> E["sir git preflight → isolate in a git worktree<br/>checkpoint: implementing"]
    E --> F["Implement within scope<br/>sir checks run all (commands from .sir/config.yaml)"]
    F --> G["Verify independently<br/>enumerate gates → one ac-verifier per AC<br/>→ ac-refuter attacks every PASS"]
    G --> H{All ACs pass?}
    H -- yes --> I["sir receipt write → sir task done<br/>release claim, keep worktree"]
    H -- FAIL --> R["Repair what the evidence names<br/>re-run checks, re-verify failing ACs only"]
    R --> CAP{"attempts &lt; verify.repair_cap<br/>(default 3)"}
    CAP -- yes --> G
    CAP -- no --> X[Exhaustion report, stop]
    H -- UNCLEAR --> STOP[Stop and ask]
    I --> J["Hand-off<br/>never commits or pushes: /sir:ship does that"]
```

### Hooks

One dispatcher (`hooks/bin/sir-hook.js`) runs every handler for an event in order; the first non-empty output wins and tracing runs last. A failing handler never stops the others, with one exception: on `PreToolUse` the policy gate fails closed and its deny ends the event (see [Safety](#safety-the-permission-gate)).

```mermaid
flowchart LR
    CC((Claude Code<br/>session)) --> SS[SessionStart] --> H1["state-spine<br/>injects the active task state"] --> T[(trace)]
    CC --> PRE[PreToolUse] --> H2["policy-gate<br/>deny / ask, never allow"] --> H3["model-route<br/>fills a missing model or effort on agent spawns"]
    CC --> POST[PostToolUse] --> H4["context-monitor<br/>warns to checkpoint when context runs low"] --> T
    CC --> FAIL[PostToolUseFailure] --> T
    CC --> STOPE[Stop] --> H5["done-gate<br/>blocks a stop mid-run, once"] --> T
    CC --> SUB[SubagentStop] --> H6["return-validator<br/>agent must return its JSON schema"] --> T
    CC --> PC[PreCompact] --> H7["pre-compact<br/>records the task and step in flight"]
    T --> REC[("traces → /sir:metrics, /sir:retro")]
```

## Safety: the permission gate

A `PreToolUse` hook classifies every tool call (each shell segment, including `$(…)`, heredocs and `bash -c`; every path read or written) and can only **tighten** Claude Code's own permissions — it never returns "allow".

The gate judges one call at a time; it is not a boundary. It cannot see what a test script does, limit where data goes over the network, or stop a prompt injection that leads to an allowed call. `/sir:yolo` runs without Claude Code's OS sandbox, which blocks build tools on macOS: during a run the gate denies reading credential stores, printing stored credentials, dumping the environment and uploads in every policy mode; the run goes on without the action and its final report lists each denial. Keep secrets off disk (SSH agent, fine-grained `gh` token). The sandbox is still there for `/sir:build` if you want it (`sir policy suggest-settings --write`). [docs/threat-model.md](docs/threat-model.md) lists what sir stops, what it does not, and what you provide.

| Class | enforce | warn (default for new repos) |
|---|---|---|
| read, local-write | — | — |
| shared-write, outward, unparseable | ask | logged |
| protected (secrets, the policy file, `.git/`) | **deny** | **deny** |
| destructive (force-push, push/commit on default branch, `reset --hard`, `rm -rf`, `terraform destroy`, …) | **deny** | **deny** |

**The gate fails closed, in every mode (warn included).** If the gate itself errors (a bug, or `lib/policy` failing to load), every tool outside the read-only set is denied, while `Read`, `Grep`, `Glob` and the other read tools still pass so the session can inspect the failure. If the hook input cannot be read (empty, unparseable, no `tool_name`, or stdin still open after `SIR_HOOK_STDIN_MS`), every call is denied. Each of these denies is logged as class `gate-error` in `.sir/runs/policy-decisions.jsonl`, through the same writer as every other gate decision.

`git push` is allowed without a prompt only for the branch `/sir:ship` is shipping, in that session. Read-only agents (verifiers, reviewers, surveyor) cannot change state at all. Full rule list: [docs/policy-reference.md](docs/policy-reference.md). Explain any call: `node <plugin>/bin/sir.js policy explain "<command>"`. Kill switch (humans): start Claude Code with `SIR_POLICY=off`; it also turns off the fail-closed denies. `SIR_HOOK_STDIN_MS` (default `3000`) sets how many milliseconds a hook waits for its input to close: on a timeout the gate denies the call, and other events still use the payload received so far.

## What sir writes in your repo

```
CLAUDE.md                 a ≤100-line map (only if you have none)
.sir/config.yaml          checks, prefix, versioning, budgets  (committed)
.sir/policy.yaml          your tighten-only policy overrides   (committed; agent cannot edit)
.sir/lessons.md           reviewed lessons keyed by path glob  (committed)
.sir/runs/                traces, decision log, receipts, review runs (gitignored)
work/todo.md              task index
work/tasks/PFX-NNN.md     task contracts (+ .acs.json verification records)
work/specs/<slug>/        spec.md, plan.md, tasks.json
```

## Development

```bash
npm run check        # self-lint + policy/checklist doc drift + unit and e2e tests (zero deps)
npm run validate     # claude plugin validate --strict
npm run inventory    # component inventory + token cost
npm run e2e -- <case> [<case>...] [--runs N --json out.json]   # real headless sessions against evals/<case> (costs tokens)
node scripts/eval-report.js --from-e2e out.json   # pass rate / mean score vs evals/baseline.json; exit 1 on regression
node scripts/e2e.js ship-github-live              # LIVE: real push + PR to your private sandbox repo (evals-live/)
npm run e2e:hands-off # LIVE: plan → do in auto mode with only the permissions sir's skills grant
npm run e2e:build    # LIVE: /sir:build from a brief to a green PR in auto mode (local origin, gh stub)
npm run e2e:yolo     # LIVE: /sir:yolo on a new project's two-feature initiative, enforce mode: each PR merged, init after the scaffold
npm run pr-check     # before opening a PR (there is no CI): lint, tests, validation, eval scaffolds + the three live cases in parallel (--no-live to skip)
npm run bench        # hook latency budgets (gate p95 ≤ 60 ms, post-tool p95 ≤ 50 ms)
npm run eval         # claude plugin eval (sandboxed; git-dependent cases need Linux)
node scripts/checklist-audit.js     # the 15-question audit → docs/checklist.md
```
See [docs/architecture.md](docs/architecture.md) for the design, [.claude/CLAUDE.md](https://github.com/carlospliego/sir/blob/main/.claude/CLAUDE.md) for contributor rules, and [CHANGELOG.md](CHANGELOG.md).

## License

MIT
