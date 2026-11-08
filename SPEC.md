# SPEC — `sir`: a core software-development harness plugin for Claude Code

| Field | Value |
|---|---|
| Status | **Implemented — v1.0.0 (M0–M7 complete; 15/15 checklist questions pass, see docs/checklist.md)** |
| Date | 2026-10-17 |
| Source | [tbeack/fsad_playbook](https://github.com/tbeack/fsad_playbook) (FSAD methodology, Harness Engineering page, `fsad-harness` v0.2.0 plugin) |
| Scope | One Claude Code plugin. Stack-agnostic. No org, person, tracker or language coupling. |

---

## 1. Goal

Build a single Claude Code plugin that gives any software repo — any language, any stack — a harness that the FSAD playbook would rate as **"great"**:

> **Definition of "great" (the goal this spec is measured against):**
> 1. **Maturity L2 fully populated, plus the L3 "Control & Trust" layer** of the playbook's harness ladder (durable state, real checks, capped retries, enforced policy, approval gates for irreversible actions, tracing, rollback points).
> 2. **All 15 questions of the playbook's harness checklist answer "yes"** for a repo using the plugin (or "N/A" with a written reason). See §9 for the mapping.
> 3. **Every prose rule has a mechanical check** ("say it once as guidance, again as a check") — each guardrail in a skill is backed by a hook, a tool allowlist, a schema, or an eval.
> 4. **Zero stack coupling** — no hardcoded test/lint commands, languages, forges, trackers, paths outside the repo, or personal MCP servers. Everything stack-specific is *detected* and written to per-repo config.
> 5. **The plugin tests itself** — `claude plugin validate` passes, a plugin eval suite + fixture repos run in CI, and every past failure becomes a permanent eval case.

### Non-goals
- Not a playbook website, Q&A bot, or prompt rewriter (playbook's `playbook-assistant`, `prompt-improver` are dropped).
- Not a durable workflow engine (no mid-tool-call checkpointing / exactly-once). We provide *resumable state*, not a runtime.
- Not multi-repo orchestration (playbook's `sync` across a project registry is dropped).
- Not pod/people process (PM/UX roles, KPIs dashboards). We emit the *data* KPIs need; we don't build dashboards.
- No stack-specific packs in v1 (e.g. "React pack"). Extension points are defined so such packs can be separate plugins later.

---

## 2. Design principles (from the playbook, made binding)

| # | Principle | Playbook source | How `sir` enforces it |
|---|---|---|---|
| P1 | **Spec → plan → tasks → execute → verify → ship**, each phase gated | fsad (5-phase loop) | Skills map 1:1 to phases; each ends at an explicit user gate. |
| P2 | **Models forget. Hooks don't.** | fsad, practices | Anything that must always happen is a hook, not a sentence. |
| P3 | **Contract before the first tool call** (`goal, inputs, output, constraints, done_when`) | harness | Task file is the contract; `do` refuses to execute a task without falsifiable ACs. |
| P4 | **Context is a map, not a manual** | harness, practices | CLAUDE.md template ≤100 lines; skills ≤~300 lines with progressive-disclosure sibling files. |
| P5 | **State, not transcript** | harness | Durable state lives in repo files; SessionStart/post-compact re-injects a short state spine. |
| P6 | **Model suggests → policy checks → tool executes** | harness | PreToolUse policy gate driven by one data file; permissions + sandbox both. |
| P7 | **The producer never judges its own work** | harness, `ac` skill | Verifiers/refuters are separate agents with read-only tool allowlists (enforced, not prompted). |
| P8 | **Bounded loops, then escalate** | harness | Repair cap (default 3) with mandatory exhaustion report; no silent spinning. |
| P9 | **Tools compute, agents judge** | kpis, harness | Deterministic checks (tests/lint/scanners/`enumerate:`) run first; output is trimmed to failures + log path. |
| P10 | **Evidence travels with the output** | harness | Every completed task emits a change receipt; PRs include the evidence block. |
| P11 | **Decompose by context boundary, not job title** | harness (anti "telephone game") | Fan-out is per AC / per file-set / per lens, never planner→coder→tester pipelines. |
| P12 | **Fix the failure class, not the run** | harness | `retro` skill routes lessons to a test, policy, hook, tool description, or CLAUDE.md — with human approval. |
| P13 | **Fit the harness to the risk** | harness (ladder) | Features are tiered; L3 controls are on by default but have a `warn` mode and per-repo opt-out. |

---

## 3. Architecture

```
sir/                                   ← plugin root (this repo)
  .claude-plugin/
    plugin.json                        name: "sir"
    marketplace.json                   self-hosted marketplace
  skills/                              ← user-facing workflows (§5)
    init/ task/ plan/ do/ verify/ review/ fix/ ship/ retro/
    _shared/                           ← included references (not a skill): asking-the-user.md,
                                         ac-verification.md, exhaustion-report.md, output-contracts.md
  agents/                              ← subagent definitions with enforced tool allowlists (§6)
  hooks/
    hooks.json                         ← registers all hooks (§7)
    bin/                               ← hook scripts (Node, zero deps, POSIX-portable)
  policy/
    default-policy.yaml                ← side-effect classes → allow/ask/deny (§7.2)
  schemas/                             ← JSON Schemas: config, task, finding, coverage, receipt, trace (§8)
  templates/                           ← CLAUDE.md, task, spec, plan, CHANGELOG, REVIEW.md
  evals/                               ← plugin eval suite + fixture repos (§10)
  lib/                                 ← zero-dependency Node modules (YAML subset, schema validator, policy engine, task model)
  bin/sir.js                           ← deterministic CLI the skills call ("tools compute, agents judge")
  scripts/                             ← self-lint (frontmatter, hygiene), test runner, build docs from registry
  docs/                                ← user docs; generated tool/policy reference
  test/                                ← unit tests (node:test)
  SPEC.md  README.md  CHANGELOG.md  .claude/CLAUDE.md   (a root CLAUDE.md is flagged by `plugin validate --strict`)
```

### 3.1 Per-repo footprint (what `sir` writes into a user's project)

One state root, one config file, one gitignored runs dir — fixing the playbook's three-roots problem (`planning/`, `.planning/`, `.plan-review/`).

```
<repo>/
  CLAUDE.md                            ← ≤100-line map (only if absent; never overwritten)
  .sir/
    config.yaml                        ← committed. prefix, paths, checks, forge, versioning, policy mode
    policy.yaml                        ← committed. repo overrides on top of plugin default policy
    lessons.md                         ← committed. reviewed long-term lessons, keyed by path/area
    runs/                              ← gitignored. traces, review runs, receipts, logs, locks
  work/                                ← committed, human-readable (path configurable)
    todo.md                            ← index: `- [ ] \`PFX-001\` — title → [PFX-001.md](tasks/PFX-001.md)`
    tasks/PFX-001.md                   ← the task contract (§8.1)
    tasks/PFX-001.acs.json             ← verification verdicts
    done/                              ← shipped tasks (links in todo.md rewritten on move)
    specs/<slug>/spec.md plan.md tasks.json
    initiatives/<slug>/project.md architecture.md roadmap.md verification.md
    briefs/<feature>.md                ← one per roadmap feature (`sir plan briefs`); the input to /sir:build
```

Config discovery: walk up from `cwd` to the first `.sir/config.yaml`; otherwise plugin defaults. **No global registry, nothing stored in `${CLAUDE_PLUGIN_ROOT}`** (the playbook's registry-in-plugin-cache is wiped on update).

### 3.2 Stack-agnosticism strategy

- `init` **detects** the stack (manifests: `package.json`, `pyproject.toml`, `Cargo.toml`, `go.mod`, `pom.xml`, `Gemfile`, `*.csproj`, `Makefile`, `justfile`, CI files…) and *proposes* `checks:` commands (`test`, `lint`, `typecheck`, `build`, `format`). The user confirms; they're written to `.sir/config.yaml`. Skills only ever call `checks.*` — never a literal tool.
- Review pre-passes probe for available tools with `command -v` (linters, gitleaks, semgrep, osv-scanner, …) and degrade gracefully, reporting what was *not* run.
- Forge is **GitHub only** in v1 (`gh` CLI; `init` checks `gh auth status`). Forge calls are isolated in one place in `ship`/`fix` so another forge can be added later. Versioning is `semver | calver | none` with configured `version_files`.
- All shell is POSIX `sh` or Node; no `sed -i ''`, no Ruby, no macOS-only assumptions. CI runs on Linux + macOS.
- No hardcoded model names or context-window sizes; budgets are expressed as fractions of the live window.

---

## 4. Harness component coverage

The playbook's 10-component blueprint, and what `sir` provides for each.

| Component | `sir` implementation | Ladder |
|---|---|---|
| **Context Builder** | CLAUDE.md template (map), `SessionStart` hook injects a ≤30-line *state spine* (active task, its ACs, branch/worktree, policy mode, open approvals); same spine re-injected after compaction (`SessionStart` matcher `compact`); skills load sibling files on demand. Context-pressure monitor warns at configurable thresholds. | L1–L2 |
| **Model tiering** | Agent frontmatter sets tiers by role (orchestrate / implement / check) via `model:` aliases only; configurable in `.sir/config.yaml`. Verifiers default to a different tier than the implementer. | L2 |
| **Tool Registry** | `policy/default-policy.yaml` catalogs tool patterns with a **side-effect class** (`read`, `local-write`, `shared-write`, `outward`, `destructive`). `scripts/gen-docs` generates the human reference from it (never the reverse); a check fails on dangling entries. | L3 |
| **Policy Gate** | `PreToolUse` hook evaluates every call against the merged policy → `allow / ask / deny`, returns deny reason to the model, logs every decision. `mode: warn → enforce`. Protected paths (e.g. `.env*`, `.sir/policy.yaml` itself) are deny-by-default. | L3 |
| **Sandbox** | Each executed task runs in its own git worktree (`EnterWorktree`); `init` recommends enabling Claude Code's OS sandbox and writes suggested `permissions` into `.claude/settings.json` (shown as a diff, user-approved). | L2–L3 |
| **Observe & Trim** | `checks.*` are run through a wrapper that writes full output to `.sir/runs/logs/` and returns only failures + summary + log path. Subagent returns are validated against schemas; free-text returns are treated as failures. | L2 |
| **Verifier** | `verify` (shared by `do`): one read-only verifier per AC, blind to siblings; a refuter per PASS defaulting to REFUTED; orchestrator spot-checks refutations; `enumerate:` deterministic gates; UNCLEAR always stops. | L2 |
| **Memory** | Three tiers: turn (scratchpad), task (`work/` files), long-term (`.sir/lessons.md`, keyed by path/area). Promotion to long-term only through `retro` with human approval. Every memory write has a named reader (SessionStart loads lessons for paths the active task touches). | L2 |
| **Result** | Change receipt JSON per task (§8.4) + evidence block in the PR body; release checks (changelog, version files consistency) in `ship`; human approval before push/PR. | L2–L3 |
| **Tracing & Cost** | Async `PostToolUse`/`SubagentStop`/`Stop` hooks append spans to `.sir/runs/traces.jsonl` (stage, agent, tool, duration, tokens where available). Receipts summarize totals; `do` compares estimate vs. actual. | L3 |
| **Subagents** | Defined in `agents/` with role, tier, tool allowlist, required return schema; orchestrator-only writes to shared files; partitioned file ownership in multi-task runs (Removed 2026-11-06 by hands-off-prereqs: tasks run one at a time.). | L2 |

---

## 5. Skills

Lean set merged from the playbook's 19. All invoked as `/sir:<name>`. Each SKILL.md ≤~300 lines; bulk goes into sibling files. Side-effecting skills set `disable-model-invocation: true`.

| Skill | Phase | Replaces (playbook) | Purpose |
|---|---|---|---|
| `init` | setup | init | Detect stack, write `.sir/config.yaml`, scaffold `work/`, CLAUDE.md (if absent), `.gitignore` entries, suggested permissions. Idempotent; re-run fills gaps only. Ends with on-disk ✓/✗ check. |
| `task` | intake | add-task, next | `task add` (one-question-at-a-time interview → contract file + todo entry, mkdir lock, ID uniqueness), `task next [N]` (rank by readiness: well-formed contract, deps met), `task list`. |
| `spec` | product spec | — | The product spec (what and why) for a new project or a feature: reads the repo and any draft, interviews one question at a time, writes `docs/<name>.md` or `docs/features/<name>.md` (sections: Goal, Users and main flows, Requirements as `- R-n:` lines, Decisions already made, Non-goals, Constraints, Open questions), runs `sir spec check` (required sections, numbered requirements falsifiable by the AC lint, design links that exist) and an independent `/sir:review spec` pass, then hands off to `plan initiative` or `build`. Writes no stories, tasks or code; never commits. |
| `plan` | spec + plan | prd, plan, set-context | `plan feature <slug>`: discovery (≤8 questions) → `spec.md` → `plan.md` → `tasks.json` → **import into todo.md** as real task contracts. `plan initiative <slug>`: project/architecture/roadmap/verification docs, then `sir plan briefs` writes `work/briefs/<feature>.md` for each roadmap feature, one `/sir:build` each. Phase 0 is a read-only codebase sweep. Each phase gated. Plan-only: never writes code. |
| `do` | execute | do-task | `do <ID…>` (Removed 2026-11-06 by hands-off-prereqs: tasks run one at a time.) — now `do <ID>` or `do next`: refuse if ACs missing/unfalsifiable → survey subagent → one batched list of blocking questions → sync pre-flight → worktree → implement → `checks.*` → `verify` (repair loop ≤ cap) → receipt → mark done. Never commits. Multi-ID: one worktree agent per ID with structured returns. (Removed 2026-11-06 by hands-off-prereqs: tasks run one at a time.) |
| `verify` | verify | ac | Standalone independent AC verification (the shared engine `do` uses). Writes `.acs.json`, flips checkboxes, stamps date from `date +%F`. |
| `review` | review | code-review-team, sec-review-team, spec-review, plan-review | One engine, **profiles**: `code`, `security`, `spec`, `plan`. Pre-run confirmation with roster + cost estimate (`--yes` skips) → deterministic pre-pass → parallel specialists → dedupe by `root_issue` → validators with per-category proof standards (2-of-3 panel for critical/major) → report + ledger for re-review. Review-only: never edits. |
| `fix` | review | sec-review-fixes | Takes validated findings from any `review` run; fix-author agents produce diff + regression test; user approves each (a/e/s/x); applies on a branch; regression test must pass. |
| `ship` | ship | ship-it, ship | Merge worktrees (`--no-ff`, ancestry check), changelog + version audit, move done tasks (rewrite links), branch guard, independent pre-PR re-read, stage by name, **user approves commit message**, push + verify (`ls-remote`), PR via forge with evidence block, final "shipped" predicates. Never force-pushes, never stashes. |
| `retro` | improve | (new; playbook "session review loop") | Mine recent traces/receipts/corrections → classify failure class → propose *one* fix each (test, policy rule, hook, tool/skill description, CLAUDE.md line, lesson) → user approves → apply. Promotes lessons to `.sir/lessons.md`. |

Shared conventions (in `skills/_shared/`, included — not duplicated — per the playbook's "keep in sync" pain):
- **Asking the user:** one question at a time; "use your best judgment" ⇒ state the assumption and continue; blocking questions batched once up front in `do`.
- **AC verification** procedure, `VERIFIER_TOOLS` list, `trivial` predicate, `enumerate:` runner.
- **Exhaustion report** format (what AC demands, attempts, `underspecified`, proposed rewording, `root_cause` enum).
- **Output contracts** for every subagent return.

---

## 6. Agents (`agents/`)

| Agent | Tools (enforced allowlist) | Returns (schema) |
|---|---|---|
| `surveyor` | Read, Grep, Glob, read-only Bash | `{files[], conventions[], overlapping_tasks[]}` |
| `implementer` (Removed 2026-11-06 by hands-off-prereqs: tasks run one at a time.) | full, scoped to worktree | `{id, files_changed[], checks, blocked_reason?}` |
| `ac-verifier` | Read, Grep, Glob, read-only Bash | `{ac_id, verdict PASS\|FAIL\|UNCLEAR, evidence, file, line, confidence}` |
| `ac-refuter` | same as verifier | `{ac_id, refutation CONFIRMED\|REFUTED, evidence, file, line}` |
| `review-specialist` | read-only; one brief per lens loaded from `skills/review/specialists/` | `finding.schema.json` JSONL + `coverage.schema.json` JSONL |
| `review-validator` | read-only | `{finding_id, upheld, proof}` |
| `fix-author` | Read/Grep/Glob + write only under `.sir/runs/fix/` | `{finding_id, diff_path, test_path, commit_msg}` |

"Read-only" is enforced by the agent's `tools:` frontmatter and the policy gate, never by prompt text alone.

---

## 7. Hooks & policy

### 7.1 Hooks (`hooks/hooks.json`)

| Event | Hook | Behavior | Blocking? |
|---|---|---|---|
| `SessionStart` (startup, resume, compact) | `state-spine` | Inject active task, ACs, branch/worktree, policy mode, relevant lessons. Fast (<300ms). | no |
| `PreToolUse` (all) | `policy-gate` | Evaluate merged policy → allow/ask/deny with reason; log decision. Fails **closed** in every mode: a gate error (including `lib/policy` failing to load) denies every tool outside `READ_TOOLS`, and unreadable input (empty, unparseable, no `tool_name`, or a `SIR_HOOK_STDIN_MS` timeout) denies every call. | yes (exit 2 / JSON decision) |
| `PostToolUse` (all, async) | `trace` | Append span to `.sir/runs/traces.jsonl`. | no |
| `PostToolUse` (all, async) | `context-monitor` | Warn at ≤35% / ≤25% remaining (configurable), debounced; advises saving state to task file. Uses the session's own metrics source; no statusline dependency required. | no |
| `PostToolUse` (`Edit\|Write`) | `checks-on-edit` (opt-in) | Run `checks.format`/`checks.lint` on changed file if configured; feed failures back. | no |
| `PreToolUse` (`Agent`) | `agent-start` | Record a `sir:*` agent this session started, with its active task, in `.sir/runs/agents/<session>.jsonl`. | no |
| `Stop` | `done-gate` | If a `do` run is active and ACs are unverified, block stop once with a reminder (cycle guard prevents loops). Not while a `sir:*` agent this session started for the active task has not reached `SubagentStop` (a start older than 30 minutes is ignored). | yes, bounded |
| `SubagentStop` | `return-validator` | Validate subagent return against its schema; reject free text. | yes, bounded |
| `SubagentStop`, `PostToolUseFailure` (`Agent`) | `agent-end` | Record that a `sir:*` agent ended (not when `return-validator` sends it back), or that its launch failed. | no |

Hooks are Node, zero dependencies, `${CLAUDE_PLUGIN_ROOT}`-relative, quote `$CLAUDE_PROJECT_DIR`, exit 2 is the only blocking code, and each has a unit test in `evals/hooks/`.

### 7.2 Permission gate & policy (detail)

**Two layers, as the playbook requires ("neither layer works alone"):**

| Layer | What it is | Who owns it | Strength |
|---|---|---|---|
| A. Claude Code native permissions | `permissions.allow/ask/deny` in `.claude/settings.json` (+ optional OS sandbox) | The user. `init` *proposes* rules as a diff; never writes without approval | Enforced by Claude Code itself; sandbox is the real security boundary |
| B. `sir` policy gate | `PreToolUse` hook reading `policy/default-policy.yaml` merged with `.sir/policy.yaml` | Plugin default + repo override | Classifies, explains, logs; a guardrail, **not** a security boundary (string matching can be evaded via `bash -c`, variables, scripts) |

**Gate invariant: the hook can only tighten.** It returns `deny`, `ask`, or no opinion — it **never returns `allow`**, so it can never auto-approve something Claude Code would otherwise prompt for.

**Evaluation per tool call:**
1. Normalize: for `Bash`, split compound commands on `&&`, `||`, `;`, `|` and evaluate every segment; for `Edit`/`Write`/`Read`, resolve the real path (symlinks, `..`).
2. Classify each segment into a side-effect class (first matching rule wins; most severe segment wins overall).
3. Map class → decision for the current mode.
4. Log `{ts, session, agent_type, tool, input, class, rule, decision, would_decision, mode, policy_version, message}` to `.sir/runs/policy-decisions.jsonl` (secrets redacted, rotated to `.1` above 5 MB). One writer (`hooks/bin/_gate-log.js`) serves the gate and the dispatcher's fail-closed denies, so every record has these fields.
5. Return the decision + a human-readable reason (shown to the model so it can choose a different approach).

**Side-effect classes and default decisions:**

| Class | Examples (default rules) | `enforce` | `warn` |
|---|---|---|---|
| `read` | Read/Grep/Glob inside repo; `git status/log/diff`; `ls`, `cat`; download-only `curl`/`wget` (GET, no body/upload flags) | no opinion | no opinion |
| `local-write` | Edit/Write inside repo or active worktree; `checks.*` commands; `git add/commit` on a non-default branch | no opinion | no opinion |
| `shared-write` | Edit/Write outside repo root; edits to `.claude/settings*.json`, CI workflows (`.github/workflows/**`), lockfile-less dependency installs | **ask** | log only |
| `outward` | `git push` (non-force, non-default branch) **outside `ship`**, `gh pr create/merge`, `gh release`, `npm/pip/cargo publish`, `curl/wget` with a body or upload (`-d`, `-F`, `-T`, `POST`/`PUT`), unknown `mcp__*` write tools | **ask** | log only |
| `destructive` | `rm -rf` outside `.sir/runs/` or worktree temp; `git push --force*`, any push to the default branch, `git reset --hard`, `git clean -f*`, `git branch -D`, `git checkout -- .`/`git restore .`; `terraform/pulumi destroy`, `kubectl delete`, `DROP`/`TRUNCATE` via db CLIs; **commits directly on the default branch** | **deny** | **deny** (always enforced) |
| `protected` | Read, Write, Edit (or Bash `cat`/redirect/copy) of `.env*`, `*.pem`, `*.key`, `id_*`, credential files; writes to `.git/` internals, `.sir/policy.yaml`, `policy/**` | **deny** (reads and writes) | **deny** |
| `unparseable` | `eval`, `bash -c "…"`, `sh -c`, `$(…)`/backticks that hide a command, base64-piped-to-shell | **ask** | log only |

`warn` mode = everything is logged, but only `destructive` and `protected` are acted on. **New repos start in `warn`**; `sir` suggests switching to `enforce` after a clean run with no unexpected `ask`s (the user flips `mode:` in `.sir/policy.yaml`).

**Push during `ship`:** `ship` pre-approves `Bash(git push origin <branch>)` via its `allowed-tools` frontmatter, and its first step writes a session-scoped marker (`.sir/runs/active-skill.json`: `{skill, session_id, branch, expires}`). While a valid marker matches the current session, the gate gives no opinion on a non-force push of that branch, so the push runs without a prompt. Force-push and pushes to the default branch stay `destructive` (deny) even inside `ship`. The marker is advisory (it lives in a writable dir), which is acceptable because the worst case is an un-prompted push of a feature branch; `ship` still asks the user to approve the commit message before pushing.

**Repo overrides (`.sir/policy.yaml`):**
```yaml
mode: enforce
protected_paths:            # repo-specific sharp edges → class: shared-write (ask) or protected (deny)
  - { path: "src/billing/**", class: shared-write }
  - { path: "migrations/**",  class: shared-write }
rules:                      # additional/stricter rules
  - { id: no-docker-push, match: "Bash(docker push*)", class: outward }
allow_loosen: false         # true lets this file downgrade a plugin default; only a human should set it
```
- Overrides may only **tighten** unless `allow_loosen: true`.
- The model can read the policy but cannot write it (it's `protected`), so it can't loosen its own rules mid-session.
- `scripts/gen-docs` renders the merged policy to `docs/policy-reference.md`; CI fails if out of date or if a rule has no test.

**Failure behavior:**
- Malformed `.sir/policy.yaml` → fall back to plugin default, tell the user once per session.
- Gate internal error → fail **closed** in every mode (enforce and warn): if the policy gate throws or `lib/policy` fails to load, every tool outside `READ_TOOLS` is denied, while the core read tools (`Read`, `Grep`, `Glob`, `LS`) still pass so the session can inspect the failure. Unreadable hook input (empty, unparseable, no `tool_name`, or stdin still open after `SIR_HOOK_STDIN_MS`) denies every call. Each deny names `SIR_POLICY=off` and is logged as class `gate-error`.
- Every other hook event fails safe: a failing handler writes to stderr, prints nothing and the rest still run; on a stdin timeout they still get the payload buffered so far.
- Every default rule has an allow/ask/deny unit test in `evals/hooks/policy/`.

**Interaction with native permissions & auto mode:** Claude Code's own `deny` rules and auto-mode hard blocks still apply first; `sir` adds classification, reasons, logging and repo-specific protected paths. `init` proposes a matching native baseline (`deny`: force-push, push to the default branch, `rm -rf /`, `Read`/`Edit` of `.env*` and key files; `ask`: `gh pr merge`, `gh release`) so the hard blocks hold even if the hook is disabled. `git push` is deliberately *not* a native `ask` rule, so `ship` can push without a prompt; outside `ship` the `sir` gate asks.

**Implementation notes (M3, as built):**
- Rules live in `policy/default-policy.yaml`; each names a detector (`lib/policy.js`) and carries `match`/`no_match` examples that run as unit tests. `docs/policy-reference.md` is generated from it and CI fails on drift.
- Branch-aware: a `git checkout`/`switch` earlier in the same command changes the branch later segments are judged on; an unknowable switch (`checkout -`) is treated as the default branch.
- Read-only sir agents (`surveyor`, `ac-verifier`, `ac-refuter`, review specialists/validators) are denied any state-changing action in every mode, using the hook's `agent_type`. They may write scratch output strictly inside the OS temp directory (`os.tmpdir()`, `/tmp`, `/private/tmp`) and nowhere else: not the repository or its worktree, `.sir/` (including `.sir/runs/`) or the home directory; a destructive or protected command stays denied wherever its output goes.
- Outside sir-initialized repos the gate still applies the plugin default (warn: destructive/protected blocked) and writes no state.
- Human kill switch: start Claude Code with `SIR_POLICY=off` (it also turns off the fail-closed denies). `SIR_HOOK_STDIN_MS` (default `3000`) sets how many milliseconds a hook waits for its stdin to close.

---

## 8. Data contracts (`schemas/`)

### 8.1 Task contract (`work/tasks/PFX-NNN.md`)
```markdown
# PFX-NNN — <title>
## Goal            ← what & why (business context)
## Inputs          ← source, links, relevant files
## Constraints     ← scope limits, protected areas, allowed actions
## Plan            ← numbered steps
## Acceptance Criteria
- [ ] <falsifiable statement>
  - enumerate: `<command>`     ← optional, human-authored deterministic gate
## Depends on      ← optional IDs
```
Validated by `schemas/task.schema.json` (frontmatter-free markdown parsed by a small checker). `do` refuses vague ACs ("works well", "is clean").

### 8.2 Finding / 8.3 Coverage
Unified across all review profiles (fixing the playbook's mismatched severity scales and `line_range` types): `id, profile, specialist, source, severity (critical|high|medium|low|info), confidence (certain|likely|possible), root_issue, file, line_range [start,end], evidence (verbatim), fix, hit_count, validator {upheld, proof}`, plus optional `exploit, cwe` for security. Coverage records make "no findings" checkable.

### 8.4 Change receipt (`.sir/runs/receipts/PFX-NNN.json`)
`task_id, context_sources[], policy_version, model_route, tools_used[], checks[{name, command?, result, log, pre_existing?, note?, base?}] (one shape, built by `checks.record` in `lib/checks.js` for both run state and the receipt; receipt log paths are repo-relative), ac_verdicts[], human_corrections, retries, cost {tokens, est_vs_actual}, files_changed[], rollback_point (commit/branch)`.

### 8.5 Trace span
`ts, session, stage, agent, tool, side_effect_class, decision, duration_ms, tokens?`.

---

## 9. Goal tracking — playbook checklist → `sir` mechanism

| # | Playbook question | Answered by |
|---|---|---|
| 1 | Concrete definition of done before starting? | Task contract + `do` refuses unfalsifiable ACs |
| 2 | Retrieve just the relevant knowledge? | Map CLAUDE.md, state spine, lessons keyed by path, on-demand skill files |
| 3 | Each tool's promise & failure signal known? | Tool registry + generated reference + agent return schemas |
| 4 | Could a bug touch what users depend on? | Worktree isolation, protected paths, `outward` = ask |
| 5 | Decisions survive if the conversation vanishes? | `work/` files, receipts, state spine on resume/compact |
| 6 | Proof beyond the model's say-so? | Independent verifier + refuter, `enumerate:` gates, `checks.*` |
| 7 | Irreversible actions wait for a person? | `destructive` deny, `outward` ask, ship approval gates |
| 8 | Hard ceiling on repeats? | Repair cap + exhaustion report; loop-until-dry caps in review |
| 9 | Can an interrupted run resume? | `do` reads task + `.acs.json` + receipt state and resumes from last completed step |
| 10 | Explain six months later why a tool fired? | Policy decision log + traces + receipt |
| 11 | Failure lessons written into a test/policy/tool? | `retro` |
| 12 | A way back if wrong? | `rollback_point` in receipt; never auto-commit; branch-only fixes |
| 13 | Fan-out is an explicit graph? | Documented fan-out/join in `do`/`review`/`verify`; orchestrator-only writes |
| 14 | Retried side effects idempotent? | Idempotent skills (`init` gap-fill, `ship` checks before act, ID locks) |
| 15 | Crash checkpoint to resume from? | Step markers in task run state under `.sir/runs/` |

A `scripts/checklist-audit` eval asserts each row against a fixture repo. **The goal is met when all 15 rows pass in CI.**

---

## 10. Quality & self-verification

- `claude plugin validate` + frontmatter lint + hygiene check (no dangling links, no hardcoded model names, no absolute user paths, no stack literals outside `templates/` detection tables) — run in CI on every PR.
- **Plugin eval suite** (`claude plugin eval`): 20–50 cases to start, each = prompt + 2–4 checks. Covers: `init` on 5+ stacks (Node, Python, Go, Rust, Java, plain Makefile, no-manifest), `task add`, `do` happy path + repair-cap path + UNCLEAR path, `verify` catching a false PASS, policy gate deny/ask, `ship` against a throwaway GitHub repo (or a `gh` stub in CI).
- **Fixture repos** for `review`: seeded-defect repos with expected findings, matched on file + category + line window (not brittle slugs), scored against the *validated* report.
- **Hook unit tests** (stdin JSON → expected stdout/exit code).
- Rule: every bug report or production miss becomes a new eval case before it's fixed.
- **Two runners for the same cases.** `claude plugin eval` (sandboxed; Linux CI) and `scripts/e2e.js` (real headless session in a throwaway repo). The eval sandbox cannot execute git on macOS (the xcrun shim cannot write its cache), so git-dependent cases are validated locally with `e2e.js` and in CI with `plugin eval` on Linux.
- **sir state lives in the main checkout.** Code changes happen in task worktrees; contracts, `work/todo.md` and `.sir/` are written by the CLI in the main checkout and committed by `/sir:ship` on a new branch, so nothing is ever committed to the default branch.

---

## 11. Implementation plan (milestones)

Each milestone ends with a demo on a fixture repo and a user check-in. Each is shippable on its own.

| M | Deliverable | Exit criteria |
|---|---|---|
| **M0 — Skeleton** | `plugin.json`, marketplace, dir layout, `CLAUDE.md`/README for this repo, CI (validate + lint + hook tests), schemas drafted | `claude plugin validate` green on Linux + macOS CI; `--plugin-dir` loads with 0 skills erroring |
| **M1 — State & context (L1)** | `init`, `task`, templates, `.sir/config.yaml` schema, `state-spine` hook, context monitor | `init` correct on 6 stack fixtures; `task add` → valid contract; spine appears after `/compact` |
| **M2 — Execute & verify (L2)** | `do`, `verify`, agents (surveyor/implementer (Removed 2026-11-06 by hands-off-prereqs: tasks run one at a time.)/verifier/refuter), checks wrapper (trim), repair cap, receipts, `Stop` done-gate | Eval: false PASS caught by refuter; cap triggers exhaustion report; interrupted `do` resumes |
| **M3 — Control & trust (L3)** | Policy gate hook, default policy + registry, decision log, generated reference, protected paths, warn→enforce | Eval: force-push denied, push asks, `.env` edit denied, policy self-edit denied; docs regenerate with no diff |
| **M4 — Review engine** | `review` (code, security profiles), unified schemas, pre-pass detection, validators, ledger; `fix` | Fixture scores ≥ playbook baseline; no finding without validator proof; re-review suppresses known findings |
| **M5 — Planning** | `plan feature` / `plan initiative`, `review` spec + plan profiles, tasks.json → todo import | Feature spec → imported tasks all pass task schema; plan review flags a seeded spec/plan contradiction |
| **M6 — Ship & trace** | `ship` (GitHub via `gh`), trace hook, receipts in PR body, cost estimate vs actual | GitHub path passes (`gh` stub + local bare remote in tests/e2e; a live GitHub sandbox run needs the owner's go-ahead since it creates a real repo/PR); shipped predicates verified; traces cover every stage |
| **M7 — Improve & audit** | `retro`, lessons promotion, checklist-audit eval, docs | **All 15 checklist rows pass in CI → goal met**; v1.0.0 |

Order rationale: M1–M2 deliver the core loop (useful alone at L2); M3 makes it safe before review/ship add outward actions; M7 closes the improvement loop.

---

## 12. Decisions taken (defaults — change at review)

1. **Plugin name `sir`**, namespace `/sir:` (matches this repo).
2. **Two roots in user repos:** `.sir/` (config, policy, lessons, gitignored `runs/`) and `work/` (human-readable tasks/specs, path configurable).
3. **Task IDs** `PFX-NNN`, prefix chosen at `init` (default derived from repo name).
4. **Node** for hooks/scripts (ships with Claude Code environments more reliably than Python; zero deps).
5. **Policy starts in `warn` mode** on new repos; destructive and protected actions are blocked even in `warn`.
6. **No commits outside `ship`/`fix`**, never force-push, never stash.

## 13. Review decisions (2026-10-17)

1. Name **`sir`** — confirmed.
2. **Security review is in v1** (`review --profile security`, M4).
3. **GitHub only** for the forge.
4. Permission gate & policy (§7.2): start in **warn**; **block** reads of `.env`/keys; **allow `git push` during `ship`** (feature branches only); **allow download-only `curl`/`wget`**; **block** commits (and pushes) on the default branch.
5. `estimate`, multi-repo `sync`, `playbook-assistant`, `prompt-improver` — **dropped**, confirmed.

## 14. `/sir:build` state and CLI (2026-11-07)

Design: `work/specs/sir-build/spec.md` (issue #18). `/sir:build <brief>` is a thin conductor. It runs plan, do, review, fix and ship in build mode, and reads the next stage from files sir already writes. It has no state machine of its own.

- **Branch model.** `sir build start <slug> --brief <path>` moves the main checkout to `build/<slug>`, cut from its HEAD. Each task gets its own worktree cut from that branch. `sir task commit <ID> --cwd <worktree>` commits the verified task (`<ID>: <title>`, sir state left out) and records `commit` in run state. `sir build integrate <slug> <ID>` then fast-forwards the build branch to that commit (`git merge --ff-only`). Review, `fix --here` and ship run on the build branch, where `ship prepare` finds every task branch already merged. The PR head is `build/<slug>`.
- **State.** `.sir/runs/build/<slug>/state.json` is never committed: `{slug, brief, branch, base, started, integrated[], fixed: {review_run, fixed[], filed[]} | null, shipped: {pr, url} | null, stopped: {reason, stage, at} | null}`. `work/specs/<slug>/assumptions.md` is committed. It holds one `## A-n · <stage>` entry per question the build answered itself, with its question, answer and why, and the PR body lists these under `## Assumptions`.
- **`sir build status <slug>`** is read-only. `next` is the first of these that applies:
  - `stopped`: stopped is set, or the budget is exceeded (the budget case is reported, never written);
  - `plan`: `plan status` is not done;
  - `do`: a task of the feature does not yet have its commit on the build branch. `detail` names the first such task, in dependency order, whose dependencies are integrated;
  - `review`: there is no finished `code` review whose head is reachable from the build branch but not from the default branch;
  - `fix`: `fixed.review_run` is not that run's id;
  - `ship`: shipped is not set;
  - `ready`: the last saved `sir ship ready` exit for the branch is missing or not 0;
  - `done`.
- **Other commands.** `assume`, `mark fixed|shipped`, `stop --reason [--stage]`, `resume`, `budget` (tool calls and per-session token totals in `.sir/runs/traces.jsonl` since `started`; subagent transcripts are not counted) and `integrate`. Exit codes: 0 ok, 1 refused, 2 usage.
- **Config.** `build.version` (`keep` = `--no-bump`), `build.fix_min` (default `medium`), `build.on_pre_existing` (`continue` | `stop`), and `build.budget.max_tool_calls` / `max_tokens` (null = no limit).
- **Skill.** `skills/build/SKILL.md` (`disable-model-invocation: true`) starts or resumes the build, then loops: `sir build status` → the stage's skill, followed with its `## Build mode` section (plan, do, review, fix, ship) → status again, until `done` or `stopped`. Plan's build mode holds the build's one question round; the others never ask. Do commits each task (`sir task commit`, ExitWorktree `keep`, `sir build integrate`), fix runs `--here --min <build.fix_min>` and files the rest as tasks, ship takes no approvals. A stage that hits a stop condition runs `sir build stop`; `/sir:build <slug>` later runs `sir build resume`.
- **Checks.** `test/build.test.js`; the `task commit` cases in `test/task.test.js`; and `test/e2e/build-lifecycle.test.js`, which drives one build through the real CLI and hooks and asserts each `next` in order, plus the assumptions in the PR body. `test/e2e/contracts.test.js` checks that the build skill names every `next` value, that the skills with a build mode are exactly the five it names and make the overrides above, that it lists the stop conditions, and that its `allowed-tools` cover every command its stages run. The live case `evals-live/hands-off-build/` (`npm run e2e:build`, not in `pr-check`) runs a build in auto mode against a local bare origin and a gh stub; `test/live-build-case.test.js` checks its wiring and graders without a session.
