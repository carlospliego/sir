# Exhaustion report

When an AC still fails after the repair cap (`verify.repair_cap` in `.sir/config.yaml`, default 3), stop. Do not try again. Set the run state to blocked and report in exactly this shape:

```
**<ID> — blocked on AC<n> after <k> attempts**
AC<n> requires: <the AC text>
Attempts:
  1. <what was changed> → <how it still failed (evidence, file:line)>
  2. ...
Underspecified: yes|no — <why>
Proposed AC rewording (if underspecified): <text>
Root cause: enumeration_undercovers | enumeration_overmatches | fix_reintroduces | fix_incomplete | environment_error | unfalsifiable | other:<short>
Next options: (a) reword the AC, (b) give a hint, (c) split the task, (d) stop here
```

Then `sir task state <ID> --json '{"step": "blocked", "note": "AC<n> exhausted"}'`, release the lease (`sir task release <ID> --session ${CLAUDE_SESSION_ID}`), and ask the user which option to take.
