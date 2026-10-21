# sir marketplace

A Claude Code marketplace for **sir**, a harness that turns a spec into verified, reviewed, shipped work, with independent judges and hard gates instead of trust.

| Plugin | What it is |
|---|---|
| [`sir`](plugins/sir) | The core harness. Domain-neutral: task contracts, independent verification, policy gate, review engine, state that survives compaction, traces and metrics, gated shipping. Bundles the software kit. |

## Install

```
/plugin marketplace add carlospliego/sir
/plugin install sir@sir            # code repos
```

## Develop

```
npm run lint && npm test     # every plugin
npm run validate             # claude plugin validate --strict, marketplace + each plugin
```

Design: [SPEC.md](SPEC.md) (v1), [SPEC-v2.md](SPEC-v2.md), [SPEC-v3.md](SPEC-v3.md). Ideas deferred: [IDEAS.md](IDEAS.md). Contributor rules: [.claude/CLAUDE.md](.claude/CLAUDE.md).
