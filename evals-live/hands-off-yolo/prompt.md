---
name: hands-off-yolo
description: Unattended /sir:yolo in auto mode with the policy in enforce mode, on a new project's repo with a planned two-feature initiative (scaffold, then greet). Each feature is built by /sir:build from its brief with no question round, its green PR merged by sir yolo merge, and init re-run after the scaffold, against a local bare origin and a gh stub that merges there and never reaches GitHub. No denied tool calls and no gate ask for sir's PR and merge calls.
tags: [live, pipeline, permissions, build, yolo]
runs: 1
max_turns: 900
timeout_seconds: 7200
permission_mode: auto
---

/sir:yolo greeter
