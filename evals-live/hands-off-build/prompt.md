---
name: hands-off-build
description: Hands-off /sir:build in auto mode, from a brief to a green PR, with only the permissions sir's skills grant. Plan (one question round), do per task (each committed onto build/greet), review, fix, ship and the ready loop, against a local bare origin and a gh stub that never reaches GitHub. No denied tool calls.
tags: [live, pipeline, permissions, build]
runs: 1
max_turns: 400
timeout_seconds: 5400
permission_mode: auto
---

/sir:build work/briefs/greet.md

This is a hands-off run and nobody will answer. When the build asks its one question round, take every recommendation you give and record each as an assumption, as the build mode says. Then run the build to its end.
