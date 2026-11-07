#!/usr/bin/env node
'use strict';
// Render docs/policy-reference.md from policy/default-policy.yaml (the registry is the source of truth).
//   node scripts/gen-policy-docs.js          write the file
//   node scripts/gen-policy-docs.js --check  exit 1 if the file is out of date
const fs = require('fs');
const path = require('path');
const yaml = require('../lib/yaml');
const { SEVERITY, DEFAULT_POLICY } = require('../lib/policy');

const OUT = path.join(__dirname, '..', 'docs', 'policy-reference.md');
const p = yaml.parse(fs.readFileSync(DEFAULT_POLICY, 'utf8'));
const code = (s) => '`' + String(s).replace(/\|/g, '\\|').replace(/`/g, "'") + '`';

const lines = [
  '# sir policy reference',
  '',
  '<!-- GENERATED from policy/default-policy.yaml by scripts/gen-policy-docs.js — do not edit by hand. -->',
  '',
  'The permission gate (`hooks/bin/policy-gate.js`, a `PreToolUse` hook) splits every tool call into actions: each shell segment (including `$(…)`, `bash -c`, heredocs into a shell), each path written, each path read. Every action is matched against the rules below. The most severe class wins, and the class maps to a decision for the current mode. **The gate never returns "allow"**: it can only add `ask` or `deny` on top of Claude Code\'s own permission rules.',
  '',
  '- Kill switch (humans only): start Claude Code with `SIR_POLICY=off`.',
  '- Explain any call: `node <plugin>/bin/sir.js policy explain "<command>"` or `--tool Edit <path>`.',
  '- Decision log: `.sir/runs/policy-decisions.jsonl` (secrets redacted).',
  '- Read-only sir agents (`' + [...require('../lib/policy').READONLY_AGENTS].join('`, `') + '`) are denied any action that changes state, in every mode. The one exception is scratch output written strictly inside the OS temp directory (`os.tmpdir()`, `/tmp`, `/private/tmp`), outside the repository and its worktree, such as `npm test > /tmp/out.txt`; a destructive or protected command stays denied wherever its output goes.',
  '',
  '## Decisions by class',
  '',
  '| Class | enforce | warn (default) |',
  '|---|---|---|',
  ...SEVERITY.map((c) => `| ${c} | ${p.decisions.enforce[c]} | ${p.decisions.warn[c]} |`),
  '',
  `Unmatched shell commands default to **${p.default_class}**; unmatched writes inside the repo are local-write; unmatched reads are read.`,
  '',
  '## Rules',
  '',
];
for (const c of [...SEVERITY].reverse()) {
  const rules = p.rules.filter((r) => r.class === c);
  if (!rules.length) continue;
  lines.push(`### ${c}`, '');
  for (const r of rules) {
    lines.push(`#### \`${r.id}\``, '', r.reason + (r.unless ? ` _(does not apply when: ${r.unless})_` : ''), '');
    lines.push(`- Matches: ${r.examples.match.map(code).join(', ')}`);
    lines.push(`- Does not match: ${r.examples.no_match.map(code).join(', ')}`, '');
  }
}
lines.push('## MCP tool registry', '', 'First matching entry classifies an MCP tool (case-insensitive glob on the full name). Unlisted tools fall back to `mcp-write` (read verbs → read; anything else → outward). Repo entries are checked first and can only tighten.', '', '| Match | Class | Reason |', '|---|---|---|', ...(p.mcp_tools || []).map((e) => `| ${code(e.match)} | ${e.class} | ${e.reason || ''} |`), '');
lines.push('## Paths', '', '**Secret paths** (read and write denied):', '', p.secret_paths.map(code).join(', '), '', '**Exceptions** (treated as non-secret):', '', p.secret_path_exceptions.map(code).join(', '), '');
lines.push('**Scratch roots** (writes and recursive deletes here are local): ', '', p.scratch_roots.map(code).join(', '), '. Inside a repo only `.sir/runs/` is scratch.', '');
lines.push('## Repo overrides (`.sir/policy.yaml`)', '',
  '- `mode: warn | enforce` — new repos start in `warn`.',
  '- `protected_paths: [{ path, class, reason }]` — e.g. `{ path: "src/billing/**", class: shared-write }` asks before any write there.',
  '- `rules: [{ id, match | detector, class, reason }]` — `match` uses `Bash(<glob>)`, `Edit(<path glob>)`, `Write(...)`, `Read(...)`, or an MCP tool glob. Reusing a default rule id can only raise its class.',
  '- `allow_loosen: true` (set by a human) lets `override: true` rules lower a class and lets the file add scratch roots and secret exceptions.',
  '- The policy file itself is `protected`: the agent can read it but never write it.', '');
const text = lines.join('\n');

if (process.argv.includes('--check')) {
  const cur = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
  if (cur !== text) { console.error('docs/policy-reference.md is out of date: run node scripts/gen-policy-docs.js'); process.exit(1); }
  console.log('policy docs: up to date');
} else {
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, text);
  console.log(`wrote ${path.relative(process.cwd(), OUT)}`);
}
