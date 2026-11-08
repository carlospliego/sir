---
name: spec-draft
description: /sir:spec from a complete feature draft in auto mode, with nobody answering. It shapes the idea first (restates it, challenges the scope, proposes approaches and takes its recommendation). The spec lands at docs/features/greet.md, passes sir spec check, gets the independent /sir:review spec pass, and fixes the three seeded problems (an untestable requirement, a missing no-name case, a plugin system for one language). Nothing is committed and no tool call is denied.
tags: [live, spec]
runs: 1
max_turns: 200
timeout_seconds: 2700
permission_mode: auto
---

/sir:spec notes/greet-draft.md

Nobody will answer questions in this run. Name the spec `greet`. Take every recommendation you give, and when the spec is ready, treat it as approved. When asked whether to plan it now, the answer is no.
