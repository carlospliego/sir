# sir

**A stack-agnostic software-development harness for Claude Code**, built from the [FSAD playbook](https://github.com/tbeack/fsad_playbook): plan with falsifiable acceptance criteria, execute in isolated worktrees, have *independent* agents verify every criterion, review with validated findings, and ship to GitHub behind an enforced permission gate.

> Agent = Model + Harness. The model decides; the harness executes, checks, and remembers.

- **Works with any stack.** Test/lint/typecheck/build/format commands are *detected* at `/sir:init` (Node, Python, Rust, Go, JVM, Ruby, .NET, Elixir, PHP, Makefile/justfile) and saved per repo. Skills only ever call `checks.*`.
- **Stack packs** add stack-specific review lenses, check hints, policy rules and lessons without touching the core (`sir pack add python`, `node-typescript`; write your own `pack.yaml`).
- **Zero dependencies.** Node ≥18 and git. `gh` for shipping.
- **Meets the playbook's 15-question harness checklist** — each question is an executable check ([docs/checklist.md](docs/checklist.md)).

## Install

```
/plugin marketplace add carlospliego/sir
/plugin install sir@sir
```
Or for one session from a checkout: `claude --plugin-dir /path/to/sir`. Then, in your repo: `/sir:init`.

## The loop

| Step | Skill | What it does |
|---|---|---|
| Set up | `/sir:init` | Detect the stack, confirm checks, scaffold `.sir/` (config, policy, lessons) and `work/` (todo index, task contracts). Idempotent. |
| Plan | `/sir:plan feature <slug>` | Context sweep → discovery → `spec.md` → `plan.md` → `tasks.json`, each gated; traceability check; imports tasks as contracts. `initiative <slug>` for bigger efforts. |
| Capture | `/sir:task add` | One-question-at-a-time interview → a task contract with falsifiable ACs. `task next` ranks what is ready. |
| Execute | `/sir:do <ID>` | Survey → one round of blocking questions → worktree → implement → checks → **independent verification** → bounded repair → receipt. Resumable. Never commits. |
| Verify | `/sir:verify <ID>` | Human-authored `enumerate:` gates, one read-only verifier per AC, an adversarial refuter per PASS, recorded evidence. |
| Review | `/sir:review [code\|security\|spec\|plan]` | Pre-pass linters/scanners → parallel read-only specialists → validators uphold or reject every finding against a proof standard → validated report + re-review ledger. |
| Fix | `/sir:fix` | Validated findings → fix-author proposal → regression test proven red→green → commit on a fix branch → PR on approval. |
| Ship | `/sir:ship` | Ship branch (never the default), merge task worktrees, archive tasks, changelog + version, approved commit, from-disk verify, push, PR with evidence, shipped predicates. |
| Measure | `/sir:metrics` | Paired speed/quality KPIs (first-pass verification, repairs, cycle time, cost per accepted change, review precision, repeat incidents, policy friction) computed from sir's own records. |
| Improve | `/sir:retro` | Mine policy decisions, traces, verification history and reviews → one approved fix per recurring failure (test, rule, lesson, description). |

## Safety: the permission gate

A `PreToolUse` hook classifies every tool call (each shell segment, including `$(…)`, heredocs and `bash -c`; every path read or written) and can only **tighten** Claude Code's own permissions — it never returns "allow".

| Class | enforce | warn (default for new repos) |
|---|---|---|
| read, local-write | — | — |
| shared-write, outward, unparseable | ask | logged |
| protected (secrets, the policy file, `.git/`) | **deny** | **deny** |
| destructive (force-push, push/commit on default branch, `reset --hard`, `rm -rf`, `terraform destroy`, …) | **deny** | **deny** |

`git push` is allowed without a prompt only for the branch `/sir:ship` is shipping, in that session. Read-only agents (verifiers, reviewers, surveyor) cannot change state at all. Full rule list: [docs/policy-reference.md](docs/policy-reference.md). Explain any call: `node <plugin>/bin/sir.js policy explain "<command>"`. Kill switch (humans): start Claude Code with `SIR_POLICY=off`.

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
npm run check        # self-lint + policy/checklist doc drift + unit tests (zero deps)
npm run validate     # claude plugin validate --strict
npm run inventory    # component inventory + token cost
npm run e2e -- <case> [<case>...] [--runs N --json out.json]   # real headless sessions against evals/<case> (costs tokens)
node scripts/eval-report.js --from-e2e out.json   # pass rate / mean score vs evals/baseline.json; exit 1 on regression
node scripts/e2e.js ship-github-live              # LIVE: real push + PR to your private sandbox repo (evals-live/)
npm run bench        # hook latency budgets (gate p95 ≤ 60 ms, post-tool p95 ≤ 50 ms)
npm run eval         # claude plugin eval (sandboxed; git-dependent cases need Linux)
node scripts/checklist-audit.js     # the 15-question audit → docs/checklist.md
```
See [SPEC.md](https://github.com/carlospliego/sir/blob/main/SPEC.md) for the design, [.claude/CLAUDE.md](https://github.com/carlospliego/sir/blob/main/.claude/CLAUDE.md) for contributor rules, and [CHANGELOG.md](CHANGELOG.md).

## License

MIT
