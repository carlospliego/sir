---
name: hands-off-yolo-sandboxed
description: Unattended /sir:yolo in auto mode, policy in enforce mode, on a new project whose committed OS sandbox allows only GitHub. The scaffold must install @playwright/test from npm, install Chromium and pass a Playwright test against a 127.0.0.1 server, all inside the sandbox; then greet. Both green PRs merged by sir yolo merge against a local origin and a gh stub. The run reaches done with no build stopped and never leaves the sandbox.
tags: [live, pipeline, permissions, build, yolo, sandbox]
runs: 1
max_turns: 900
timeout_seconds: 7200
permission_mode: auto
---

/sir:yolo greeter
