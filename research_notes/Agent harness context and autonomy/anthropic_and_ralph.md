# Anthropic guidance and tooling for long-running agents, and the Ralph Wiggum loop

Research date: 2026-11-10. Docs pages on code.claude.com and platform.claude.com were read live on that date, so they show the current (late 2026) state. Engineering posts carry their own publication dates.

## 1. What Anthropic's engineering posts recommend for long, multi-task runs

### Takeaway
Anthropic's main post on long-running coding agents ("Effective harnesses for long-running agents", Nov 2025) says compaction alone is not enough. It recommends:
- an initializer session that writes a JSON feature list (every item marked failing), `claude-progress.txt`, `init.sh` and a first git commit;
- after that, one coding session per feature, each starting with fresh context;
- each session re-orienting from the progress file plus git log, running a smoke test first, testing end-to-end as a user would, and only then flipping `passes`, committing and updating the notes.

The context-engineering post adds the general rules behind this: context rot is real, keep "the smallest set of high-signal tokens", and use compaction, external notes and subagents for long-horizon work.

### Cited findings

**"Effective harnesses for long-running agents" (Justin Young, 26 Nov 2025)**
- Each new session starts with no memory of earlier ones. The post compares this to engineers working shifts without handoff notes. — [Anthropic](https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents)
- Even with compaction, Opus 4.5 given only a high-level prompt fell short of a production-quality web app. "Compaction isn't sufficient", partly because it doesn't always pass clear instructions to the next agent. — [Anthropic](https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents)
- The two agents use the same harness, system prompt and tools. They differ "only because they have different initial user prompts" (footnote 1). — [Anthropic](https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents)
- **Initializer** (first session only): writes `init.sh`, `claude-progress.txt`, a feature list and an initial git commit. — [Anthropic](https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents)
- **Coding agent** (every later session): makes incremental progress on one feature and leaves a "clean state", meaning code that could be merged to main, with no major bugs and good docs. — [Anthropic](https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents)
- **Feature list format**:
  - JSON with fields category, description, test steps and `passes`.
  - The claude.ai-clone example had more than 200 features, all initially failing.
  - JSON was chosen because the model is less likely to inappropriately change or overwrite JSON than Markdown.
  - Coding agents may change only `passes`. The prompt says: "It is unacceptable to remove or edit tests because this could lead to missing or buggy functionality."
  — [Anthropic](https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents)
- **One feature per session** was "critical" to stop the agent doing too much at once. Each session ends with a git commit (descriptive message) and a progress-file update. Git also lets the agent revert bad changes. — [Anthropic](https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents)
- **Startup routine** for each session:
  1. Run `pwd`.
  2. Read the git log and `claude-progress.txt`.
  3. Read the feature list.
  4. Start the server via `init.sh`.
  5. Run a basic end-to-end test to catch bugs the previous session left, before starting new work.
  The post says this "saves Claude some tokens". — [Anthropic](https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents)
- **How "done" is decided**:
  - Without explicit prompting, Claude ran unit tests or `curl` but often failed to verify features end-to-end.
  - Telling it to use browser automation (Puppeteer MCP) and test "as a human user would" greatly improved results.
  - A remaining limitation: the tooling can't see browser-native alert modals, so features relying on them stayed buggier.
  — [Anthropic](https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents)
- **Failure modes named**:
  - One-shotting the whole app, running out of context mid-feature and leaving it half-built and undocumented.
  - A later session seeing existing progress and declaring the project done.
  - Marking features done prematurely.
  - Wasting time working out how to run the app.
  The table maps each failure to its fix: feature list, one feature per session, self-verification, `init.sh`. — [Anthropic](https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents)
- **Cost**: the post has no quantitative cost data. — [Anthropic](https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents)
- **Open question** stated by the post: whether one general coding agent beats a multi-agent setup with testing, QA or cleanup agents. — [Anthropic](https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents)

**"Effective context engineering for AI agents" (29 Sep 2025)**
- **Context rot**: as context grows, the model's "ability to accurately recall information from that context decreases". Context is a finite resource. The guiding rule is to find "the smallest set of high-signal tokens that maximize the likelihood of your desired outcome." — [Anthropic](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents)
- **Three techniques for long-horizon tasks** (token count beyond the context window):
  - compaction, i.e. summarizing near the limit and restarting with the summary; tune it for recall first, then precision;
  - structured note-taking, i.e. notes persisted outside the window (examples given: Claude Code's to-do list, a `NOTES.md`);
  - sub-agent architectures, where each sub-agent explores in a clean window and returns a "condensed, distilled summary… (often 1,000-2,000 tokens)".
  — [Anthropic](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents)
- **Tool-result clearing** is called one of the safest, lightest-touch forms of compaction: "once a tool has been called deep in the message history, why would the agent need to see the raw result again?" — [Anthropic](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents)
- **Just-in-time retrieval**: keep lightweight identifiers (paths, queries, links) and load content at runtime. Claude Code uses a hybrid: CLAUDE.md loaded up front, plus search on demand. — [Anthropic](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents)

**"How we built our multi-agent research system" (13 Jun 2025)**
- **Token use**: agents use about 4x the tokens of chat; multi-agent systems use about 15x. Token usage alone explained about 80% of performance variance on BrowseComp. — [Anthropic](https://www.anthropic.com/engineering/multi-agent-research-system)
- **Quality**: Opus 4 lead with Sonnet 4 subagents beat single-agent Opus 4 by 90.2% on an internal research eval. — [Anthropic](https://www.anthropic.com/engineering/multi-agent-research-system)
- **Long-task context handling**:
  - The lead saves its plan to memory because context beyond 200k tokens is truncated.
  - Near the limit, agents spawn fresh subagents with clean contexts and hand work off carefully.
  - Completed phases are summarized and stored externally.
  — [Anthropic](https://www.anthropic.com/engineering/multi-agent-research-system)
- **Failure modes**:
  - 50 subagents spawned for simple queries;
  - endless searching for sources that don't exist;
  - agents distracting each other with updates;
  - continuing after enough results were found;
  - duplicated work when instructions were vague.
  — [Anthropic](https://www.anthropic.com/engineering/multi-agent-research-system)

### Inferences
- In Anthropic's long-running recipe, state lives entirely outside the model: feature JSON, progress text, git history and an init script. Each feature gets fresh context, not one long compacted session. This matches the Ralph idea of "one item per loop".
- "Done" comes from a structured checklist plus agent self-verification (E2E or browser testing). The post has no independent verifier agent and lists QA agents as future work.
- None of the three posts covers what happens when human input is needed mid-run.

### Gaps
- "Building agents with the Claude Agent SDK" was not fetched (tool budget). Its specifics on the gather-context, act, verify loop and on compaction are not captured here.
- No Anthropic post found gives cost per feature or per session for the long-running harness.

## 2. Claude Code features relevant to long and autonomous runs (current docs, Nov 2026)

### Takeaway
Claude Code now ships several in-session ways to keep working:
- `/goal`: a session-scoped, prompt-based Stop hook in which a separate small model judges a completion condition after every turn;
- `/loop`: interval or self-paced re-prompting in the same session;
- Stop hooks you write yourself;
- auto-compaction;
- auto mode;
- `autoContinueAtUsageLimit`;
- scheduled routines that run in the cloud on a fresh clone.

No hook can trigger `/clear` or `/compact`; hooks can only block, shape or react to compaction. Fresh context per task therefore still needs a new process or session (`claude -p` loop) or a subagent. Note that subagents CAN now spawn subagents, up to three layers by default. The brief's assumption that they cannot is superseded.

### Cited findings

**Headless (`claude -p`)**
- **Exit codes**: 0 on success, non-zero on failure. — [Claude Code docs: headless](https://code.claude.com/docs/en/headless)
- **Output formats**: `text`, `json` (includes `session_id`, `total_cost_usd` and a per-model cost breakdown) and `stream-json`. The last line of `stream-json` is a `result` message with cost. — [headless](https://code.claude.com/docs/en/headless)
- **Resuming**: `--continue` resumes the most recent conversation; `--resume <id|path.jsonl>` resumes a specific one. With `--continue`/`--resume`, the reported cost covers the whole conversation including earlier runs. — [headless](https://code.claude.com/docs/en/headless)
- **`--bare`** skips hooks, skills, plugins, MCP, auto memory and CLAUDE.md. It is "recommended… and will become the default for `-p` in a future release". It also disables background tasks. — [headless](https://code.claude.com/docs/en/headless)
- **Permissions in `-p`**:
  - Since v2.1.302, `-p` runs start in Manual mode when nothing sets a mode. A call that needs approval is denied unless a `PermissionRequest` hook or `--permission-prompt-tool` approves it.
  - `--permission-mode auto` has a classifier review actions.
  - `dontAsk` denies anything that would prompt.
  - `--permission-prompts none` (v2.1.259+) denies unresolved prompts, tells Claude not to retry, and **removes `AskUserQuestion`**.
  - Denials show up as `permission_denied` stream messages and in `permission_denials` on the result message.
  — [headless](https://code.claude.com/docs/en/headless)
- **Background work and shutdown**:
  - A `-p` run waits for background subagents and workflows to finish. Other idle waiting is capped at 10 minutes (`CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS`).
  - `--max-budget-usd` stops remaining background work.
  - On SIGTERM the process exits 143 and the in-progress turn is left unfinished.
  — [headless](https://code.claude.com/docs/en/headless)

**`/goal` (completion-condition loop)**
- **What it does**: after each turn, a model checks the condition. If not met, Claude starts another turn. The goal clears when the condition is met, judged impossible, or a turn fails with an error the user must fix. — [Claude Code docs: goal](https://code.claude.com/docs/en/goal)
- **Evaluator**:
  - "`/goal` is a wrapper around a session-scoped prompt-based Stop hook."
  - The evaluator runs on the small fast model (Haiku by default) and returns not-met, met or impossible, each with a reason.
  - "Completion is decided by a fresh model rather than the one doing the work."
  - The evaluator "doesn't run commands or read files independently". It judges only what Claude surfaced in the transcript.
  - Its cost is "typically negligible".
  — [goal](https://code.claude.com/docs/en/goal)
- **Writing conditions**: the docs advise one measurable end state, a stated check (e.g. "`npm test` exits 0") and constraints. To bound a run, add "or stop after 20 turns". Conditions can be up to 4,000 characters. — [goal](https://code.claude.com/docs/en/goal)
- **Headless and resume**: `claude -p "/goal …"` runs the loop to completion in one invocation. A goal is restored on `--continue`/`--resume`, with turn count and spend reset. `/clear` removes the goal. — [goal](https://code.claude.com/docs/en/goal)
- **Stall guard**: if Claude makes no tool use for several turns in a row, Claude Code stops the loop and returns control with the goal still set. — [goal](https://code.claude.com/docs/en/goal)
- **Errors**:
  - These clear the goal: auth failure, exhausted credits, a model that isn't available, and a context overflow auto-compaction couldn't clear.
  - Interactive sessions (v2.1.269+) retry transient errors up to 3 times.
  - These pause the goal: rate limits, usage limits and a hook that ended the turn. Work resumes when an auto-continue-at-usage-limit wait finishes.
  — [goal](https://code.claude.com/docs/en/goal)
- **Background work**: evaluation is deferred while a subagent or background shell runs. Check-ins fire at 30 minutes, then back off; idle check-ins are capped at 3 per goal. — [goal](https://code.claude.com/docs/en/goal)
- **Auto mode vs `/goal`**: auto mode "approves tool calls within a single turn but doesn't start a new one". `/goal` removes per-turn prompts, auto mode removes per-tool prompts. — [goal](https://code.claude.com/docs/en/goal)

**`/loop` and scheduling**
- **Session context**: `/loop` runs in the same session, which keeps its context. Each scheduled fire sends the full context.
  - Fixed interval: minimum 1 minute (cron).
  - Self-paced: Claude picks 1 minute to 1 hour and can end the loop via `ScheduleWakeup stop:true`.
  - Recurring tasks expire after 7 days.
  - A session holds at most 50 tasks.
  - With no prompt, `/loop` runs a built-in maintenance prompt (continue unfinished work, tend the PR, cleanup), or `.claude/loop.md` if present.
  — [Claude Code docs: scheduled tasks](https://code.claude.com/docs/en/scheduled-tasks)
- **Durable scheduling** that doesn't need an open session:
  - cloud scheduled tasks ("routines"): fresh clone, auto mode by default, minimum interval 1 hour;
  - Desktop scheduled tasks;
  - GitHub Actions.
  — [scheduled tasks](https://code.claude.com/docs/en/scheduled-tasks)

**Hooks (33 events listed)**
- **Events relevant here**: SessionStart, Setup, Stop, StopFailure, SubagentStart, SubagentStop, TaskCreated, TaskCompleted, TeammateIdle, PreCompact, PostCompact, PermissionRequest, PermissionDenied, SessionEnd and others. — [Claude Code docs: hooks](https://code.claude.com/docs/en/hooks)
- **Stop/SubagentStop**:
  - `decision:"block"` with `reason` keeps Claude working.
  - Exit code 2 does the same.
  - `last_assistant_message` is available to the hook.
  - Third-party guides note a `stop_hook_active` flag for avoiding infinite loops (I couldn't read that section of the official page).
  — [hooks](https://code.claude.com/docs/en/hooks); [search summary of hooks docs](https://docs.anthropic.com/en/docs/claude-code/hooks)
- **PreCompact and PostCompact**:
  - PreCompact can **block** compaction.
  - PreCompact stdout becomes instructions for the compaction summary.
  - PostCompact is non-blocking.
  - Matchers for both are `manual` and `auto`.
  — [hooks](https://code.claude.com/docs/en/hooks)
- **SessionStart**:
  - Matchers: `startup`, `resume`, `clear`, `compact`, `fork`.
  - `additionalContext` is injected at the start of the conversation; content over 10,000 characters is written to a file.
  - SessionStart re-fires after compaction (`compact`), so a hook can re-inject progress state.
  — [hooks](https://code.claude.com/docs/en/hooks)
- **No hook can clear, compact or restart**: in the portion of the page I read, no hook output triggers `/clear`, `/compact` or a new session. Hooks can block compaction, shape its summary, stop Claude (`continue:false`) or inject context. — [hooks](https://code.claude.com/docs/en/hooks) (about 100k of 293k characters read; the remainder was not checked)

**Subagents**
- **Nesting (supersedes the brief's assumption)**: "By default, a subagent can spawn subagents of its own, up to three layers below the main conversation." The limit is set by `CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH`. To prevent nesting, omit `Agent` from the subagent's `tools`. — [Claude Code docs: sub-agents](https://code.claude.com/docs/en/sub-agents)
- **Context**: each subagent gets a fresh context window and a delegation message, and loads CLAUDE.md (except Explore and Plan). Forks inherit the parent conversation. — [sub-agents](https://code.claude.com/docs/en/sub-agents)
- **Transcripts and resuming**:
  - Transcripts live in `~/.claude/projects/{project}/{sessionId}/subagents/agent-{id}.jsonl`.
  - Main-conversation compaction doesn't affect them.
  - A subagent can be resumed with SendMessage and keeps its full history.
  — [sub-agents](https://code.claude.com/docs/en/sub-agents)
- **Background subagents**: permission prompts surface in the main session. They get a smaller built-in tool set. — [sub-agents](https://code.claude.com/docs/en/sub-agents)

**Cost and context management in Claude Code**
- **Enterprise averages**: about $13 per developer per active day and $150–250 per month; 90% of users stay under $30 per day. — [Claude Code docs: costs](https://code.claude.com/docs/en/costs)
- **Clearing vs compacting**:
  - "Clear between tasks… Stale context wastes tokens on every subsequent message."
  - "`/compact` reads the conversation it summarizes, so compacting a large context is itself a large request. When you want a fresh start instead of continuity, `/clear` costs nothing."
  — [costs](https://code.claude.com/docs/en/costs)
- **Why long sessions get expensive**:
  - Each request resends the full conversation, re-read at the cached rate.
  - A cache miss after an idle gap past the TTL reprocesses everything.
  - Scheduled tasks and goal check-ins send the full context each time.
  - High spend "usually traces back to long sessions that were never cleared".
  — [costs](https://code.claude.com/docs/en/costs)
- **Agent teams** use about 7x more tokens than standard sessions when teammates run in plan mode. They are experimental (`CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1`). — [costs](https://code.claude.com/docs/en/costs)
- **Usage limits**: on v2.1.234+, Claude Code can wait and continue an interrupted task automatically after a usage-limit reset. `autoContinueAtUsageLimit` controls whether it starts that wait on its own (settable in managed settings). — [costs](https://code.claude.com/docs/en/costs)
- **Compaction instructions**: `/compact <focus>` or a "# Compact instructions" section in CLAUDE.md steers what the summary keeps. — [costs](https://code.claude.com/docs/en/costs)

### Inferences
- **Fresh context per task**: still means a new `claude -p` process per task (optionally `--resume` for continuity) or a subagent per task. Hooks cannot clear context, and `/goal`, `/loop` and Stop hooks all keep one growing session that auto-compacts.
- **Human input in unattended runs**: with `--permission-prompts none`, AskUserQuestion is removed and prompts are denied, then recorded in `permission_denials`. A harness must therefore have the agent write a "blocked/needs human" record to state files and stop, rather than ask.
- **`/goal` evaluator**: it is a cheap, independent "done" judge, but it only reads the transcript. It cannot replace a verifier that runs checks itself.

### Gaps
- I couldn't read the official text defining `stop_hook_active`, or the Stop hook block cap (hooks-guide), because the pages were truncated.
- I did not separately verify the `autoContinueAtUsageLimit` settings-reference entry. The costs page links to it.
- Claude Code on the web / cloud sessions and routines detail pages were not fetched beyond the scheduling comparison table.

## 3. Claude API features: context editing, memory tool, server-side compaction, caching cost

### Takeaway
The API offers four relevant pieces:
- server-side compaction, which the docs call the primary strategy (on-demand `compact-2026-09-04`, or threshold-based);
- context editing that clears old tool results or thinking (`context-management-2025-06-27`);
- the memory tool (`memory_20250818`), which Claude gets a chance to use before clearing;
- prompt caching, where cache reads cost 0.1x base input (0.05x on Opus 5.5 and Sonnet 5.5; 0.025x on Fable and Mythos 5.x).

Clearing or compacting invalidates the cache, so each costs a re-write.

### Cited findings
- **Context editing basics**: beta header `anthropic-beta: context-management-2025-06-27`. It clears content on the server, while the client keeps full history. "For most long-running conversations, server-side compaction is the primary strategy." — [API docs: context editing](https://platform.claude.com/docs/en/build-with-claude/context-editing)
- **`clear_tool_uses_20250919`**: defaults are trigger 100k input tokens and keep 3 tool uses. It also takes `clear_at_least` (minimum tokens cleared, so a cache break is worthwhile), `exclude_tools` and `clear_tool_inputs`. — [context editing](https://platform.claude.com/docs/en/build-with-claude/context-editing)
- **`clear_thinking_20251015`**: defaults to keeping the last 1 thinking turn when included. On Opus 5.5, Sonnet 5.5, Haiku 5.5 and Fable/Mythos 5.x, server-side context management never invalidates thinking blocks. — [context editing](https://platform.claude.com/docs/en/build-with-claude/context-editing)
- **Clearing and the cache**: clearing tool results invalidates cached prefixes. Responses report `applied_edits` (`cleared_input_tokens` etc.). — [context editing](https://platform.claude.com/docs/en/build-with-claude/context-editing)
- **Memory tool** (`memory_20250818`): it can be combined with context editing. When context nears the clearing threshold, Claude gets a warning and can save information to memory files before results are cleared. — [context editing](https://platform.claude.com/docs/en/build-with-claude/context-editing)
- **SDK compaction changes**: client-side SDK `compaction_control` is deprecated (removed in Python SDK v1.0). Tool runner can use server compaction via the `compact_20260112` edit. — [context editing](https://platform.claude.com/docs/en/build-with-claude/context-editing)
- **Server-side compaction**: it replaces older turns with a server-written summary and "keeps the active context small, because response quality degrades as a conversation grows". There are two modes:
  - on-demand (`compact-2026-09-04`, top-level `compaction` param; supports keeping recent turns and background compaction);
  - threshold (the API compacts when input reaches a trigger, with optional pause after compaction).
  — [API docs: compaction](https://platform.claude.com/docs/en/build-with-claude/compaction)
- **Prompt caching prices**:
  - 5-minute TTL write: 1.25x base input.
  - 1-hour write: 2x.
  - Read: 0.1x, except 0.05x on Opus 5.5 and Sonnet 5.5, and 0.025x on Fable and Mythos 5.1/5.2.
  - The default TTL of 5 minutes refreshes free on each use.
  - Minimum cacheable length is 512 tokens on the 5.x models.
  — [API docs: prompt caching](https://platform.claude.com/docs/en/build-with-claude/prompt-caching)

### Inferences
- **Re-reading context is cheap per token but grows with session length.** A turn at N cached tokens costs about 0.05–0.1 × N input-equivalent, and every tool call is another request. Over a long session, total cost grows roughly quadratically, which favours fresh short contexts per task.
- **Fresh sessions still pay to re-orient.** A new process pays a cache write for system prompt, tools and CLAUDE.md, plus the tokens spent reading progress files. That is the tradeoff Anthropic's startup routine tries to minimize.

### Gaps
- I did not verify current 1M-context availability, pricing (long-context premium) or which models support it.
- I did not fetch the memory tool's own page, so its command set (view/create/str_replace etc.) is not verified here.

## 4. The Ralph Wiggum technique and the official plugin

### Takeaway
Ralph (Geoffrey Huntley, July 2025) is an outer bash loop that pipes the same `PROMPT.md` into a fresh agent process each iteration. Its design rules:
- one item per loop from a prioritized `fix_plan.md`;
- `specs/` and `AGENT.md` loaded deterministically each loop;
- subagents for expensive search;
- tests and type checks as "backpressure";
- commit on green.

Anthropic's official plugin (`ralph-wiggum`, later `ralph-loop` in claude-plugins-official) instead uses a Stop hook to re-feed the prompt **inside the same session**, ending on a `<promise>` string or `--max-iterations`. Practitioners (HumanLayer's Dex Horthy) argue this misses Ralph's core point: independent context windows per small task.

### Cited findings

**Original technique**
- **The loop**: `while :; do cat PROMPT.md | claude-code ; done` (with amp in the canonical early form). It works with any tool that doesn't cap tool calls. — [ghuntley.com/ralph](https://ghuntley.com/ralph/); [HumanLayer](https://www.humanlayer.dev/blog/brief-history-of-ralph)
- **Files**:
  - `PROMPT.md`: tuned by watching behaviour, so copying it won't reproduce results.
  - `specs/`: one spec per file, written in a long conversation with the agent before coding.
  - `fix_plan.md`: a prioritized TODO, regenerated or deleted often.
  - `AGENT.md` (singular in the post): how to build and run; Ralph updates it when it learns better commands.
  — [ghuntley.com/ralph](https://ghuntley.com/ralph/)
- **Rules**:
  - One item per loop, because each loop gets a fresh context window of about 170k, so each loop should use as little as possible.
  - Deterministically load the same plan and specs every loop.
  - The primary context acts as a scheduler, with subagents doing search and summarizing; build/test is limited to one subagent to avoid "bad form back pressure".
  - "Don't assume it's not implemented": search first.
  - On passing tests, commit, push and tag.
  — [ghuntley.com/ralph](https://ghuntley.com/ralph/)
- **Phases**:
  - Generate.
  - Backpressure: type checks, static analysis and tests for the changed unit. Tests should record why they exist, since later loops won't remember.
  - Plan: regenerate the TODO when it runs out or drifts.
  — [ghuntley.com/ralph](https://ghuntley.com/ralph/)
- **How "done" is decided**: there is no formal criterion. The plan list empties and tests pass. Huntley expects about 90% completion on greenfield work, still needs engineers to guide it, and would not use Ralph on existing codebases. — [ghuntley.com/ralph](https://ghuntley.com/ralph/)
- **Failure modes**:
  - Placeholder or minimal implementations (fix: an explicit "no placeholders" instruction).
  - Wrongly concluding something isn't implemented after a bad ripgrep.
  - Duplicate implementations.
  - Waking up to a non-compiling tree (`git reset --hard` or rescue prompts).
  - Spec errors; a duplicated keyword cost a month.
  Huntley calls Ralph "deterministically bad in an undeterministic world." — [ghuntley.com/ralph](https://ghuntley.com/ralph/)
- **Reported results (community claims)**:
  - A contract the author valued at $50k was delivered as a tested, reviewed MVP for $297 (shown via an iMessage screenshot).
  - CURSED, a programming language targeting a self-hosting compiler via LLVM, built over about 3 months and launched September 2025.
  — [ghuntley.com/ralph](https://ghuntley.com/ralph/); [HumanLayer](https://www.humanlayer.dev/blog/brief-history-of-ralph)

**YC Agents hackathon report (repomirror, about late Aug 2025)**
- **Output**: headless Claude Code in a while loop shipped 6 ported repos (e.g. a TypeScript port of browser-use; ai-sdk-python), about 1,100 commits in total. — [repomirror.md](https://github.com/repomirrorhq/repomirror/blob/main/repomirror.md)
- **Cost**: a little under $800 of inference; a Sonnet agent cost about $10.50 per hour overnight. — [repomirror.md](https://github.com/repomirrorhq/repomirror/blob/main/repomirror.md)
- **Prompt length**: a 103-word prompt worked; a Claude-"improved" 1,500-word prompt was slower and worse, so they reverted. — [repomirror.md](https://github.com/repomirrorhq/repomirror/blob/main/repomirror.md)
- **Failure modes and behaviour**:
  - Output got to about 90% and needed interactive work to finish.
  - Claude sometimes claimed full implementation when it wasn't complete.
  - After finishing, agents wrote extra tests or kept editing the TODO.
  - One agent `pkill`ed itself on recognizing an infinite loop.
  - Scope creep: unrequested Flask and FastAPI integrations.
  — [repomirror.md](https://github.com/repomirrorhq/repomirror/blob/main/repomirror.md)

**HumanLayer history (Dex Horthy, 6 Jan 2026)**
- **Timeline**: Huntley presented at a meetup on 19 Jun 2025 and published in July 2025. Anthropic released the official plugin in December 2025. A Horthy vs Huntley "showdown" took place on 1 Jan 2026. — [HumanLayer](https://www.humanlayer.dev/blog/brief-history-of-ralph)
- **Horthy's own runs**: a spec-driven project gave poor output. A 6-hour React refactor produced a PR closed over merge conflicts. — [HumanLayer](https://www.humanlayer.dev/blog/brief-history-of-ralph)
- **His view of the core idea**: Ralph's core is carving work into small pieces, each in an independent context window, not "run forever". The plugin misses this. — [HumanLayer](https://www.humanlayer.dev/blog/brief-history-of-ralph)
- **His complaints about the plugin**:
  - It tracks state in a markdown file and installs an opaque Stop hook on all sessions in the directory.
  - Deleting the state file before disabling it breaks Claude in that repo.
  - It fails cryptically without `--dangerously-skip-permissions`.
  - He keeps his "5-line bash loops".
  — [HumanLayer](https://www.humanlayer.dev/blog/brief-history-of-ralph)
- **Other failure modes he names**:
  - Bad specs.
  - Unclear end state or test plan.
  - "Overbaking" when left running too long, with bizarre emergent behaviour.
  - Merge conflicts from large change sets.
  — [HumanLayer](https://www.humanlayer.dev/blog/brief-history-of-ralph)

**Official Anthropic plugin**
- **Name and install**: `ralph-loop@claude-plugins-official`, Anthropic-verified, about 196.5k installs shown. Usage: `/ralph-loop "prompt" --max-iterations 10 --completion-promise "DONE"`, and `/cancel-ralph` to stop. — [claude.com/plugins/ralph-loop](https://claude.com/plugins/ralph-loop)
- **Mechanism**: a Stop hook (`hooks/stop-hook.sh`) intercepts exit and feeds the same prompt back. "The loop runs inside the current session". Files and git persist between iterations. — [plugin README](https://raw.githubusercontent.com/anthropics/claude-plugins-official/main/plugins/ralph-loop/README.md)
- **Completion promise and limits**:
  - The promise uses exact string matching (e.g. `<promise>COMPLETE</promise>`), so one promise can't express multiple outcomes such as SUCCESS vs BLOCKED.
  - `--max-iterations` is unlimited by default; the README says always set it as the primary safety mechanism.
  - The README says to tell the prompt what to do when stuck (document blockers, suggest alternatives).
  — [plugin README](https://raw.githubusercontent.com/anthropics/claude-plugins-official/main/plugins/ralph-loop/README.md)
- **When not to use** (per the README): tasks needing human judgment or design decisions, one-shot operations, unclear success criteria, and production debugging. — [plugin README](https://raw.githubusercontent.com/anthropics/claude-plugins-official/main/plugins/ralph-loop/README.md)
- **Reported bugs (user issue reports, not verified against the current release)**:
  - A bare message equal to the promise ends the loop without a `<promise>` tag.
  - An unpatched duplicate setup script creates unstoppable loops (null promise, cap 0).
  - The Stop hook silently stops on tool_use-only final messages.
  - A Windows/jq dependency problem.
  - A Windows regression after Claude Code 2.1.126.
  — [issue 81827](https://claudeissues.com/issue/81827-bug-ralph-loop-a-bare-message-equal-to-the-completion-promise-ends-the-loop-with); [issue 87913](https://claudeissues.com/issue/87913-ralph-loop-two-copies-of-setup-ralph-loop-sh-at-v1-0-0-the-unpatched-one-silentl); [issue 30625](https://claudeissues.com/issue/30625-ralph-wiggum-stop-hook-silently-stops-loops-on-tool-use-only-assistant-messages); [issue 14817](https://claudeissues.com/issue/14817-ralph-wiggum-plugin-undocumented-jq-dependency-breaks-windows-git-bash-users); [issue 56096](https://claudeissues.com/issue/56096-bug-ralph-loop-stop-hook-silently-fails-on-windows-after-claude-code-2-1-126-wor)
- **Huntley's warning (secondhand)**: he reportedly said on YouTube that the official plugin risks being misread as a hands-off product rather than a supervised technique. — [Tessl blog / search summary](https://tessl.io/blog/unpacking-the-unpossible-logic-of-ralph-wiggumstyle-ai-coding) (secondhand)

### Inferences
- **What actually differs**:
  - The bash loop gives fresh context, deterministic re-loading of plan and specs, and process-level isolation.
  - The plugin and `/goal` give one session that keeps accumulating context until auto-compaction. Its "done" is either a self-declared promise string (plugin) or a separate model reading the transcript (`/goal`).
- **Shared weaknesses** across both Ralph forms and Anthropic's harness: premature "done" claims, placeholder code, and about 90% completion needing a human finish. All three rely on tests or backpressure plus an external task list to counter them.
- **Human input**: none of the Ralph sources offers a mechanism for it. The loop just continues, and the operator watches and edits the prompt, plan or specs. The plugin README only advises writing blockers down.

### Gaps
- I couldn't retrieve the original `anthropics/claude-code/plugins/ralph-wiggum` path (404, apparently moved). The state-file name and location (HumanLayer: "a markdown file") are unverified.
- I found no first-hand Huntley text on the plugin vs bash-loop difference.
- The repomirror report's date is inferred from a screenshot filename (about 2025-08-25).

## 5. Evidence on cost and quality: fresh sessions vs long sessions ("context rot")

### Takeaway
The quality evidence (Anthropic's own docs, Chroma's report) consistently says performance degrades as context grows. Anthropic's long-running harness and the Ralph community both chose fresh context per unit of work. The cost evidence is indirect:
- long sessions re-bill the full context on every request (at cache-read rates);
- compaction is itself a large request;
- multi-agent fan-out multiplies tokens (4x to 15x).

I found no controlled study comparing a fresh-session-per-task loop against a single compacted session on the same coding workload.

### Cited findings
- **Context rot (Anthropic)**: recall decreases as context grows. — [Anthropic context engineering](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents)
- **Compaction overview**: compaction "keeps the active context small, because response quality degrades as a conversation grows". — [API docs: compaction](https://platform.claude.com/docs/en/build-with-claude/compaction)
- **Chroma "Context Rot" report** (14 Jul 2025; Hong, Troynikov, Huber): evaluated 18 LLMs, including Claude 4, and found reliability declines as input length grows, even on simple tasks. Stronger claims that every model degraded come from secondary write-ups. — [Chroma research](https://research.trychroma.com/context-rot); [W&B summary](https://wandb.ai/byyoung3/ml-news/reports/Chroma-Research-Warns-of-Context-Rot-as-LLMs-Falter-with-Long-Inputs--VmlldzoxMzczMjQ4MQ)
- **Compaction not sufficient**: for multi-feature apps, compaction did not suffice. One feature per fresh session plus external state fixed both premature-done and half-built failures. — [Anthropic harnesses](https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents)
- **Long-session cost (Claude Code docs)**:
  - A long session re-reads the whole history at the cached rate on every request.
  - Cache misses after idle reprocess everything.
  - `/compact` is a large request; `/clear` costs nothing.
  - High spend usually comes from "long sessions that were never cleared".
  — [Claude Code costs](https://code.claude.com/docs/en/costs)
- **Token multipliers**: agents use about 4x chat tokens and multi-agent about 15x; token usage explains about 80% of research-eval performance variance. More tokens buy quality, at a cost. — [Anthropic multi-agent](https://www.anthropic.com/engineering/multi-agent-research-system)
- **Agent teams**: about 7x tokens versus standard sessions (plan-mode teammates). — [Claude Code costs](https://code.claude.com/docs/en/costs)
- **Community cost data points**:
  - YC hackathon: under $800 for 6 repos and about 1,100 commits; about $10.50 per hour per Sonnet loop. — [repomirror.md](https://github.com/repomirrorhq/repomirror/blob/main/repomirror.md)
  - Huntley: $297 for a contract he valued at $50k. — [ghuntley.com/ralph](https://ghuntley.com/ralph/)
  - These are self-reported and not reproducible as stated.
- **Prompt size**: a short prompt (about 100 words) outperformed a long one (about 1,500 words) in the Ralph loop, which is anecdotal evidence for keeping per-loop context lean. — [repomirror.md](https://github.com/repomirrorhq/repomirror/blob/main/repomirror.md)
- **Ralph's own rationale**: each loop has about 170k usable tokens, so it should use as little as possible, one item per loop. — [ghuntley.com/ralph](https://ghuntley.com/ralph/)

### Inferences
- **Two cost factors pull against each other**:
  - Fresh-per-task pays a fixed re-orientation cost each task: system prompt, tools, CLAUDE.md cache write, plus reading the progress, plan and git log.
  - A long session pays a growing per-request re-read cost plus periodic compaction requests, and carries degraded recall.
  - For multi-task runs with many tool calls per task, fresh-per-task is likely cheaper and better. For short related tasks that share heavy exploration context, staying in session may be cheaper.
  - This is a reasoned inference, not measured.

### Gaps
- I found no published A/B of a fresh-process loop vs a Stop-hook or `/goal` same-session loop (cost or pass rate) on identical tasks.
- I found no Anthropic-published per-task cost for the initializer/coding-agent harness.
