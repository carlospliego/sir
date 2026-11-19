# Spec-driven development frameworks for AI coding agents: spec to completion

Research date: 2026-11-10. Tools covered: Kiro (AWS), GitHub Spec Kit, BMAD Method, Taskmaster AI, OpenSpec, Tessl. Agent OS was not researched; see Gaps. "Vendor" marks claims from a tool's own docs or blog; "independent" marks third-party reviews or experiments. Some sources are 2025, before major 2026 releases, and are marked [2025].

## Per-tool summary (mechanics)

### Kiro (AWS)
- **Spec to tasks:** each spec creates `requirements.md` (or `bugfix.md`), `design.md` and `tasks.md`. Feature specs can run Requirements-First or Design-First. Bugfix specs record current, expected and unchanged behavior. Each document can be reviewed and commented on inline in Markdown Review. — [Kiro docs: Specs](https://kiro.dev/docs/specs/) (vendor)
- **Requirements format:** user stories with acceptance criteria in EARS notation — [Morph guide](https://www.morphllm.com/spec-driven-development) (third-party). In Sept 2025 Böckeler saw GIVEN/WHEN/THEN-style criteria, and tasks traced back to requirement numbers — [Böckeler, martinfowler.com, 2025-10-15](https://martinfowler.com/articles/exploring-gen-ai/sdd-3-tools.html) [2025].
- **Execution:** tasks run in the IDE, CLI or Web, with live in-progress and completed status. You can run one task or **"run all tasks"**. Run-all builds a dependency graph and runs it in waves: "Waves execute sequentially; tasks within a wave execute concurrently." — [Kiro docs: Specs](https://kiro.dev/docs/specs/) (vendor). The docs do not say whether each task gets a fresh context.
- **Autonomy modes:** "Autopilot" is now called **Accept file changes** (renamed in Kiro IDE 1.4.154). In that mode Kiro creates, edits and deletes files without asking, but still asks before running commands unless a permission rule allows them. **Supervised** pauses after each turn that edits files, for per-hunk accept or reject. **Approve for me** applies permission rules first, then lets a model approve the actions it judges safe and ask about the rest. Checkpoints and "Revert All" undo changes. — [Kiro docs: Autopilot, updated 2026-11-10](https://kiro.dev/docs/ide/chat/autopilot/) (vendor)
- **Steering:** a memory bank. By default it holds `product.md`, `structure.md` and `tech.md` — [Böckeler](https://martinfowler.com/articles/exploring-gen-ai/sdd-3-tools.html) [2025].
- **"Done" / correctness:** Kiro can turn requirements into properties and test them with property-based testing (Hypothesis, fast-check). It concedes PBT "can't rule out every bug". — [Kiro docs: correctness](https://kiro.dev/docs/specs/correctness/), [Kiro blog: PBT](https://kiro.dev/blog/property-based-testing/) (vendor). A vendor anecdote describes PBT catching a security bug on the 75th generated input — [Kiro blog](https://kiro.dev/blog/property-based-testing-fixed-security-bug/) (vendor). PBT tests are optional by default — [Kiro docs mirror](https://alpha.us-east-2.kiro.adc.aws.dev/docs/specs/correctness/). The New Stack covered the launch — [TNS](https://thenewstack.io/aws-kiro-brings-automated-reasoning-to-agentic-development/). I found no independent evaluation of PBT.

### GitHub Spec Kit
- **Commands (current docs):** constitution, then specify, clarify, plan, checklist, tasks, analyze, implement and converge. Only specify is strictly required before plan. Clarify, checklist and analyze are optional quality gates. — [Spec Kit docs: Agentic SDD](https://github.github.com/spec-kit/reference/agentic-sdd.html) (vendor). The README shows the minimal flow as `/speckit-constitution`, `/speckit-specify`, `/speckit-plan`, `/speckit-tasks`, `/speckit-implement` and `/speckit-converge`, with "Repeat implement and converge until convergence reports `Converged`". A news item dated 2026-10-16 refers to "Spec Kit 1.0". The repo has about 149k stars. — [github/spec-kit](https://github.com/github/spec-kit)
- **Version history:** a third-party guide says converge arrived in v0.11.2 and that v1.0.6 was tagged on 2026-09-10 — [Augment guide](https://www.augmentcode.com/guides/github-spec-kit-practical-guide-sdd-workflow). This conflicts with the repo's 2026-10-16 "1.0" news item; I did not check it against the releases page.
- **Implement:** reads `tasks.md` and runs phases in dependency order, honoring `[P]` parallel markers. Before starting, it counts unchecked checklist items and **asks before proceeding** if any remain. For large features you can scope a run (for example Setup and Foundational first, then one user story) and validate each stage. — [Agentic SDD](https://github.github.com/spec-kit/reference/agentic-sdd.html). The docs do not say whether implement uses subagents or fresh context. It appears to run inside the one agent chat that invoked the command.
- **Converge (new):** assesses the codebase against spec.md, plan.md and tasks.md. It is **append-only**: it never edits code and only appends gap tasks to `tasks.md` under a Convergence section. It ends in "Converged" (no gaps, tasks.md unchanged) or "Tasks appended", in which case you run implement again: "Each pass finds fewer items; repeat until it reports converged." — [Agentic SDD](https://github.github.com/spec-kit/reference/agentic-sdd.html)
- **Human gates:** checklists belong to the reviewer, and implementation must not silently self-approve them. `[x]` means a reviewer confirmed a requirements-quality item, not that the work is done. Clarify asks up to 5 questions and records the answers in spec.md. Analyze is read-only and suggests fixes for approval. Problems should be fixed at their source step rather than downstream. — [Agentic SDD](https://github.github.com/spec-kit/reference/agentic-sdd.html). Commands run one at a time in the agent's chat, and the docs say to review each result. No autonomous mode is described. — [README](https://github.com/github/spec-kit)
- **Constitution:** immutable principles applied to every change. In Böckeler's test the agent over-applied one article. — [Böckeler](https://martinfowler.com/articles/exploring-gen-ai/sdd-3-tools.html) [2025]

### BMAD Method
- **Classic flow:** for each story, run bmad-create-story, then bmad-dev-story **in a fresh chat**, then bmad-code-review (recommended). Status is tracked in `sprint-status.yaml`. — summarized from the BMAD docs via search, and from [BMAD issue #2376](https://github.com/bmad-code-org/BMAD-METHOD/issues/2376). That issue says the cycle is manual: each step is invoked in its own fresh chat, the fresh-context design is sound, but **the human is the orchestrator**. It proposes a story-cycle skill that dispatches each phase as a subagent.
- **Current docs (2026):** the method is reorganized into "skills". Thinking skills explore, research and record decisions. Building skills (`bmad-build`) write and review code. Work moves through Clarify, Plan, Build and verify, and Learn and adjust. A named persona remains (Sofia, PO, `bmad-agent-po`). — [docs.bmad-method.org](https://docs.bmad-method.org/) (vendor)
- **Unattended worker, `bmad-build-auto`:** handles exactly one "session-sized unit" per run (clarify, plan, implement, review, then write a terminal status). It **never picks its next ticket**; story selection belongs to an orchestrator (`tickets.py next`, with dependency `after` fields). It requires subagents and halts `blocked` without them. It wants a clean git tree, and **commits but does not push**. Plan status runs draft, ready-for-dev, in-progress, in-review, built, done, blocked, dropped. **Build Auto never sets `done`**; only a person or orchestrator does (`tickets.py mark <ref> done`). Blocking conditions include unclear intent, failed plan readiness, failed verification, and **a review repair loop exceeding 5 iterations**. A blocked ticket halts all later dispatches of it. An intent gap found in review saves the attempt as a patch file. Each result records summary, changed files, review findings, verification, residual risk, `baseline_revision` and `followup_review_recommended`. The orchestrator must read status from the artifacts, not from chat. Review defaults to one "quick" lens, and "thorough" is opt-in. — [BMAD docs: Autonomous Development Loops](https://docs.bmad-method.org/build/autonomous-development-loops/) (vendor)
- **Orchestrator status:** "The optional bmad-loop orchestrator does not dispatch from the tree yet." — [same page](https://docs.bmad-method.org/build/autonomous-development-loops/). Community orchestrators fill the gap. The `/bad` coordinator delegates every unit to fresh-context subagents and runs parallel stories in git worktrees, using the dependency graph from sprint-status — [/bad docs](https://ao92265.github.io/claude-code-playbook/docs/bmad/). [auto-bmad](https://github.com/stefanoginella/auto-bmad) and Sprintpilot ([pkgstats](https://www.pkgstats.com/pkg:@ikunin/sprintpilot)) pick the next story from sprint-status.yaml. [bmad-loop on DEV](https://dev.to/terryso/bmad-loop-handing-control-of-the-dev-loop-back-to-deterministic-code-3olp) argues for moving loop control into deterministic code. I did not verify the maturity of any of these.

### Taskmaster AI (claude-task-master)
- **Spec to tasks:** `task-master parse-prd <prd.txt>` generates tasks. A PRD at `.taskmaster/docs/prd.txt` is recommended. `task-master next` shows the next task, `expand_task`/`expand_all` break tasks into subtasks, `analyze_project_complexity` and `complexity_report` score complexity, and `set_task_status` sets status. It runs as an MCP server (`npx -y task-master-ai`) with selectable tool sets: all (36 tools), standard (15), core/lean (7). It needs model-provider API keys. 28.3k stars. — [github.com/eyaltoledano/claude-task-master](https://github.com/eyaltoledano/claude-task-master)
- **Loop:** a repo PRD for `tm loop` describes the "Ralph Wiggum" pattern: iterate a backlog one task at a time, **spawning a fresh Claude Code session each iteration** to avoid context fatigue. It includes an iteration cap, prompt presets (test coverage, linting, duplication, entropy), custom prompt files and an on-complete hook. — [loop-prd.md via Glama](https://glama.ai/mcp/servers/@eyaltoledano/claude-task-master/blob/9072630409ec18e4f87cc9aec64b824f09bb4783/.taskmaster/docs/loop-prd.md) (design doc; I could not load the full text). The README links a "Loop Command" doc, but the docs URL I tried returned 404. The repo also contains `autonomous-tdd-git-workflow.md` (filename only seen).
- **Persistence:** tasks live in the `.taskmaster` directory (tasks.json), with tags and workstreams — [README](https://github.com/eyaltoledano/claude-task-master). See Gaps for the field schema.

### OpenSpec (Fission-AI)
- **Change-centric:** each change folder holds a proposal, **delta specs** (ADDED, MODIFIED, REMOVED requirements) and a task checklist. Newer `/opsx:propose` also generates a design doc. Apply works through the tasks. **Archive merges the deltas into the living `specs/`** and moves the change to `changes/archive/`. — [codemyspec](https://codemyspec.com/blog/openspec-explained), [developertoolkit](https://developertoolkit.ai/en/ecosystem/frameworks/openspec/), [instagit architecture](https://instagit.com/Fission-AI/OpenSpec/what-is-the-architecture-of-openspec.md) (third-party). One guide lists a separate `sync` step (propose, explore, apply, sync, archive), which conflicts with sources that put the merge in archive — [glukhov.org](https://glukhov.org/ai-devtools/openspec/).
- **Versions:** v1.0.0 replaced `/openspec:proposal|apply|archive` with action-based commands — [newreleases v1.0.0](https://newreleases.io/project/github/Fission-AI/OpenSpec/release/v1.0.0). v1.9.0 is the latest release I found — [newreleases v1.9.0](https://newreleases.io/project/github/Fission-AI/OpenSpec/release/v1.9.0). YC W26, 34k+ stars per search snippets ([YC](https://www.ycombinator.com/companies/openspec), [GitHub](https://github.com/Fission-AI/OpenSpec)). Both figures are unverified.

### Tessl
- **Spec-as-source:** private beta when reviewed in Sept 2025. It is a CLI and MCP server, and the only tool in Böckeler's review that explicitly aims at spec-anchored and spec-as-source development. `tessl build` generates code marked "GENERATED FROM SPEC - DO NOT EDIT", with a 1:1 mapping between spec and code file. `tessl document` reverse-engineers specs from existing code. **Regenerating from the same spec gave different code**; more specific specs improved repeatability. — [Böckeler](https://martinfowler.com/articles/exploring-gen-ai/sdd-3-tools.html) [2025]. Tessl now also runs a skills registry that indexes OpenSpec skills — [tessl.io registry](https://tessl.io/registry/skills/github/Fission-AI/OpenSpec/release-openspec).

## Which of these actually loop over tasks autonomously, versus requiring the human to trigger each task?

### Takeaway
Of the core tools, only Kiro ships a first-party "run all tasks" executor over a whole spec, as dependency-ordered parallel waves. Spec Kit's `/implement` works through all of `tasks.md` in one command, but it is human-invoked and the implement/converge cycle is repeated by hand. BMAD ships an unattended *per-ticket* worker but says its own orchestrator doesn't dispatch yet; community orchestrators do. Taskmaster's `tm loop` (fresh Claude Code session per task, Ralph pattern) is documented as a design, but I could not verify what shipped. No tool documents an end-to-end "spec in, merged PR out, done decided mechanically" mode.

### Cited Findings
- Kiro: you can run tasks one at a time or all at once. Run-all builds a dependency graph, and tasks within a wave run concurrently — [Kiro Specs](https://kiro.dev/docs/specs/). Running commands still needs approval unless a permission rule allows them, even in Accept file changes (ex-Autopilot) mode — [Kiro Autopilot](https://kiro.dev/docs/ide/chat/autopilot/).
- In Sept 2025 Kiro's UI ran tasks one by one with per-task review — [Böckeler](https://martinfowler.com/articles/exploring-gen-ai/sdd-3-tools.html) [2025]. So run-all is a later addition or was not used in that test.
- Spec Kit: commands run one at a time in chat, and the docs say to review each result. Implement halts to ask if checklist items are unchecked. "Repeat implement and converge until convergence reports Converged" — [README](https://github.com/github/spec-kit), [Agentic SDD](https://github.github.com/spec-kit/reference/agentic-sdd.html).
- BMAD: in the classic cycle the human runs create-story, dev-story and code-review in separate fresh chats and is "the orchestrator" — [issue #2376](https://github.com/bmad-code-org/BMAD-METHOD/issues/2376). `bmad-build-auto` is unattended for one unit only and never picks its next ticket. "The optional bmad-loop orchestrator does not dispatch from the tree yet" — [BMAD autonomous loops](https://docs.bmad-method.org/build/autonomous-development-loops/). Community `/bad` dispatches fresh-context subagents per story, in parallel worktrees — [/bad](https://ao92265.github.io/claude-code-playbook/docs/bmad/).
- Taskmaster: `next` returns the next task and the human or agent drives it. The `tm loop` PRD runs a fresh Claude Code session per iteration with an iteration cap and an on-complete hook — [README](https://github.com/eyaltoledano/claude-task-master), [loop PRD](https://glama.ai/mcp/servers/@eyaltoledano/claude-task-master/blob/9072630409ec18e4f87cc9aec64b824f09bb4783/.taskmaster/docs/loop-prd.md).
- Practitioners put the Ralph-loop rule as: the loop must be external to Claude, each iteration must be a fresh process, and memory lives in files and git — [understandingdata.com](https://understandingdata.com/posts/ralph-loop/) (independent practitioner).
- Context strategy by tool:
  - Fresh context per unit is explicit in BMAD (fresh chat per dev-story; subagents required for build-auto) and in Taskmaster loop (fresh session per iteration).
  - Kiro and Spec Kit don't document a context strategy per task — [BMAD](https://docs.bmad-method.org/build/autonomous-development-loops/), [Kiro](https://kiro.dev/docs/specs/), [Spec Kit](https://github.github.com/spec-kit/reference/agentic-sdd.html).

### Inferences
- The field has converged on one pattern: a deterministic orchestrator reads a status file, dispatches one fresh-context worker per task, and the worker writes a terminal status to an artifact rather than chat. BMAD's build-auto contract is the most explicit published version. It matches sir's design: one task per worker, status read from artifacts, a repair cap (BMAD uses 5), and only a person or orchestrator marks done.
- "Done" is decided by the human or orchestrator in BMAD. In Spec Kit it is decided by the agent's own converge audit, which is LLM judgment, not a test gate. Kiro offers optional PBT. None of them documents a mandatory independent verifier or refuter.

### Gaps
- Whether Spec Kit `/implement` uses subagents or fresh context per task, and whether it ticks `tasks.md` checkboxes, is undocumented on the pages I read.
- Whether `tm loop` shipped, its flags, and its completion signal: the docs page returned 404 and the PRD text would not load.
- Whether Kiro "run all tasks" uses a fresh context per task, and how it decides a task is complete.
- Agent OS (Builder Methods) was not researched within the call budget.

## How do they keep the spec and the code in sync as work proceeds (spec drift)?

### Takeaway
Most tools are "spec-first": the spec drives one change and then decays. Mechanisms that fight drift are:
- Spec Kit's append-only `/converge` audit (code checked against spec, gap tasks appended).
- OpenSpec's delta specs merged into living specs at archive.
- Kiro's manual Refine/Sync and optional property-based tests.
- Tessl's spec-as-source regeneration, which brings non-determinism.

None of them reconciles automatically in both directions during execution.

### Cited Findings
- Böckeler classifies Kiro and Spec Kit as spec-first, not spec-anchored. Spec Kit creates a branch per spec, which suggests specs live for one change request, not for a feature's lifetime. Only Tessl aims at spec-anchored and spec-as-source — [Böckeler](https://martinfowler.com/articles/exploring-gen-ai/sdd-3-tools.html) [2025].
- Spec Kit converge checks code against spec, plan and tasks and only appends tasks. When analyze finds issues, fix them at the source step — [Agentic SDD](https://github.github.com/spec-kit/reference/agentic-sdd.html).
- Kiro sync: edit requirements, Refine design.md (which updates tasks), then Sync Files on tasks.md — [Verdent guide](https://www.verdent.ai/guides/agents/kiro-spec-driven-development). Kiro "allows developers to manually request spec updates after code changes" but does not reconcile automatically — [Augment](https://www.augmentcode.com/guides/living-specs-vs-static-specs). This is contradicted by Morph's claim that hooks can update specs automatically on file events — [Morph](https://www.morphllm.com/spec-driven-development).
- Typical drift failure: someone edits tasks.md directly to unblock themselves, nobody re-syncs, and the spec ends up describing a design the code no longer follows — [Verdent](https://www.verdent.ai/guides/agents/kiro-spec-driven-development).
- Community drift checkers (kspec, the kiro-sync skill) propose failing CI on untested or orphaned requirement IDs — [kspec README](https://cdn.jsdelivr.net/npm/kspec@2.3.2/README.md), [kiro-sync](https://agent-skills.md/skills/melodic-software/claude-code-plugins/kiro-sync) (unofficial, unverified).
- OpenSpec merges deltas into `specs/` at archive — [instagit](https://instagit.com/Fission-AI/OpenSpec/what-is-the-architecture-of-openspec.md), [codemyspec](https://codemyspec.com/blog/openspec-explained).
- BMAD build-auto defers out-of-scope review findings to a `deferred` frontmatter list for the orchestrator. An orchestrator session that revises later tickets "stays responsible for keeping those revisions consistent with the larger intent" — [BMAD](https://docs.bmad-method.org/build/autonomous-development-loops/).
- Agents ignore spec context: in Böckeler's test, Spec Kit's agent ignored research notes describing existing classes and generated duplicates — [Böckeler](https://martinfowler.com/articles/exploring-gen-ai/sdd-3-tools.html) [2025].

### Inferences
- A code-to-spec gap audit after implementation (Spec Kit converge) is the closest thing to a mechanical completion check in these tools. It is still LLM judgment by the same kind of agent, with no independent refuter.
- Requirement IDs traced to tests (Kiro's numbered requirements, kspec's orphan-ID CI) are the most mechanizable drift guard.

### Gaps
- No independent measurement of spec drift rates for any tool.
- Whether Kiro hooks are actually used for automatic spec sync in practice is unverified.

## What evidence exists on quality/cost outcomes?

### Takeaway
Independent evidence is thin, anecdotal and mostly negative on cost. The one quantified practitioner experiment (Scott Logic, Spec Kit) found about 10x slower delivery, about 4.8k lines of markdown for about 1k lines of code, and no quality gain. Böckeler found over-documentation and agents ignoring instructions. Positive quality claims come from vendors (Kiro PBT anecdotes) or from a technical report citing unexplained figures.

### Cited Findings
- **Scott Logic (independent, 2025-11-26) [2025]:** Spec Kit on two features of a hobby app.
  - Agent time was about 57 min (33m30 and 23m30), against 8 min with plain prompting.
  - Spec Kit produced about 4,840 lines of markdown and about 990 lines of code. Plain prompting produced about 1,000 lines of code.
  - Review took about 5.5 h, against 15 min of review plus 9 min of testing.
  - Spec Kit's run had one obvious bug; plain prompting had "without any bugs".
  - Plan and tasks each took about 2 h to review. A 285-line plan mostly restated the tech stack.
  - The author's verdicts: "around ten times faster" without SDD, and "I didn't see any qualitative benefit to justify the overhead." He admits n=1 and that he may not be the target user.
  - — [Scott Logic](https://blog.scottlogic.com/2025/11/26/putting-spec-kit-through-its-paces-radical-idea-or-reinvented-waterfall.html)
- **Böckeler (independent, 2025-10-15) [2025]:**
  - Kiro turned a small bug into 4 user stories and 16 acceptance criteria ("a sledgehammer to crack a nut").
  - Spec Kit produced repetitive, verbose markdown that was tedious to review ("I'd rather review code"); for a 3–5 point feature it was overkill.
  - "False sense of control": agents didn't follow all instructions even with large context windows.
  - One workflow doesn't fit every problem size, and heavy upfront specs conflict with small iterative steps.
  - Spec-as-source echoes model-driven development, with added non-determinism.
  - — [Böckeler](https://martinfowler.com/articles/exploring-gen-ai/sdd-3-tools.html)
- Scott Logic follow-up on SDD skills and mindset (2025-12-15) — [Scott Logic](https://blog.scottlogic.com/2025/12/15/the-specification-renaissance-skills-and-mindset-for-spec-driven-development.html) (not read in full).
- A specification workflow "cannot compensate for slow review, missing tests or unclear ownership"; it makes them more visible — [wavect](https://wavect.io/blog/github-spec-kit-production-guide/) (practitioner).
- **arXiv technical report (Piskala, 2026-01-30):**
  - Cites "error reductions of up to 50%" from human-refined specs, with no stated method and studies it calls "nascent".
  - Reports a 75% cut in integration cycle time in an unnamed financial-services case study (team-reported).
  - Gives no cost data.
  - — [arXiv 2602.00180](https://arxiv.org/html/2602.00180v1). This is weak evidence.
- **Kiro PBT (vendor):** PBT caught a round-trip security bug on the 75th generated input — [Kiro blog](https://kiro.dev/blog/property-based-testing-fixed-security-bug/). No independent evaluation was found.
- **GitHub's framing (vendor):** "your role isn't just to steer. It's to verify. At each phase, you reflect and refine." — quoted in [Böckeler](https://martinfowler.com/articles/exploring-gen-ai/sdd-3-tools.html).

### Inferences
- The measured cost lies mostly in human review of generated documents (hours), not in tokens. A harness that cuts document volume and moves verification to mechanical checks (tests, verifier agents) goes after the expensive part.
- No study compares SDD tools against each other or against plain agents on a benchmark with defect rates. The evidence base is n=1 anecdotes from 2025, before Spec Kit's converge, Kiro's run-all and BMAD's build-auto existed.

### Gaps
- No token or dollar cost figures for any tool's full spec run.
- No independent 2026 re-evaluation of Spec Kit 1.0, Kiro run-all, or BMAD build-auto.
- Taskmaster's tasks.json field schema (status values, `testStrategy`, dependencies) and how it decides done were not confirmed from docs this session. The README does not show the schema.
- Agent OS and Tessl's 2026 state were not researched.
