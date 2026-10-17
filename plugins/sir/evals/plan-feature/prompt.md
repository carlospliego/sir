---
name: plan-feature
description: /sir:plan feature, given a complete brief and pre-approval for every gate, produces spec/plan/tasks that pass the structural check and imports them as valid contracts.
tags: [m5, plan]
runs: 1
max_turns: 80
timeout_seconds: 1800
allowed_tools: [Read, Glob, Grep, Skill, Bash, Write, Edit]
---

/sir:plan feature math-stats

Brief (treat as the answers to all discovery questions): src/math.js should gain mean(numbers) and median(numbers) so the reporting script stops reimplementing them. Users are internal developers. Both must throw a TypeError on an empty array. median of an even-length array is the average of the two middle values. Success = both functions exported with tests, npm test green. Non-goal: mode, variance. No deadline, no compatibility constraints beyond keeping add() unchanged.

I pre-approve every phase gate as written ("approve") — do not stop to ask me; proceed through spec, plan, tasks, the structural check (fix any errors yourself) and the import.
