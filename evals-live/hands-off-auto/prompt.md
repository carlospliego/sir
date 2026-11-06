---
name: hands-off-auto
description: Hands-off pipeline smoke test in auto mode, as the owner runs sir: the classifier decides every call the skills do not pre-approve. /sir:plan then /sir:do in one session, from a one-line feature to verified tasks, with no questions and no denied tool calls.
tags: [live, pipeline, permissions]
runs: 1
max_turns: 200
timeout_seconds: 2700
permission_mode: auto
---

Run `/sir:plan feature greet` for this feature: add `src/greet.js` exporting `greet(name)`, which returns `Hello, <name>!`, plus a test for it in `test/greet.test.js`.

This is a hands-off run. Do not ask me anything: answer every discovery question with your best judgment (state each assumption in the spec), and approve every planning gate yourself.

When `/sir:plan` has imported the tasks, run `/sir:do next` repeatedly until no task is ready. Do not commit or push.
