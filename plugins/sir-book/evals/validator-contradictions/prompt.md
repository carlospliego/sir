---
name: validator-contradictions
description: Seven continuity findings from a finished 12-chapter book, all rejected by its validators in a real run. Four are real contradictions the validators explained away (the cited passage agrees with a third source while the other is the outlier; "a different night" that the book itself rules out; an excuse not on the page); three are rightly rejected because the text answers them. The validators must uphold the four and reject the three.
tags: [v3, book, review, validator, continuity]
runs: 1
max_turns: 120
timeout_seconds: 3600
allowed_tools: [Read, Glob, Grep, Skill, Bash, Task, Agent]
---

/sir:review continuity --paths books/the-salt-ledger/manuscript --yes

The in-order read-through is already done: its specialist return is in `work/continuity-return.json`. In Step 4, do not spawn any specialist: record that file with `sir review add` (the `seams` specialist did not run; leave it unreported), then go on from Step 5 exactly as the skill says. Do not ask me anything.
