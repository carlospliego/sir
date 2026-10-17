# SPEC v3 — sir marketplace: a domain-neutral core + `sir-book`

| Field | Value |
|---|---|
| Status | **Draft — decisions in §7; awaiting go-ahead to start B0** |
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
| `producer` | The agent `/sir:do` spawns to do the work (`sir:implementer` for software, `sir-book:drafter` for books) and the paths it may write (enforced by the gate's confinement rules). |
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
Everything code-specific moves from core into `plugins/sir/kits/software/`: stack detection, the code/security rosters, the `.regression` fix flow, the implementer framing, the trivial-change predicate, code-flavored AC vocabulary and policy rules. It stays **bundled with the core** (default kit when none is set), so v2 repos need no migration. A lint rule fails if a software literal appears in core code outside `kits/software/`.

### 4.5 Implementation notes (where the build refined this spec)
- **Policy baseline stays in the core.** The destructive/outward detectors (force-push, infra destroy, publish, global installs, network upload, secrets) protect the machine in any repo, so they remain core safety rules; only *domain* policy (e.g. the book's protected spec) comes from kits. The neutrality lint exempts `lib/policy.js` for that reason.
- **`/sir:init` can be delegated to.** A kit plugin's init invokes `sir:init --kit <dir>` (the only way to reach the core before `.sir/runs/env.json` exists), so the core init is no longer `disable-model-invocation`; it still never applies without the person's explicit yes. `/sir:ship` and `/sir:fix` stay human-only.
- **Write-only protected paths** (`reads: false`): the book spec is readable by everyone and writable by no agent.
- **Checkpoint commits** (`sir git checkpoint`) are the rollback point for branch-isolated kits: only the gate's paths, never on the default branch. There is deliberately no `config set` command (it would bypass the gate on `.sir/config.yaml`).
- **Chunked review specialists** (`agent`, `chunk_size`, `chunk_glob` on a profile entry; `sir review chunks`): the final continuity pass is the book kit's `continuity` review profile, run in order with a stored `handoff` ledger, and validated like any other review — so the continuity reader is read-only.
- **Two chapter checks.** `chapter` runs before the bible sync (a thread due in this chapter is judged on the page by the verifiers); `chapter-synced` runs after it and requires the bible to record the payoff. The mechanical AC in every chapter contract is an `enumerate:` gate generated by `book.js contracts` from the author-approved outline — deterministic, never written by the producer.
- **Revision tasks** reuse chapter checks and write scope: `book-check.js chapter|scope <ID>` resolves a non-chapter task to the `manuscript/` files its contract's Constraints name.
- **Quote judging** (`verify.judge: quote`): `lib/quote.js` normalises typography and whitespace only; a PASS whose quote is missing, paraphrased or more than 3 lines from the cited line is recorded as FAIL, and review findings with non-verbatim evidence are sent back to the specialist.

## 5. `sir-book`

### 5.1 The book repo
```
book/spec.md            the author's spec — protected (sir may propose edits; only the author applies them)
book/bible/             characters.yaml, world.yaml, timeline.yaml, threads.yaml, style.md, glossary.yaml
book/outline.md         acts → chapters → beats
manuscript/ch-01.md …   the text
book/summaries/ch-01.md per-chapter summaries (written by a separate agent, verified)
work/                   one task contract per chapter (CH-001…), plus revision tasks
```
The bible is **structured data where it can be** (who has which eye color, who knows what when, which promises are open), so continuity is checked by tools, not remembered by a model.

### 5.2 Lifecycle
| Step | Skill | Gate |
|---|---|---|
| Spec | `/sir-book:spec` — interview the author (premise, audience, genre, length, POV/tense, voice, themes, ending, must/never lists) | spec review (gaps, contradictions, unfalsifiable promises); **author approves** |
| Bible + outline | `/sir-book:outline` — build the bible from the spec, then acts → chapters → beats; one contract per chapter: beats as ACs, word range, POV, threads planted/paid, depends on the previous chapter | outline review (structure, arc, pacing, every spec promise mapped to a chapter); **author approves** |
| Draft | `/sir:do CH-007` (core) with the kit's `drafter` agent | **chapter gate** (§5.3) |
| Write the book | `/sir-book:write` — loop: next chapter → do → chapter gate → act gate at act ends → … | bounded: repair cap per chapter; on exhaustion it stops with a report, never skips a gate |
| Whole book | final gate incl. the final continuity pass (§5.3) | **author approves** |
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
| **B9 — End-to-end evaluation** | Write a short book (3 chapters, ~6k words) from a fixture spec with no human edits; judged against the spec; baselines for both plugins; full v2 sweep | Book passes every gate including a clean final continuity pass, with a forced compaction mid-book and one mid-gate (§5.5); a spec-fidelity judge scores it; both plugins' baselines committed; no v2 regression |

## 7. Decisions (owner, 2026-10-17)
1. **Approval cadence: only at the end.** `/sir-book:write` drafts the whole book without stopping; every chapter and act gate still runs. It stops early only when a gate exhausts its repair cap (with an exhaustion report). The author approves the spec and outline up front and the finished manuscript at the end.
2. **Fiction first.** The v3 bible is characters / world / timeline / threads / style / glossary with a continuity reviewer. Non-fiction (claims, sources, fact-check) is a later kit → IDEAS.md.
3. **Software kit bundled in the core** (`plugins/sir/kits/software/`, default when no kit is set). No migration for v2 repos.
