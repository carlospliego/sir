# Todo

Index of tasks. Each entry links to its contract in `tasks/`. Managed by `/sir:task`; do not renumber.

## Open

- [ ] `SIR-008` — sir ship ready: robust --wait, strict flags, bounded log fetching → [SIR-008.md](tasks/SIR-008.md)
- [ ] `SIR-009` — ship commit --paths: literal paths only, no-op when unchanged → [SIR-009.md](tasks/SIR-009.md)
- [ ] `SIR-010` — Check baselines: correct verdicts, shared base worktree, documented setup → [SIR-010.md](tasks/SIR-010.md)
- [ ] `SIR-011` — Gate and hooks: keep payloads on timeout, one decision-log writer, docs → [SIR-011.md](tasks/SIR-011.md)
- [ ] `SIR-012` — One GitHub client, one repair procedure, accurate SPEC and CHANGELOG → [SIR-012.md](tasks/SIR-012.md)
- [ ] `SIR-013` — Done-gate lets a stop through while the task's own agents are running → [SIR-013.md](tasks/SIR-013.md)
- [ ] `SIR-014` — Read-only agents may write scratch files in the OS temp directory → [SIR-014.md](tasks/SIR-014.md)

## Done

- [x] `SIR-006` — Receipt keeps pre_existing on check entries (lib/receipt.js drops it) → [SIR-006.md](done/SIR-006.md)
- [x] `SIR-007` — Fix the review mediums in ship ready and the baseline → [SIR-007.md](done/SIR-007.md)
- [x] `SIR-005` — Remove multi-task /sir:do and the implementer agent → [SIR-005.md](done/SIR-005.md)
- [x] `SIR-004` — sir ship ready, and /sir:ship waits for green CI and repairs it → [SIR-004.md](done/SIR-004.md)
- [x] `SIR-003` — Mark check failures that already fail at the base commit → [SIR-003.md](done/SIR-003.md)
- [x] `SIR-002` — Parser stress cases for wrapped destructive commands → [SIR-002.md](done/SIR-002.md)
- [x] `SIR-001` — Gate fails closed on pre-tool errors → [SIR-001.md](done/SIR-001.md)
