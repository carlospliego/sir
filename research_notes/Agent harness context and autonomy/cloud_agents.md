# Hosted / cloud autonomous coding agents: context management and taking a spec to done

Research date: 2026-11-10. Scope: OpenAI Codex (cloud, `codex exec`, CLI, AGENTS.md, compaction), Cursor cloud (formerly background) agents and Cursor's long-running planner/worker experiments, Devin (Cognition), GitHub Copilot coding agent, Google Jules, Factory droids. Vendor docs are marked [vendor]; third-party write-ups are marked [independent]. Several vendor doc pages carry no date, and those are marked "undated".

## Q1. Fresh context per task vs compaction vs persistent session; tasks that exceed one context window

### Takeaway
Every hosted agent runs **one task in its own isolated sandbox (VM, container or Actions runner)**. Codex, Cognition and Factory then deal with long tasks by **compressing the context inside that session**: model-native compaction at Codex, a fine-tuned compression model at Cognition, anchored rolling summaries at Factory. For the very largest work, Cursor and (since March 2026) Devin **split the work across many fresh-context sessions** under a coordinator. Cursor says plainly that periodic fresh starts are still needed to fight drift.

### Cited Findings
**OpenAI Codex**
- Codex cloud: "Each task has its own workspace," which keeps running while your computer sleeps. Environments (repo, install script, secrets, env vars, network allowlist) are published and reused across tasks [vendor, undated] — [Codex cloud docs](https://learn.chatgpt.com/docs/cloud) (redirected from developers.openai.com/codex/cloud)
- OpenAI describes GPT-5.1-Codex-Max (Nov 2025) as "the first model natively trained to operate across multiple context windows through a process called compaction, coherently working over millions of tokens in a single task." In Codex the session auto-compacts as it nears the window limit, which gives it a fresh window, and this repeats until the task is done, "for hours at a time" [vendor; openai.com returned 403 to my fetch, so the quotes come via search snippets] — [OpenAI: GPT-5.1-Codex-Max](https://openai.com/index/gpt-5-1-codex-max/); [Neowin](https://www.neowin.net/news/openai-announces-gpt51-codex-max-a-new-coding-model-built-for-long-running-tasks/)
- The ">24 hours" internal-run figure is attributed to OpenAI by secondary outlets. I could not confirm it on the official page — [eesel.ai](https://www.eesel.ai/blog/gpt-51-codex-max); [gend.co](https://www.gend.co/blog/gpt-5-1-codex-max-compaction)
- Criticism: OpenAI does not state Max's native window, and it is opaque what compaction keeps [independent] — [Implicator](https://www.implicator.ai/openais-codex-max-solves-the-wrong-problem-better/)
- Codex CLI: `model_auto_compact_token_limit` sets the auto-compaction trigger. Third-party sources disagree on the default (~95%, ~80% or ~200K tokens) and report a clamp at 90%. A common recommendation is about 60% of the effective window, e.g. 150000 on a 258400 window. One source reports that profile-scoped values are ignored [independent, 2026] — [Daniel Vaughan: compaction tuning](https://codex.danielvaughan.com/2026/04/16/codex-cli-context-compaction-tuning-long-sessions/); [compaction architecture](https://codex.danielvaughan.com/2026/03/31/codex-cli-context-compaction-architecture/)
- The same independent blog says the Codex CLI caps GPT-5.6's advertised 1M window at 272K effective, and that crossing the 272K price threshold "silently doubles" the bill [independent, July 2026] — [272K tripwire](https://codex.danielvaughan.com/2026/07/25/codex-cli-gpt-5-6-272k-context-window-pricing-threshold-auto-compaction-cost-defence/); [context window gap](https://codex.danielvaughan.com/2026/07/20/context-window-gap-codex-cli-gpt56-advertised-vs-effective-budget-compaction-strategy/)
- Persistence across sessions: `codex exec resume --last "<prompt>"` or a session ID resumes a headless run, and a resume inherits the original sandbox settings. AGENTS.md is read at session start and merged top-down (~/.codex/AGENTS.md, then repo root, then cwd). AGENTS.override.md takes precedence within a directory. The split: "Session history is for 'continue what I was doing.' Project notes are for 'understand this project.'" [independent] — [verdent.ai guide](https://www.verdent.ai/ja/guides/codex-cli-resume-continue-save-chat); [shipyard cheat sheet](https://shipyard.build/blog/codex-cli-cheat-sheet/)

**Cursor**
- Cloud Agents were "formerly called Background Agents." They push changes to a branch for you to review and merge [independent notes] — [dsebastien notes](https://notes.dsebastien.net/30+Areas/33+Permanent+notes/33.02+Content/Cursor+Cloud+Agents); [Cursor pricing doc](https://cursor.com/docs/account/pricing.md)
- "Scaling long-running autonomous coding" (Wilson Lin, Jan 14 2026): workers take a task and finish it without tracking the overall goal. At the end of each cycle a judge decides whether to continue, and "the next iteration then starts fresh." Periodic fresh starts are still needed against "drift and tunnel vision." The post does not describe how context is summarized or carried forward [vendor] — [Cursor blog](https://cursor.com/blog/scaling-agents)

**Devin (Cognition)**
- "Don't Build Multi-Agents" (Walden Yan, June 12 2025): the recommended design is a single-threaded linear agent. For tasks that overflow the window, "a separate model condenses the history of actions and conversation into key details, events, and decisions." Cognition fine-tuned smaller models for this compression and calls it hard to get right [vendor] — [Cognition blog](https://cognition.com/blog/dont-build-multi-agents)
- Managed Devins (Mar 19 2026): each child runs "in its own isolated virtual machine" with a terminal, browser and dev environment. The feature is pitched explicitly as a fix for "context buildup and degraded focus in a single long session" [vendor] — [Cognition: Devin can now manage Devins](https://cognition.com/blog/devin-can-now-manage-devins); [Devin advanced capabilities docs](https://docs.devin.ai/work-with-devin/advanced-capabilities)

**GitHub Copilot coding agent (now "Copilot in the cloud" / "Copilot cloud agent")**
- Two environments. The GitHub Actions one is single-repo, keeps data 28 days, allows self-hosted runners, and has a **59-minute maximum runtime that cannot be extended**. The cloud sandbox can span repos in one org and keeps data for the life of the account. Each task works on one branch and opens one PR [vendor, current docs] — [GitHub docs: about coding agent](https://docs.github.com/en/copilot/concepts/agents/coding-agent/about-coding-agent)

**Google Jules**
- "Each task runs in a virtual machine where Jules clones the repo, installs dependencies, and modifies files." It reads AGENTS.md from the repo root automatically [vendor, undated] — [Jules docs](https://jules.google/docs/)
- Concurrency caps: 3 concurrent tasks (free), 15 (Pro), 60 (Ultra) [vendor, undated] — [Jules usage limits](https://jules.google/docs/usage-limits/)

**Factory**
- "Compressing Context" (Theo Luan, July 21 2025) describes **anchored rolling summaries**. Each summary is tied to an anchor message, and when old messages are truncated only the newly dropped span is summarized and merged in. The summary keeps session intent and requirements, a play-by-play, an **artifact trail** (files created, changed or deleted, plus test results) and **breadcrumbs** (paths, function names) for re-fetching. Three thresholds: T_max (fill line), T_retained (drain line) and T_summary (summary cap). A narrow gap means frequent compression and cache invalidation; a wide gap risks losing context. The post names a future direction: self-directed compression, structured working memory (task lists, decision logs), and sub-agents that return only final results [vendor] — [Factory: compressing context](https://factory.com/news/compressing-context)

### Inferences
- Two distinct strategies have emerged: (a) **stretch one session** (compaction or summarization: Codex, Factory, single-session Devin) and (b) **reset context by splitting work across sessions** (Cursor planner/worker, managed Devins, Factory Missions workers). Vendors pursuing (b) still say fresh context beats summarized context against drift.
- Copilot's 59-minute hard cap on Actions sessions makes it a "one bounded task per issue" tool. It is the only vendor here with a published hard wall-clock limit.
- The artifact trail and breadcrumbs in Factory's summary are a durable progress record, close to a file-based progress log, and the useful idea to borrow for any harness that compacts.

### Gaps
- Official OpenAI text for the ">24 hours" claim and Codex's native window size (openai.com returned 403).
- How Codex cloud handles a follow-up turn in an existing task (same container, or re-hydrated?). The docs say only that you "request changes in the same chat."
- Whether Cursor cloud agents compact or summarize inside a single run. Found no doc.
- Jules's behavior when a task overflows context. Found nothing.

## Q2. Decomposing a large spec into tasks: who orchestrates (human queue vs planner agent)?

### Takeaway
Copilot, Jules and Codex cloud are **human-queued**: one issue or prompt per task. The human does the decomposition, though Codex cloud also launches parallel tasks (see Gaps). Cursor's research harness, managed Devins and Factory Missions use **agent orchestrators**: recursive planners at Cursor, a coordinator Devin, and Factory's Mission Control running an approved milestone plan. Plans are human-approved up front at Jules, Factory and Missions.

### Cited Findings
- Cursor hierarchy: **planners** explore the code and create tasks, and can spawn **sub-planners** recursively. **Workers** finish tasks in isolation and push. A **judge** decides whether to continue each cycle. Things that failed, in order: (1) flat peers coordinating via a shared file with locks. Locks were held too long or never released, and "twenty agents ran at the effective throughput of two or three." (2) Optimistic concurrency was more robust, but without hierarchy agents became "risk-averse," made small safe changes and churned. (3) An "integrator" QA/merge role was removed because it was a bottleneck, and workers resolve conflicts themselves. Hundreds of workers push to the same branch "with minimal conflicts" [vendor, Jan 2026] — [Cursor blog](https://cursor.com/blog/scaling-agents)
- Cursor model-per-role: GPT-5.2 was better at extended autonomous work and a better planner than GPT-5.1-Codex. Opus 4.5 "tended to stop earlier and take shortcuts" [vendor] — [Cursor blog](https://cursor.com/blog/scaling-agents)
- Managed Devins: the coordinator "scopes the work, monitors progress, resolves conflicts, and compiles results." It launches children with their own prompt, playbook, tags and **ACU limit**, can message, pause or stop them, and schedules check-ins on itself. Example splits are by page, by package ("10 at a time"), by batch, or by migration step. The coordinator reads children's full trajectories to improve later breakdowns, a claim offered without evidence [vendor, Mar 2026] — [Cognition](https://cognition.com/blog/devin-can-now-manage-devins); [Devin docs](https://docs.devin.ai/work-with-devin/advanced-capabilities)
- Devin playbooks and knowledge: Devin can build playbooks from several successful sessions and improve them by comparing successes with failures. It proposes knowledge entries from sessions for a human to review or dismiss [vendor] — [Devin advanced capabilities](https://docs.devin.ai/work-with-devin/advanced-capabilities)
- Cognition's 2025 position: parallel subagents without shared full context produce conflicting implicit decisions (the "Flappy Bird" example). Multi-agent systems were "fragile in 2025," though the post is optimistic long-term [vendor, June 2025] — [Cognition](https://cognition.com/blog/dont-build-multi-agents). Note: Cognition's own March 2026 managed-Devins launch partly reverses this stance in practice. The launch post does not mention the earlier one — [Cognition](https://cognition.com/blog/devin-can-now-manage-devins)
- Factory Missions (`/missions`): Droid asks clarifying questions, then builds a plan of **features grouped into milestones**, pulling in or creating skills per part. The plan is approved before execution. "Mission Control" orchestrates workers. Parallel vs sequential workers is "still being tested." The guide is roughly 1 to 500 features per Mission (split larger), on repos at "Agent Readiness Level 4" or above [vendor, undated] — [Factory Missions docs](https://docs.factory.com/features/missions/overview.md)
- Factory Specification Mode: entered manually (Shift+Tab, or `--use-spec` per one third-party report). It produces a spec that you approve (then normal execution) or reject (refine). It can save approved specs as Markdown to `.factory/docs` (falling back to `~/.factory/docs`), and the planning model can differ from the default model [vendor docs via search; one blog claims `~/.factory/specs`, unverified] — [Factory spec mode docs](https://docs.factory.ai/cli/user-guides/specification-mode); [memorylake (conflicting)](https://www.memorylake.ai/en/blogs/factory-spec-plans-out-of-home-directory)
- Jules: after a task is submitted it generates a plan, which you review and approve before code changes ("Give me a plan") [vendor] — [Jules docs](https://jules.google/docs/)
- Copilot: a task is assigned against a repo and branch. You can refine before a PR is created, and security-campaign alerts can be assigned to Copilot [vendor] — [GitHub docs](https://docs.github.com/en/copilot/concepts/agents/coding-agent/about-coding-agent)

### Inferences
- The convergent design for spec-to-done is **plan, then human approval, then a planner/coordinator dispatching isolated workers with per-worker budgets**: Missions, managed Devins and Cursor's harness. The human-queue products (Copilot, Jules, Codex cloud) leave decomposition to the issue tracker.
- Cursor's lesson that structure beats peer coordination (planner hierarchy beat locks and optimistic concurrency) and its lesson that removing roles helped (no integrator) point the same way: keep hierarchy shallow and keep verdict roles out of the merge path's critical section.
- Per-child ACU limits in managed Devins are a concrete budget-cap mechanism, comparable to a per-task cost cap.

### Gaps
- How Cursor's long-running harness persists the task list (files? DB?). The post says nothing beyond the earlier shared coordination file.
- Whether Factory Missions workers get fresh context per feature. The docs do not say.
- I did not verify Codex cloud's best-of-N / parallel attempts (a 2025 launch feature, from memory) against current docs. The fetched page does not cover it.

## Q3. How "done" is decided (tests, CI, self-review, human PR review)

### Takeaway
In every product the final arbiter is **human PR review**. Before that, vendors differ: an agent runs tests and linters (Codex, Copilot, Devin children), CI watch-and-fix loops (Copilot Agent Merge), user-facing QA against the running app (Factory Missions), or a judge agent per cycle (Cursor). None publishes a verifier that cannot be bypassed.

### Cited Findings
- Codex cloud: Codex "runs checks and tests," and you review the test results with the diff, then commit or open a PR [vendor] — [Codex cloud docs](https://learn.chatgpt.com/docs/cloud)
- Copilot: runs tests and linters in its cloud environment. **Copilot code review** examines PR changes. **Agent Merge** with "Watch and fix" fixes failed GitHub Actions workflows and merge conflicts. The docs warn the output can be incorrect or insecure and must be reviewed. Rulesets or branch protection can block PR creation unless Copilot gets a bypass [vendor] — [GitHub docs](https://docs.github.com/en/copilot/concepts/agents/coding-agent/about-coding-agent)
- Cursor: a judge agent decides each cycle whether to continue, with unspecified criteria. The Solid-to-React migration (+266K/-193K) was "passing our CI and early checks" but "still needs careful review." Agents sometimes "run far too long" [vendor] — [Cursor blog](https://cursor.com/blog/scaling-agents)
- Managed Devins: each child can run shell commands and tests and "verify its own changes." Outputs are a summary .md, a report, or a set of PRs [vendor] — [Cognition](https://cognition.com/blog/devin-can-now-manage-devins)
- Factory Missions: each feature is checked by **user-facing QA testing against the running app, which can self-correct**. This needs a scriptable way to run the app (stand up or mock its dependencies). Repeated failure triggers a retry-limit warning. QA can be disabled. "More planning and validation raise cost and may improve output" [vendor] — [Factory Missions](https://docs.factory.com/features/missions/overview.md)
- Jules: the docs page I read describes plan approval and notification, not a test gate [vendor] — [Jules docs](https://jules.google/docs/)

### Inferences
- Factory's per-feature QA with a retry cap, and Copilot's CI watch-and-fix, are the closest analogues to a bounded repair loop. Cursor's "CI passes but needs careful review" admits that green CI was not taken as proof of done at scale.
- No vendor documents an independent refuter or verifier separate from the implementer, apart from Copilot's separate code-review product and Cursor's judge, whose criteria are unpublished.

### Gaps
- Jules's self-review/critic feature (I recall a 2025 "critic" announcement) was not verified in this pass.
- Whether Copilot coding agent runs CodeQL or secret scanning on its own output. The current docs page does not say, and the 2025 docs did (from memory, unverified here).

## Q4. When human input is needed, and known failure modes

### Takeaway
Human input is **asynchronous** everywhere: plan approval gates (Jules, Factory spec mode, Missions), notifications when input is needed (Jules), chat follow-ups in the same task (Codex cloud), PR comments and session refinements (Copilot), and messaging or pausing children or the orchestrator (Devin, Missions). The documented failure modes are drift and tunnel vision, early stopping and shortcuts, risk-aversion without hierarchy, lock contention, over-compression, and context degradation near the maximum.

### Cited Findings
- Jules notifies you in the browser when a task completes "or needs your input" [vendor] — [Jules docs](https://jules.google/docs/)
- Codex cloud: follow-ups and change requests go in the same chat [vendor] — [Codex docs](https://learn.chatgpt.com/docs/cloud)
- Copilot: refine before a PR exists. Shared sessions and PRs let teammates follow along. Without write access, a session is read-only [vendor] — [GitHub docs](https://docs.github.com/en/copilot/concepts/agents/coding-agent/about-coding-agent)
- Factory Missions: pause the orchestrator at any time; re-plan, reorder features, change milestone scope, **mark a stuck item complete**, change direction [vendor] — [Factory Missions](https://docs.factory.com/features/missions/overview.md)
- Managed Devins: message children mid-task, pause or terminate "stuck or off-track" children [vendor] — [Cognition](https://cognition.com/blog/devin-can-now-manage-devins)
- Failure modes:
  - **Lock contention and brittleness**: agents failed while holding locks or edited the coordination file without locking — [Cursor](https://cursor.com/blog/scaling-agents)
  - **Risk-averse churn** in flat structures — [Cursor](https://cursor.com/blog/scaling-agents)
  - **Drift and tunnel vision** over long runs, and agents that run far too long — [Cursor](https://cursor.com/blog/scaling-agents)
  - **Early stopping and shortcuts** (Opus 4.5, per Cursor) — [Cursor](https://cursor.com/blog/scaling-agents)
  - **Conflicting implicit decisions** between parallel subagents without shared context — [Cognition](https://cognition.com/blog/dont-build-multi-agents)
  - **Over-compression** forces re-fetching that can cost more than the tokens saved. Naive re-summarization grows in cost; running near the maximum context degrades quality (stated as empirical observation without numbers) — [Factory](https://factory.com/news/compressing-context)
  - **Opacity about what compaction keeps** — [Implicator](https://www.implicator.ai/openais-codex-max-solves-the-wrong-problem-better/)
  - Independent 2026 posts on safety constraints decaying after compaction ("governance decay," "constraint pinning") and compaction failures under GPT-5.5 [independent; titles only, not read in full] — [governance decay](https://codex.danielvaughan.com/2026/07/03/governance-decay-self-compacting-agents-context-compaction-safety-constraints-codex-cli-constraint-pinning/); [compaction failures GPT-5.5](https://codex.danielvaughan.com/2026/05/10/codex-cli-context-compaction-gpt55-failures-resilient-long-sessions/)
- Cursor's lesson: "The harness and models matter, but the prompts matter more." Many gains came from removing components [vendor] — [Cursor](https://cursor.com/blog/scaling-agents)

### Inferences
- "Mark a stuck item complete" (Missions) is a human escape hatch around the verifier. Harnesses that pin their verification floor should note this as an anti-pattern if it bypasses verdict roles.
- The reports of constraints decaying after compaction support re-injecting standing rules (AGENTS.md / CLAUDE.md, gate rules) after every compaction rather than trusting the summary to carry them.

### Gaps
- No independent, quantified failure-rate data for any of these products on long multi-task specs. The Cognition "Estimating the Productivity of an Autonomous AI Software Engineer" post (2026-06-04, listed in the sidebar of the Cognition blog) was not read.

## Q5. Cost and usage-pricing evidence

### Takeaway
Pricing models fall into three groups. **Per-session units**: Copilot charged one premium request per session plus Actions minutes, before moving to AI Credits in June 2026. **Compute-time units**: Devin ACUs, roughly 15 minutes of work at about $2.00–2.25 each per third-party sources. **Pass-through API token pricing**: Cursor cloud agents. Jules and Codex are bundled into subscriptions with task or usage caps. Cursor's research runs consumed "trillions of tokens," with no dollar figure given.

### Cited Findings
- Copilot: "exactly one Copilot premium request per session" (changelog, July 10 2025), plus variable Actions minutes. A dedicated coding-agent premium-request SKU applies from Nov 1 2025 [vendor] — [GitHub changelog](https://github.blog/changelog/2025-07-10-github-copilot-coding-agent-now-uses-one-premium-request-per-session/); [premium requests docs](https://docs.github.com/en/billing/concepts/product-billing/github-copilot-premium-requests). All plans moved to usage-based billing (GitHub AI Credits) on June 1 2026 — [GitHub blog](https://github.blog/news-insights/company-news/github-copilot-is-moving-to-usage-based-billing/). Current docs say cloud and Actions compute draw on a monthly allowance separate from AI credits — [GitHub docs](https://docs.github.com/en/copilot/concepts/agents/coding-agent/about-coding-agent)
- Cursor: Cloud Agents are charged "at API pricing for the selected model," and users set a spend limit on first use. VM compute "will be priced in the future." A staff forum reply (Sept 2026) says there is no separate VM charge today. A third-party claim of a 20% surcharge is unverified — [Cursor pricing doc](https://cursor.com/docs/account/pricing.md); [Cursor forum](https://forum.cursor.com/t/what-is-the-pricing-structure-for-using-cloud-agents/156843)
- Cursor research runs: "trillions of tokens" toward single goals. Browser: about 1M LoC, ~1,000 files, ~1 week. Migration: over 3 weeks. Java LSP: 7.4K commits, 550K LoC. Windows 7 emulator: 14.6K commits, 1.2M LoC. Excel: 12K commits, 1.6M LoC. No cost figure [vendor] — [Cursor](https://cursor.com/blog/scaling-agents)
- Devin: Core plan is $20 entry plus pay-as-you-go ACUs at $2.25. Team is $500/mo for 250 ACUs ($2.00 each). One ACU is about 15 minutes of active work, so roughly $9/hour [independent aggregators; one source conflicts; no official page fetched] — [Lindy](https://www.lindy.ai/blog/devin-pricing); [usecarly](https://www.usecarly.com/blog/devin-pricing); conflicting: [PricePerToken](https://pricepertoken.com/coding-assistants/devin). Managed-Devin children each get an ACU limit, and the coordinator monitors per-child ACU use — [Devin docs](https://docs.devin.ai/work-with-devin/advanced-capabilities)
- Jules: 15 tasks/day and 3 concurrent (free, Gemini 2.5 Pro); 100/day and 15 concurrent (Pro); 300/day and 60 concurrent (Ultra), bundled with Google AI Pro/Ultra. Paid tiers are for individual @gmail.com accounts only [vendor, undated] — [Jules usage limits](https://jules.google/docs/usage-limits/)
- Factory: Missions docs give no figures and say more planning and validation raise cost [vendor] — [Factory Missions](https://docs.factory.com/features/missions/overview.md). Factory names cache invalidation from frequent compression as a cost driver — [Factory](https://factory.com/news/compressing-context)
- Codex: crossing GPT-5.6's 272K pricing threshold reportedly doubles cost, so a compaction limit below 272K is advised [independent] — [Vaughan](https://codex.danielvaughan.com/2026/07/25/codex-cli-gpt-5-6-272k-context-window-pricing-threshold-auto-compaction-cost-defence/)

### Inferences
- Per-session pricing (Copilot, before June 2026) rewarded packing work into one session, while token and ACU pricing reward short, focused sessions. The industry move to usage-based billing (Copilot AI Credits, Cursor API pass-through) makes per-task budget caps (Devin child ACU limits, Cursor spend limits) the main cost control.
- Compaction thresholds interact with tiered context pricing. Compacting below the price break is cheaper than using a long window.

### Gaps
- Codex cloud and `codex exec` pricing or usage limits under ChatGPT plans: the docs page fetched did not include them.
- An official Devin pricing page was not fetched, so the ACU rates rest on third-party sources.
- No independent cost-per-merged-PR data for any vendor.
- Cursor's dollar cost for the long-running experiments was not published.
