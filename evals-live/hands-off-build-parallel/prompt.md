---
name: hands-off-build-parallel
description: Hands-off /sir:build with build.parallel 3 in auto mode, from a brief with three independent tasks and one that depends on two of them to a green PR. The independent tasks run as one batch of sir:implementer agents, each verified and integrated onto build/calc in dependency order. Local bare origin and gh stub, as in hands-off-build. Costs tokens; not part of pr-check.
tags: [live, pipeline, permissions, build, parallel]
runs: 1
max_turns: 500
timeout_seconds: 5400
permission_mode: auto
---

/sir:build work/briefs/calc.md

This is a hands-off run and nobody will answer. When the build asks its one question round, take every recommendation you give and record each as an assumption, as the build mode says. Then run the build to its end.
