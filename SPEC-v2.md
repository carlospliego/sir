# SPEC v2 — `sir`: faster, safer, measurable, extensible

| Field | Value |
|---|---|
| Status | **Implemented — v2.0.0 (V1–V7 complete; sweep 36/36; live GitHub ship verified)** |
| Date | 2026-10-17 |
| Builds on | [SPEC.md](SPEC.md) (v1.0.0, M0–M7 complete, 15/15 checklist) |
| Deferred | Cost budgets that stop work → [IDEAS.md](IDEAS.md) |

## 1. Goal

Take sir from "meets the playbook checklist" to "cheap to run, hard to bypass, provably improving":

1. **Fast:** the harness adds less overhead than the work it guards (hook latency targets in V1).
2. **Independent judging by construction:** the model that checks is routed separately from the one that builds.
3. **Safer by default:** OS sandbox proposed at init, data-driven readiness to move warn → enforce, an explicit MCP tool registry.
4. **Durable:** side effects are idempotent and work can be claimed safely across sessions.
5. **Measurable:** the playbook's paired speed/quality KPIs computed from sir's own records.
6. **Extensible:** stack packs add stack-specific knowledge without putting stack literals in the core.
7. **Continuously evaluated:** repeated eval runs against a committed baseline, on a schedule, plus one live GitHub ship.

Every phase is validated (unit tests + `plugin validate --strict` + self-lint + a phase-specific live check) and committed before the next starts. v1 behavior must not regress: the full v1 e2e sweep is re-run in V7.

## 2. Phases

| Phase | Deliverable | Exit criteria |
|---|---|---|
| **V1 — Hook performance** ✅ | One dispatcher process per hook event (`hooks/bin/sir-hook.js`), git-free repo discovery on the hot path, compiled-policy cache keyed by file mtimes, lazy module loading, `scripts/bench-hooks.js` | PreToolUse gate p95 ≤ 60 ms and PostToolUse (monitor + trace) p95 ≤ 50 ms on the dev machine (v1: ~170 ms / ~40 ms + a second process); processes per tool call 3 → 2; all v1 policy tests unchanged and green |
| **V2 — Model routing per role** ✅ | `models` config wired end to end: `sir models route` resolves orchestrate/implement/check per agent; skills pass `model` on every Agent call; init proposes a checker tier different from the implementer; receipts record the route actually used (from traces) | Unit tests for resolution + receipt route; live `/sir:verify` run whose trace shows verifier/refuter Agent calls carrying the configured check model |
| **V3 — Stronger safety** ✅ | `suggest-settings` proposes the Claude Code OS sandbox (network allow list for git host + package registries); `sir policy readiness` (warn → enforce recommendation from the decision log, surfaced in the state spine); explicit MCP tool registry in the policy (known servers' read vs write tools) with heuristic fallback; `sir policy mcp-audit` | Unit tests; registry examples executed as tests; policy docs regenerated; readiness recommendation appears in the spine on a fixture log |
| **V4 — Durability** ✅ | Idempotency journal (`.sir/runs/journal.jsonl`, claim-before-execute) for side-effecting CLI ops; `sir ship pr` (idempotent PR create: reuses an existing PR); task leases (`sir task claim/release`, TTL, session-scoped) used by `/sir:do` and multi-task mode | Concurrency test: N parallel claims → exactly one winner; repeated `ship pr` → one PR; expired lease reclaimable; checklist Q14 strengthened to use the journal |
| **V5 — Impact metrics** ✅ | `sir metrics` + `/sir:metrics`: first-pass verification rate, repair attempts per task, cost per accepted change (tool calls/tokens), spec→plan and task→ship cycle times, review validation precision, repeat-incident rate (same category ≤ 90 days), policy friction (asks/denies per session) — each speed metric paired with a quality metric | Unit tests on a synthetic history with known answers; live `/sir:metrics` report shows every pair |
| **V6 — Stack packs** ✅ | Pack format (`pack.yaml`: applies-when globs, review specialists per profile, check-detection hints, tighten-only policy rules, seed lessons); `sir pack add/list/remove` vendors packs into `.sir/packs/` (committed, shared); review roster + detection + policy load active packs; two reference packs (`packs/python`, `packs/node-typescript`) | Unit tests (load, merge, tighten-only); live code review with the python pack: pack specialist joins the roster and finds a seeded bare `except:` |
| **V7 — Continuous evaluation** ✅ | `scripts/eval-report.js` (N runs per case, pass rate + mean score, comparison with committed `evals/baseline.json`, regression flag, history), scheduled Linux CI eval workflow using the same comparison, live GitHub ship case against a private sandbox repo, full v1+v2 e2e sweep | Baseline committed from ≥2 runs per case; report flags a synthetic regression; live GitHub ship: real push + PR + all shipped predicates ✓; full sweep green |

## 3. Design notes

**V1.** Every hook currently spawns its own Node process (PostToolUse runs two). The dispatcher takes the event name as an argument and runs the matching handlers in one process. On the hot path no git subprocess is spawned: `.git` discovery, HEAD/branch reads and default-branch detection read files (the v1 fallbacks become the primary path; git is used only when packed refs or worktree metadata need it). The merged policy and the parsed config are cached as JSON in `$TMPDIR/sir-cache-<hash(root)>.json`, invalidated by the mtimes of `default-policy.yaml`, `.sir/policy.yaml` and `.sir/config.yaml`.

**V2.** Agent frontmatter keeps `model: inherit` (so plugin users are never pinned to a model); the orchestrating skill passes `model` explicitly from `sir models route`. `check` defaults to a different alias than `implement` whenever both are set; `inherit` means "no override". Receipts read the actual model from traced Agent calls.

**V3.** The sandbox is Claude Code's own OS-level Bash sandbox, proposed as a settings diff (never written without approval). Readiness: recommend `enforce` once the log covers ≥ 3 sessions and ≥ 25 classified calls, and every would-ask rule is in the expected set (`git-push`, `forge-write`, `publish`, `network-upload`) — anything else (e.g. `unparseable`, `write-outside-repo`) means the repo is not ready and is listed.

**V4.** Journal entries: `{key, op, status: claimed|done|failed, at, result}`. An op with a `done` key returns the stored result; a `claimed` key younger than its TTL means "in progress elsewhere". Leases live in `.sir/runs/leases/<ID>.json` and are acquired with an atomic exclusive create.

**V5.** Metrics are computed, never estimated by the model. Rule from the playbook: never report a speed metric without its paired quality metric.

**V6.** Packs never add stack literals to core skills; they plug into the data the core already reads (profiles, detection, policy, lessons). Pack policy rules merge with repo-override semantics (tighten-only).

**V7.** The live GitHub run uses a private repo `<owner>/sir-sandbox` created for this purpose; it is left in place for future runs (deleting a repo is destructive and is the owner's call).
