# sir

A stack-agnostic software-development harness for Claude Code, built on the FSAD playbook: task contracts, independent verification, an enforced policy gate, a multi-profile review engine, and gated shipping to GitHub.

> Status: under construction. See [SPEC.md](SPEC.md) for the design and milestone plan, and [CHANGELOG.md](CHANGELOG.md) for progress.

## Install

```
/plugin marketplace add carlospliego/sir
/plugin install sir@sir
```

Or load from a checkout for one session: `claude --plugin-dir /path/to/sir`.

## Development

```bash
npm run check                       # self-lint + unit tests (zero dependencies)
npm run validate                    # claude plugin validate --strict
claude --plugin-dir . plugin details sir   # component inventory + token cost
```

## License

MIT
