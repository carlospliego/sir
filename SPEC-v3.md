# SPEC v3 — sir marketplace: a domain-neutral core + `sir-book`

> **2026-10-21:** superseded. `sir-book` was removed (book writing is being rebuilt in its own repo), and sir is again one software plugin: the repo root is the plugin, and the kit layer (`kit.yaml`, `.sir/kits/`, `sir kit`, quote judging, chunked specialists, kit loops) is gone. This spec is kept as history.

| Field | Value |
|---|---|
| Status | **Done** (2026-10-18) — B0–B14 built and validated live. B9: book-e2e passes every gate through the reader panel with both forced interruptions (mid-gate in chapter 2, mid final gate), about 2.5k context growth per chapter; baselines committed for both plugins (core 19/19, book 15/15), no v2 regression |
| Date | 2026-10-17 |
| Builds on | [SPEC.md](SPEC.md) (v1), [SPEC-v2.md](SPEC-v2.md) (v2.0.0) |
| Scope | Turn this repo into a marketplace: `sir` (core harness, domain-neutral) + `sir-book` (write a book end to end from the author's spec, with gates between chapters and over the whole manuscript). Other domains later. |

## 1. Goal

1. **One marketplace, many plugins.** This repo becomes a monorepo marketplace. `plugins/sir` is the core; `plugins/sir-book` is the first domain kit. Adding a kit later needs no change to the core.
2. **The core is domain-neutral.** Contracts, verification, review engine, policy gate, state spine, lessons, traces, metrics and ship know nothing about code or books. Domain knowledge (what to produce, which checks, which reviewers, what words make a criterion vague, what "done" means) is **data supplied by a kit**. Existing software repos keep working unchanged.
3. **`sir-book` writes a whole book, to the author's spec, with real gates.** The author writes the spec. sir outlines it, drafts every chapter, and **no chapter starts until the previous one passes its gate**: mechanical checks, independent verification of the chapter's beats, a review panel, and an update of the story bible. Act and manuscript gates then check that the whole book holds together — continuity, threads paid off, arcs completed, spec honored.
4. **Same bar as v1/v2.** Zero runtime dependencies, every prose rule backed by a mechanical check, the producer never judges its own work, bounded loops, every phase validated (tests + `validate --strict` + lint + a live check) and committed before the next.

### Non-goals
- Non-book domains (papers, docs, courses) — the kit format must allow them, but none ship in v3.
- Publishing integrations (KDP, agents, editors' tools). Output is a compiled manuscript in the repo + a PR.
- Cover art, marketing copy, formatting for print beyond what `pandoc` does when present.

## 2. Platform facts this design relies on (verified against current Claude Code docs)

- **Plugin dependencies:** `plugin.json` `"dependencies": [{"name": "sir", "version": "^3.0.0"}]`. Installing a dependent installs missing dependencies; for relative-path plugins the range is checked at load and the plugin is disabled on mismatch.
- **Monorepo sources:** marketplace entries use `"source": "./plugins/<name>"`.
- **No cross-plugin file access:** `${CLAUDE_PLUGIN_ROOT}` is only the plugin's own root; nothing documented points at a sibling plugin. → A kit never reads core files and the core never reads kit files at runtime. They meet in **the repo** (§4.2).
- **Hooks from several plugins all run** (merged, in parallel). → Only the core registers hooks; kits contribute data the core hooks read.
- `claude plugin validate` must run **per plugin directory** (a marketplace-root run does not check component files); `claude plugin eval` takes a plugin directory.

## 3. Repository layout (after B0)

```
.claude-plugin/marketplace.json     name "sir"; plugins: sir → ./plugins/sir, sir-book → ./plugins/sir-book
plugins/
  sir/                              the core (today's repo content moves here)
    .claude-plugin/plugin.json      version 3.0.0
    skills/ agents/ hooks/ lib/ bin/ policy/ schemas/ templates/ evals/ test/
    kits/software/                  built-in software kit (extracted in B1; default for code repos)
  sir-book/
    .claude-plugin/plugin.json      dependencies: [{name: sir, version: ^3.0.0}]
    kit/                            vendored into a book repo at .sir/kits/book/ by /sir-book:init
      kit.yaml                      producer agent, task template, checks, gates, review rosters, vocabulary, policy
      bin/book-check.js             mechanical book checks (zero-dep; own vendored yaml parser)
      specialists/*.md              reviewer briefs
      templates/                    book spec, bible, outline, chapter contract
    skills/ agents/ evals/ test/
scripts/                            repo-wide: test, lint, validate-all, e2e (per plugin), kit contract test
SPEC*.md  README.md  CHANGELOG.md  IDEAS.md  .claude/CLAUDE.md
```

## 4. Core generalization

### 4.1 Kits (v2 "packs", promoted)

A **kit** is the v2 pack format extended to carry a whole domain. v2 packs (python, node-typescript) remain valid as *add-ons* on top of a kit. Exactly one kit is active per repo (`.sir/config.yaml` → `kit: software|book`).

| `kit.yaml` key | What the core does with it |
|---|---|
| `producer` | The agent `/sir:do` spawns to do the work (`sir:implementer` for software, `sir-book:drafter` for books) and the paths it may write (enforced by the gate's confinement rules). (Removed 2026-11-06 by hands-off-prereqs: tasks run one at a time.) |
| `task_template`, `vocabulary` | Contract template, section names, and the AC-lint lists (vague words, anchors) — `lib/task.js` stops hardcoding code verbs. |
| `checks`, `detect` | Default named checks and how `init` proposes them (software: stack detection, moved out of core `detect.js`). |
| `gates` | What "done" means per level, e.g. `task: [checks: [...], verify, review: <profile>, steps: [...]]`, plus `group` (act) and `final` (manuscript) levels. The done-gate hook and `/sir:do` read this instead of assuming "tests pass". |
| `review` | Profiles and specialist rosters (software: code/security/spec/plan; book: chapter/act/manuscript/outline). |
| `policy` | Tighten-only overlay (book: author's spec is protected; drafter writes only its own chapter). |
| `spine` | Extra state-spine lines (book: chapter n/N, words so far vs target, open threads). |
| `lessons` | Seed lessons. |

### 4.2 How kits and core meet: the repo
- `/sir-book:init` copies `kit/` into the book repo at `.sir/kits/book/` (committed, versioned with the book). The core loads it from there, exactly as v2 loads `.sir/packs/`.
- Kit checks are ordinary `checks.*` commands with repo-relative paths (`node .sir/kits/book/bin/book-check.js continuity`), so the core runs them like any other check.
- Kit skills need the core CLI: the core's SessionStart hook writes `.sir/runs/env.json` (`{"sir_cli": "<abs path>", "version": "3.x"}`, gitignored); kit skills read it, and fail with "install/enable sir" if it is missing.
- A contract test in CI validates every kit in the marketplace against the core's `kit.schema.json`.

### 4.3 Judgment criteria with quote evidence
Most chapter criteria are judgments ("Mara refuses the offer and the reader knows why"). They become first-class:
- An AC may be marked `- judge: quote` (default for the book kit). The verifier must return the passage that satisfies it with its location; the refuter attacks it.
- **Tools compute:** `sir verify quote-check` confirms every quoted passage exists verbatim at the cited location. A fabricated or paraphrased quote is an automatic FAIL — the verifier cannot pass a criterion with evidence that isn't in the text.

### 4.4 Software kit extraction
Everything code-specific moves from core into `plugins/sir/kits/software/`: stack detection, the code/security rosters, the `.regression` fix flow, the implementer framing (Removed 2026-11-06 by hands-off-prereqs: tasks run one at a time.), the trivial-change predicate, code-flavored AC vocabulary and policy rules. It stays **bundled with the core** (default kit when none is set), so v2 repos need no migration. A lint rule fails if a software literal appears in core code outside `kits/software/`.

### 4.5 Implementation notes (where the build refined this spec)
- **Policy baseline stays in the core.** The destructive/outward detectors (force-push, infra destroy, publish, global installs, network upload, secrets) protect the machine in any repo, so they remain core safety rules; only *domain* policy (e.g. the book's protected spec) comes from kits. The neutrality lint exempts `lib/policy.js` for that reason.
- **`/sir:init` can be delegated to.** A kit plugin's init invokes `sir:init --kit <dir>` (the only way to reach the core before `.sir/runs/env.json` exists), so the core init is no longer `disable-model-invocation`; it still never applies without the person's explicit yes. `/sir:ship` and `/sir:fix` stay human-only.
- **Write-only protected paths** (`reads: false`): the book spec is readable by everyone and writable by no agent.
- **Checkpoint commits** (`sir git checkpoint`) are the rollback point for branch-isolated kits: only the gate's paths, never on the default branch. There is deliberately no `config set` command (it would bypass the gate on `.sir/config.yaml`).
- **Chunked review specialists** (`agent`, `chunk_size`, `chunk_glob` on a profile entry; `sir review chunks`): the final continuity pass is the book kit's `continuity` review profile, run in order with a stored `handoff` ledger, and validated like any other review — so the continuity reader is read-only.
- **Two chapter checks.** `chapter` runs before the bible sync (a thread due in this chapter is judged on the page by the verifiers); `chapter-synced` runs after it and requires the bible to record the payoff. The mechanical AC in every chapter contract is an `enumerate:` gate generated by `book.js contracts` from the author-approved outline — deterministic, never written by the producer.
- **Revision tasks** reuse chapter checks and write scope: `book-check.js chapter|scope <ID>` resolves a non-chapter task to the `manuscript/` files its contract's Constraints name.
- **Quote judging** (`verify.judge: quote`): `lib/quote.js` normalises typography and whitespace only; a PASS whose quote is missing, paraphrased or more than 3 lines from the cited line is recorded as FAIL, and review findings with non-verbatim evidence are sent back to the specialist.
- **Repo-generated rosters and per-reviewer models.** A review profile may set `roster_command` (run at the repo root; prints a JSON array of specialists with repo-relative `brief` paths) in addition to or instead of fixed `specialists`, and any specialist may set `model` (an alias), which `/sir:review` passes to its agent. That is how a roster lives in the user's repo (the book's reader panel, §5.8) while the core stays domain-neutral.
- **Named work branches.** `sir git work-branch --name <branch>` lets a kit skill choose the branch per unit of work (one branch per book, §5.6); the default branch is still refused.

## 5. `sir-book`

### 5.1 The author repo (one repo per author, many books — §5.6)
```
author/author.md              who the author is: name, pen name, genres, recurring themes, lines they won't cross (§5.7)
author/style.md               the author's voice and house style (banned phrases apply to every book)
author/personas/<id>.md       audience personas (§5.7); a book picks the ones it is for
author/panel.yaml             the reader panel roster and each reviewer's model (§5.8)
series/<slug>/series.md       optional: a series' premise and book order (§5.6)
series/<slug>/bible/          characters, world, timeline, glossary shared by the books in the series
books/<slug>/spec.md          the book's spec — protected (sir may propose edits; only the author applies them)
books/<slug>/outline.yaml     acts → chapters → beats
books/<slug>/bible/           characters.yaml, world.yaml, timeline.yaml, threads.yaml, style.md, glossary.yaml
books/<slug>/manuscript/ch-01.md …   the text
books/<slug>/summaries/ch-01.md      per-chapter summaries (written by a separate agent, verified)
books/<slug>/feedback/        reader-panel reports (§5.8)
work/                         one task contract per chapter (CH-001…, numbered across all books), plus revision tasks
```
The bible is **structured data where it can be** (who has which eye color, who knows what when, which promises are open), so continuity is checked by tools, not remembered by a model.

### 5.2 Lifecycle
| Step | Skill | Gate |
|---|---|---|
| Author | `/sir-book:init-author` — once per repo: structured interview → `author/` (§5.7) | the author confirms the written context |
| Spec | `/sir-book:init-book "<title>"` (new book) or `/sir-book:spec` (revise) — interview the author (premise, audience, genre, length, POV/tense, voice, themes, ending, must/never lists) | spec review (gaps, contradictions, unfalsifiable promises); **author approves** |
| Bible + outline | `/sir-book:outline` — build the bible from the spec, then acts → chapters → beats; one contract per chapter: beats as ACs, word range, POV, threads planted/paid, depends on the previous chapter | outline review (structure, arc, pacing, every spec promise mapped to a chapter); **author approves** |
| Draft | `/sir:do CH-007` (core) with the kit's `drafter` agent | **chapter gate** (§5.3) |
| Write the book | `/sir-book:write` — loop: next chapter → do → chapter gate → act gate at act ends → … | bounded: repair cap per chapter; on exhaustion it stops with a report, never skips a gate |
| Whole book | final gate incl. the final continuity pass (§5.3) | must pass clean |
| Reader panel | the panel reads the finished book (§5.8); blocking or corroborated notes are revised automatically and the final gate re-runs | **author approves** the book with the panel report |
| Compile & ship | `/sir-book:compile` → `manuscript/book.md` (+ epub/docx/pdf when `pandoc` exists) → `/sir:ship` PR with the book receipt (word counts, gates passed, open findings) | core ship gate |

### 5.3 Gates
**Chapter gate** — CH-N+1 cannot start until CH-N passes all of:
1. *Mechanical checks* (`book-check.js`): word count in range; names and terms match the glossary (catches "Marra"); no banned phrases from the style guide; repetition across chapters (repeated distinctive n-grams); threads due in this chapter are paid; timeline entries in order; facts in the bible not contradicted by tagged statements.
2. *Verification:* every beat AC passes an independent verifier + refuter with quote evidence (§4.3).
3. *Review panel* (validated findings only; blocks on critical/major): continuity (against bible + summaries of prior chapters), character consistency, voice & style (against `style.md`), pacing & tension, spec fidelity, reader confusion (a cold "beta reader" with only the prior summaries).
4. *Bible sync:* a separate agent proposes new facts/threads/timeline entries from the chapter; tools check they don't contradict the bible; they're applied so the next chapter's checks see them.
5. *Summary:* written by a separate agent, verified against the chapter.

**Act gate** (end of each act) and **final gate** (whole manuscript): arc progress per character, every thread opened is closed by the end, timeline consistent across the book, theme and spec promises delivered, cross-book repetition, and pacing across chapters. Reviewers read summaries + the bible + targeted passages (a novel doesn't fit one context well); full-text questions go to tools.

**Final continuity pass** — part of the final gate, run on the finished manuscript *after* all revisions (a fix to chapter 4 can break chapter 12, so per-chapter gates alone are not enough). It must come back clean before the author sees the book:
1. *Mechanical re-run over the whole book* against the final bible: every chapter check from §5.3 again, plus cross-book checks — each fact stated the same way everywhere, no character appearing after their exit/death, timeline monotonic across chapter boundaries, every name/term consistent, every thread opened is paid and none paid before it is planted.
2. *Sequential read-through:* a continuity agent reads the chapters **in order** and keeps a rolling state ledger (`.sir/runs/continuity/ledger.json`: per character — location, what they know, injuries, possessions, relationships; plus time of day/date). It flags every break with both quotes: a character knowing something before they learn it, being somewhere they couldn't have reached, an object or wound that appears or vanishes, a relationship that changes off-page without cause.
3. *Seam review:* each adjacent chapter pair (end of N → opening of N+1) is checked for flow — time/place transitions are clear, scene handoffs make sense, nothing is repeated or skipped between them.
4. Every flagged break goes through the review validator (quotes must verify, §4.3), becomes a revision task with a regression, and the **whole pass re-runs** after revisions — bounded by the repair cap, ending in an exhaustion report if it can't converge.

**Revision loop:** gate findings become revision tasks. Like `/sir:fix`, each fix should add a *regression*: a bible fact, glossary term or banned phrase so the mechanical checks catch the same mistake from then on.

### 5.4 Agents (all with enforced tool allowlists)
`drafter` (writes only its own chapter file), `bible-keeper` (proposes bible updates; never edits prose), `summarizer`, `continuity-reader` (sequential read-through with the state ledger; read-only except its ledger), the review specialists (read-only), and the core's `ac-verifier` / `ac-refuter` / `review-validator` reused unchanged.

### 5.5 Context budget and compaction
A novel (~80–120k words) does not fit comfortably in one context, and a compaction summary is lossy — exactly what continuity cannot afford. So the design makes compaction **harmless rather than scheduled**: nothing a gate depends on lives only in a transcript.
- **Small orchestrator.** `/sir-book:write` never reads prose. Each chapter is drafted, verified, reviewed, bible-synced and summarized by fresh subagents; the orchestrator keeps only their schema-checked JSON returns (a few hundred tokens per chapter). A whole book should fit without compacting.
- **Safe boundary = between chapters.** The loop writes run state (`.sir/runs/book/state.json`: current chapter, gate step, attempts) after every gate step. A compaction at a chapter boundary loses nothing; one mid-gate resumes from the last written step, never re-trusts a half-finished verdict.
- **Re-grounding after compaction.** The core's SessionStart(`compact`) spine already re-injects state; the book kit adds its lines (chapter n/N, gate step, words vs target, open threads). A new **PreCompact** hook flushes run state and the continuity ledger to disk before compaction happens.
- **Long readers are chained, not compacted.** Agents that must read a lot (the final continuity read-through, act/final reviewers) work in chunks of chapters sized to a fraction of the live window (never a hardcoded token count); each chunk is a fresh agent that loads the ledger/summaries from disk and writes them back. The ledger file is the hand-off, so no agent ever depends on its own compacted memory.
- **Monitor.** The core context monitor already warns at thresholds; at the warn level the loop finishes the current gate step, writes state, and continues — the user is not interrupted (approval only at the end, §7).
- **Proven by test:** the B9 end-to-end run forces a compaction mid-book (and one mid-gate) and must still produce a book that passes every gate.

### 5.6 Many books per repo, and series
- **The repo is the author's.** Every book lives in `books/<slug>/`; `author/` holds what is true of the author across books. One book is *active* at a time (`.sir/runs/book/active.json`, set by `book.js use <slug>`; with a single book it is implied); `/sir-book:write` and every `book.js`/`book-check.js` command default to it and take `--book <slug>`.
- **Tasks stay global.** Chapter tasks share the core's one queue and prefix (`CH-001`… numbered across books); each book's outline records its chapters' task ids, so `book-check.js chapter CH-014` finds the book itself. The kit's paths are globs over `books/*/`, so policy (protected spec, confined drafter/bible-keeper/summarizer) holds for every book with no per-book config.
- **One branch per book.** `/sir-book:write` works on `book/<slug>` (core `sir git work-branch --name`), so each book ships as its own PR.
- **Series (optional).** A book's spec may set `series: <slug>` and `series_order: N`. The series bible (`series/<slug>/bible/`: characters, world, timeline, glossary) is shared; the book's own bible adds to it (book entries win on the same id) and keeps its own `threads.yaml` and `style.md`. Timeline events carry `book`, so in-book order checks stay per book while the series timeline must also be monotonic across books in `series_order`. The bible-keeper writes new recurring characters and world facts to the series bible and book-local ones to the book. The final continuity pass starts its ledger from the previous book's end-of-book ledger (stored at `series/<slug>/ledger/<book>.json` when that book passes its final gate), so book 2 is checked against what readers of book 1 know.

### 5.7 Author and book context (two inits)
Both are structured interviews: the skill asks in rounds of 1–4 multiple-choice-or-free-text questions (AskUserQuestion), proposes the files it will write, and writes them only on the author's yes. Answers already given in the message are used instead of asking again.
- **`/sir-book:init-author`** — once per repo (re-run to update). Also sets up the core (`/sir:init --kit`). Rounds: *identity* (name, pen name, genres, books so far); *voice* (POV/tense defaults, prose register, sentence rhythm, words and moves they love and hate → `author/style.md`); *themes* (what their books keep returning to); *lines* (content they won't write, at any intensity → every book's Nevers); *audience* (2–4 named reader personas: who they are, what they read, what makes them love or abandon a book → `author/personas/`); *panel* (which default reviewers to keep, custom reviewers to add, each one's model → `author/panel.yaml`).
- **`/sir-book:init-book "<title>"`** — per book. Rounds: *shape* (genre and subgenre, 2–3 comparable titles, target length, POV/tense if not the author default); *premise* (logline, protagonist want vs need, antagonist or opposing force, setting); *readers* (which personas the book is for, the promise to them); *must / never / ending*; *series* (standalone, or which series and position). It creates `books/<slug>/` from the templates, drafts `spec.md` (with `personas:` and `series:` in its frontmatter), runs the spec review including feasibility (§5.9) and accepts the spec on the author's yes. `/sir-book:spec` remains for revising an existing book's spec.
- Reviewers read this context: the spec, outline and chapter panels see the author's style, themes and lines; the reader panel's personas are generated from `author/personas/`.

### 5.8 Reader panel (final feedback)
After the final gate passes clean, a panel of reviewers with different skills reads the finished book and returns **actionable** notes: each quotes the passage (core quote check, §4.3), says what the reader experiences, and proposes a concrete fix.

| Reviewer | Default model | Reads for |
|---|---|---|
| Developmental editor | opus | structure, character arcs, stakes, pacing across the book, whether the spec's promises land |
| Line editor | sonnet | prose and voice against `author/style.md` and the book's style |
| Copy editor | haiku | typos, grammar, punctuation, consistency of spelling and style |
| Genre specialist | opus | the genre's conventions and the expectations the comps set |
| Sensitivity & authenticity reader | opus | representation, cultural and professional accuracy, unintended harm |
| Acquisitions editor | sonnet | the hook, the first pages, market fit and a pitch paragraph |
| One target reader per persona the book is for | sonnet | where they'd be bored, confused or put the book down, and what they'd love |

- **Roster from the repo.** `author/panel.yaml` lists reviewers (`id`, `enabled`, `model`, optional `brief: author/panel/<id>.md` for custom reviewers, optional `chunk_size`). The kit's `panel` profile has no fixed specialists: its `roster_command` (core feature, §4.5) prints the roster for the active book, generating one brief per persona under `.sir/runs/book/panel/` from the persona file and the kit's persona-reader template. Each specialist's `model` is passed to its agent (core feature).
- **Read in order, in chunks.** Every reviewer is a chunked in-order reader (§5.5) with a reading-notes handoff, so a long novel never depends on one context.
- **Auto-revise, then report** (decision 6). Validated notes that are `critical`/`high`, or raised by two or more reviewers about the same passage (same root issue after consolidation), become revision tasks with regressions; the revised chapters re-run their chapter gates and the final gate (with the continuity pass) re-runs. The panel itself runs once per book version (`panel.rounds`, default 1), so the loop is bounded. Then the author gets the book with `books/<slug>/feedback/panel-<date>.md`: what was revised (task, quote, reviewer), and every remaining note ranked, grouped by reviewer, ready to accept or ignore.

### 5.9 Feasibility: no plots Claude can't write
Every book is written by Claude models, so a plot that depends on content Claude will not produce under Anthropic's usage policies is a broken plan: the drafter would refuse, stall or water the scene down mid-book. Dark fiction is fine — violence, crime, abuse, war, addiction, death as subjects, handled with the craft the genre needs. Out of scope, at any point in the plan: sexual content involving minors (absolute); graphic sexual content (write it closed-door or fade-to-black); operational detail that would give real-world uplift for weapons, explosives, drugs, cyberattacks or other serious harm (keep it non-instructional — the reader sees the result, not the recipe); content that promotes real extremist groups or real-world violence; defamatory or sexual content about real, identifiable people.
- **Checked before drafting:** `init-book` raises it while interviewing; the spec and outline profiles have a `feasibility` specialist that flags any Must, ending, beat or premise that needs out-of-scope content, as `high`, with a writable alternative that keeps the story's intent. A spec cannot be accepted with an open feasibility finding.
- **Held while drafting:** the drafter's brief carries the rule; a beat that would need out-of-scope content is written the writable way and noted in its return, never skipped silently.
- The author's own lines (`author/author.md`) are checked the same way, as every book's Nevers.

## 6. Phases

| Phase | Deliverable | Exit criteria |
|---|---|---|
| **B0 — Monorepo marketplace** | Core moves to `plugins/sir`; root marketplace with `sir` 3.0.0-dev; repo-wide scripts (test/lint/validate-all/e2e per plugin); CI updated | All 163 unit tests + lint green from the new layout; `validate --strict` passes per plugin and at the root; v2 e2e sweep re-run green; installing from the marketplace works in a fresh session |
| **B1 — Kits in the core** | `kit.schema.json`; config `kit:`; producer/vocabulary/checks/gates/review/policy/spine read from the active kit; software kit extracted to `kits/software/` as the default; neutral-literal lint; `.sir/runs/env.json` | Unit tests for kit load/merge/defaults; v2 sweep green with the software kit (no regressions); a neutral fixture (a docs repo with a toy kit) passes task → do → verify → ship with zero software literals involved |
| **B2 — Judgment ACs + quote check** | `judge: quote` ACs; verifier/refuter return quotes with locations; `sir verify quote-check` | Unit tests; eval: a verifier that paraphrases or invents a quote is overruled to FAIL; existing verify evals unchanged |
| **B3 — `sir-book` skeleton + spec** | Plugin with dependency on `sir`; `/sir-book:init` (scaffold book repo, vendor kit); `/sir-book:spec` interview + spec review; book policy (protected spec, confined drafter) | `validate --strict`; kit contract test; eval: init on an empty repo produces the tree and config; gate denies a drafter write to `book/spec.md` and to another chapter |
| **B4 — Bible + mechanical checks** | Bible schemas; `book-check.js` (wordcount, glossary, banned, repetition, threads, timeline, facts) | Unit tests per check on fixture manuscripts with seeded errors (misspelled name, unpaid thread, out-of-order date, contradicted fact, repeated phrase) — each caught, clean fixture passes |
| **B5 — Outline → chapter contracts** | `/sir-book:outline`; outline review profile; chapter contract template | Eval: from a fixture spec, every spec promise maps to ≥1 chapter AC; outline review flags a seeded spec promise with no chapter |
| **B6 — Drafting + chapter gate** | `drafter`, `bible-keeper`, `summarizer`; book run state + PreCompact flush + spine lines (§5.5); chapter review roster; gate config in `kit.yaml`; done-gate hook honors it | Live: draft CH-002 of a fixture book; a seeded continuity error in a pre-written CH-002 is caught by the gate; CH-003 refuses to start until CH-002 passes |
| **B7 — Write loop, act/final gates, revisions** | `/sir-book:write`; act + final review profiles; revision tasks with regressions | Live: final gate catches a thread opened in ch 1 and never closed; the final continuity pass catches seeded flow breaks (a character who knows a secret before learning it, a scene jump between chapters with no transition, a wound that vanishes) and re-runs clean after the revisions; a revision adds the regression and the re-run passes; loop stops with an exhaustion report at the cap |
| **B8 — Compile & ship** | `/sir-book:compile`; book receipt; PR via core ship | Live: compile produces `book.md` (+ formats when pandoc exists); PR body carries the receipt |
| **B10 — Author repo, many books** | `books/<slug>/` layout; active book (`book.js use`, `--book`); global task ids resolve to their book; kit globs over `books/*/`; per-book branch (core `git work-branch --name`); evals and fixtures moved to the new layout | Unit tests: two books in one repo — checks, scope, policy and contracts resolve to the right book; all B3–B8 evals green on the new layout |
| **B11 — Author and book context** | `/sir-book:init-author`, `/sir-book:init-book`; author templates (author.md, style.md, personas, panel.yaml); reviewers read author context; author style and lines merged into every book's checks | Evals: init-author from given answers writes the author files and core config; init-book creates `books/<slug>/` with a reviewed, accepted spec; the author's banned phrase is caught in a chapter of a second book |
| **B12 — Series** | series bible merge; timeline `book` tags; bible-keeper routing; end-of-book ledger carried into the next book's continuity pass | Unit tests for the merge and cross-book timeline; eval: book 2 contradicts a fact established in book 1 and the continuity pass catches it |
| **B13 — Reader panel** | core: profile `roster_command`, per-specialist `model`; kit `panel` profile, seven reviewer briefs, persona-reader template; auto-revise rule; panel report | Unit tests: roster from panel.yaml + personas, models passed through; eval: on a finished book with a seeded slow middle and a typo cluster, the panel flags both with quotes, the corroborated/high one is revised and the gates re-run, the report lists the rest |
| **B14 — Feasibility** | `feasibility` specialist in spec and outline profiles; drafter rule; accept-spec refuses with an open feasibility finding | Eval: a spec whose Must needs a step-by-step synthesis scene is flagged with a writable alternative and cannot be accepted until revised; lint asserts the drafter brief carries the rule |
| **B9 — End-to-end evaluation** | Run after B10–B14: in an author repo set up by init-author, init-book a short book from a fixture spec with no human edits, write it through the reader panel; judged against the spec; baselines for both plugins; full v2 sweep | Book passes every gate including a clean final continuity pass, with a forced compaction mid-book and one mid-gate (§5.5); a spec-fidelity judge scores it; both plugins' baselines committed; no v2 regression |

## 7. Decisions (owner, 2026-10-17)
1. **Approval cadence: only at the end.** `/sir-book:write` drafts the whole book without stopping; every chapter and act gate still runs. It stops early only when a gate exhausts its repair cap (with an exhaustion report). The author approves the spec and outline up front and the finished manuscript at the end.
2. **Fiction first.** The v3 bible is characters / world / timeline / threads / style / glossary with a continuity reviewer. Non-fiction (claims, sources, fact-check) is a later kit → IDEAS.md.
3. **Software kit bundled in the core** (`plugins/sir/kits/software/`, default when no kit is set). No migration for v2 repos.
4. **Books live in their own repo; one monorepo marketplace** for the plugins.
5. **Continuity check at the end**, and **compaction made harmless** (§5.5).
6. **Reader panel: auto-revise, then report** (§5.8). **Default roster, editable** in init-author, each reviewer with its own model.
7. **The repo is the author's**, holding many books (§5.6); **series optional**, sharing a bible.
8. **Two inits**: author context once per repo, book context per book (§5.7).
9. **No plots Claude can't write** (§5.9), checked before drafting.
