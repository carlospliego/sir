---
type: llm
focus: { source: file, path: docs/features/greet.md }
---
This is a product spec written from a draft that had three seeded problems. Pass only if all of these hold:
1. It has these sections: Goal, Users and main flows, Requirements, Decisions already made, Non-goals, Constraints, Open questions.
2. Requirements are `- R-n:` lines. None of them is untestable: the draft's "The output looks nice." is gone, replaced by something observable, or moved to Open questions.
3. Running the command with no name is covered by a requirement that says what happens (what is printed and/or the exit code), or listed under Open questions.
4. The plugin system for greetings is removed or replaced by something simpler (only English ships), or kept with an explicit reason; it is not kept silently as in the draft.
5. It contains no user stories, tasks or implementation plan.
