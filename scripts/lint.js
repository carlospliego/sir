#!/usr/bin/env node
'use strict';
// Self-lint for the sir plugin. Every guardrail written in prose should have a check;
// this is the check for the plugin's own files.
//
//   - skills/*/SKILL.md and agents/*.md frontmatter parses and uses known keys
//   - skill names match their directory; descriptions are present and within limits
//   - skills that write files with Claude's tools list Write and Edit in allowed-tools; CLI-only skills do not
//   - agents declare an explicit tools allowlist
//   - verifiers, refuters and review specialists keep the rule that they mutate code only in a $TMPDIR copy (B2)
//   - hooks/hooks.json references scripts that exist
//   - schemas/*.json parse and only use keywords lib/schema.js implements
//   - policy/*.yaml validates against schemas/policy.schema.json
//   - the one-plugin marketplace entry matches plugin.json and package.json
//   - agent and skill guidance never gives a `cd … &&` chain
//   - stack-agnostic: no stack literals outside lib/stack.js, review/ and packs/
//   - no other project's name, task ids or the owner's local paths in any tracked file (scripts/project-names.js)
//   - hygiene: no absolute user paths, no dated model ids, no BSD-only `sed -i ''`,
//     and every relative markdown link resolves

const fs = require('fs');
const path = require('path');
const fm = require('../lib/frontmatter');
const yaml = require('../lib/yaml');
const schema = require('../lib/schema');

const ROOT = path.resolve(__dirname, '..');
const problems = [];
const rel = (p) => path.relative(ROOT, p);
const report = (file, msg) => problems.push(`${rel(file)}: ${msg}`);

const SKILL_KEYS = new Set([
  'name', 'description', 'when_to_use', 'argument-hint', 'arguments', 'disable-model-invocation',
  'user-invocable', 'allowed-tools', 'disallowed-tools', 'model', 'effort', 'context', 'agent',
  'background', 'hooks', 'paths', 'shell', 'metadata', 'license', 'compatibility',
]);
const AGENT_KEYS = new Set([
  'name', 'description', 'tools', 'disallowedTools', 'model', 'maxTurns', 'effort', 'color',
  'background', 'isolation', 'memory', 'skills', 'omitClaudeMd',
]);
const MODEL_ALIASES = new Set(['inherit', 'sonnet', 'opus', 'haiku', 'fable']);

function walk(dir, pred = () => true) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (['node_modules', '.git', 'results', 'fixtures'].includes(e.name)) return [];
      return walk(p, pred);
    }
    return pred(p) ? [p] : [];
  });
}

function parseFrontmatter(file) {
  try {
    const r = fm.split(fs.readFileSync(file, 'utf8'));
    if (!r.data) report(file, 'missing YAML frontmatter');
    return r;
  } catch (e) {
    report(file, `frontmatter does not parse: ${e.message}`);
    return { data: null, body: '' };
  }
}

// Every skill is classified by how it writes files. A skill that writes with Claude's own Write/Edit tools
// must list both in allowed-tools, so its writes do not wait on the session's permission mode. A skill that writes only through
// the sir CLI must not list Edit; it lists Write exactly when it passes CLI input as files (its text, or a shared
// procedure it links other than conventions.md, says so). A new skill has to be added to one of the two sets.
const WRITES_WITH_TOOLS = new Set(['build', 'do', 'init', 'plan', 'retro', 'ship', 'spec', 'yolo']);
const WRITES_WITH_CLI = new Set(['fix', 'metrics', 'review', 'task', 'verify']);

function allowedTools(data) {
  const raw = data['allowed-tools'];
  const list = Array.isArray(raw) ? raw : String(raw || '').split(/,(?![^(]*\))/);
  return list.map((t) => String(t).trim()).filter(Boolean);
}

const INPUT_FILES = /\.sir\/runs\/input\/|with the Write tool/;
function writesInputFiles(file) {
  const text = fs.readFileSync(file, 'utf8');
  if (INPUT_FILES.test(text.replace(/^---\n[\s\S]*?\n---\n/, ''))) return true;
  for (const m of text.matchAll(/\.\.\/_shared\/([\w-]+\.md)/g)) {
    if (m[1] === 'conventions.md') continue;
    const shared = path.join(path.dirname(file), '..', '_shared', m[1]);
    if (fs.existsSync(shared) && INPUT_FILES.test(fs.readFileSync(shared, 'utf8'))) return true;
  }
  return false;
}

function lintSkillWrites(file, name, data) {
  const tools = allowedTools(data);
  const has = (t) => tools.some((x) => x === t || x.startsWith(`${t}(`));
  if (WRITES_WITH_TOOLS.has(name)) {
    for (const t of ['Write', 'Edit']) if (!has(t)) report(file, `writes files with Claude's tools, so allowed-tools must list ${t}`);
  } else if (WRITES_WITH_CLI.has(name)) {
    if (has('Edit')) report(file, 'writes only through the sir CLI, so allowed-tools must not list Edit');
    const input = writesInputFiles(file);
    if (input && !has('Write')) report(file, 'passes CLI input as files written with the Write tool, so allowed-tools must list Write');
    if (!input && has('Write')) report(file, 'writes only through the sir CLI and passes no input files, so allowed-tools must not list Write');
  } else {
    report(file, 'add this skill to WRITES_WITH_TOOLS or WRITES_WITH_CLI in scripts/lint.js');
  }
  // Skills run the CLI as `node "${CLAUDE_PLUGIN_ROOT}/bin/sir.js" …` (skills/_shared/conventions.md). The rule
  // must match that quoted form exactly: `Bash(node *sir.js *)` never did (a quote sits between sir.js and the
  // space), so every CLI call went to a permission prompt or the auto-mode classifier.
  for (const r of SIR_CLI_RULES) if (!tools.includes(r)) report(file, `allowed-tools must list ${r}`);
  for (const t of tools) if (/^Bash\(node \*sir\.js/.test(t)) report(file, `${t} does not match the quoted CLI path; use ${SIR_CLI_RULES.join(' and ')}`);
}
// Both forms: models often drop the quotes when the path has no spaces (seen in a live hands-off run).
const SIR_CLI_RULES = ['Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/sir.js" *)', 'Bash(node ${CLAUDE_PLUGIN_ROOT}/bin/sir.js *)'];

function lintSkills() {
  const dir = path.join(ROOT, 'skills');
  if (!fs.existsSync(dir)) return;
  for (const name of fs.readdirSync(dir)) {
    const sdir = path.join(dir, name);
    if (!fs.statSync(sdir).isDirectory() || name.startsWith('_')) continue;
    const file = path.join(sdir, 'SKILL.md');
    if (!fs.existsSync(file)) { report(sdir, 'skill directory has no SKILL.md'); continue; }
    const { data, body } = parseFrontmatter(file);
    if (!data) continue;
    for (const k of Object.keys(data)) if (!SKILL_KEYS.has(k)) report(file, `unknown frontmatter key "${k}"`);
    if (data.name !== name) report(file, `name "${data.name}" must equal directory name "${name}"`);
    if (typeof data.description !== 'string' || data.description.length < 40) report(file, 'description missing or shorter than 40 chars');
    else if (data.description.length + (data.when_to_use || '').length > 1536) report(file, 'description + when_to_use exceed 1536 chars');
    if (data.model && !MODEL_ALIASES.has(data.model)) report(file, `model must be an alias (${[...MODEL_ALIASES].join('|')})`);
    lintSkillWrites(file, name, data);
    const lines = body.split('\n').length;
    if (lines > 400) report(file, `SKILL.md body is ${lines} lines; move detail into sibling files (limit 400)`);
  }
}

// B2: agents that judge work may try a change only in a temp copy of the repository, never in it.
const COPY_ONLY_AGENTS = ['ac-verifier', 'ac-refuter', 'review-specialist'];
const COPY_RULE = 'Mutate code only in a copy under `$TMPDIR`.';

function lintAgents() {
  for (const file of walk(path.join(ROOT, 'agents'), (p) => p.endsWith('.md'))) {
    const { data } = parseFrontmatter(file);
    if (!data) continue;
    for (const k of Object.keys(data)) if (!AGENT_KEYS.has(k)) report(file, `unknown frontmatter key "${k}"`);
    const base = path.basename(file, '.md');
    if (data.name !== base) report(file, `name "${data.name}" must equal file name "${base}"`);
    if (String(data.name || '').includes(':')) report(file, 'agent names must not contain ":"');
    if (!data.description) report(file, 'missing description');
    if (!data.tools) report(file, 'agents must declare an explicit tools allowlist');
    if (data.model && !MODEL_ALIASES.has(data.model)) report(file, `model must be an alias (${[...MODEL_ALIASES].join('|')})`);
    if (COPY_ONLY_AGENTS.includes(base) && !fs.readFileSync(file, 'utf8').includes(COPY_RULE)) report(file, `must keep the rule "${COPY_RULE}" (docs/roadmap.md B2)`);
  }
}

function lintHooks() {
  const file = path.join(ROOT, 'hooks', 'hooks.json');
  if (!fs.existsSync(file)) return;
  let cfg;
  try { cfg = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { report(file, `invalid JSON: ${e.message}`); return; }
  for (const [event, groups] of Object.entries(cfg.hooks || {})) {
    for (const g of groups) {
      for (const h of g.hooks || []) {
        const m = /\$\{CLAUDE_PLUGIN_ROOT\}\/?([^"' ]+)/.exec(h.command || '');
        if (!m) { report(file, `${event}: hook command does not reference \${CLAUDE_PLUGIN_ROOT}`); continue; }
        const target = path.join(ROOT, m[1].replace(/^\//, ''));
        if (!fs.existsSync(target)) report(file, `${event}: hook script ${m[1]} does not exist`);
        if (!/"\$\{CLAUDE_PLUGIN_ROOT\}/.test(h.command)) report(file, `${event}: quote \${CLAUDE_PLUGIN_ROOT} in hook commands`);
      }
    }
  }
}

function lintSchemas() {
  for (const file of walk(schema.SCHEMA_DIR, (p) => p.endsWith('.json'))) {
    try {
      const s = JSON.parse(fs.readFileSync(file, 'utf8'));
      for (const p of schema.lintSchema(s)) report(file, p);
    } catch (e) { report(file, `invalid JSON: ${e.message}`); }
  }
}

function lintPolicy() {
  for (const file of walk(path.join(ROOT, 'policy'), (p) => p.endsWith('.yaml'))) {
    try {
      const doc = yaml.parse(fs.readFileSync(file, 'utf8'));
      for (const err of schema.check('policy', doc)) report(file, err);
    } catch (e) { report(file, e.message); }
  }
}

const SHIPPED = ['skills', 'agents', 'hooks', 'lib', 'bin', 'templates', 'policy', 'schemas', 'docs', 'packs', 'review', 'README.md'];
const SELF = path.join(ROOT, 'scripts', 'lint.js');

function lintHygiene() {
  const files = SHIPPED.flatMap((d) => {
    const p = path.join(ROOT, d);
    if (!fs.existsSync(p)) return [];
    return fs.statSync(p).isDirectory() ? walk(p, (f) => /\.(md|js|json|yaml|yml|sh|txt)$/.test(f)) : [p];
  });
  for (const file of files) {
    if (file === SELF) continue;
    const text = fs.readFileSync(file, 'utf8');
    text.split('\n').forEach((line, i) => {
      const at = `line ${i + 1}`;
      if (/(^|[\s"'`(=])\/(Users|home)\/[a-z]/.test(line)) report(file, `${at}: absolute user path`);
      if (/claude-(opus|sonnet|haiku|fable)-\d/.test(line)) report(file, `${at}: hardcoded model id; use an alias`);
      if (/sed -i ''/.test(line)) report(file, `${at}: BSD-only "sed -i ''"; use node or a portable form`);
    });
    if (file.endsWith('.md')) {
      const re = /\[[^\]]*\]\(([^)\s]+)\)/g;
      let m;
      const bodyNoCode = text.replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]*`/g, '');
      while ((m = re.exec(bodyNoCode))) {
        const href = m[1];
        if (/^(https?:|mailto:|#|\$\{)/.test(href)) continue;
        const target = path.resolve(path.dirname(file), href.split('#')[0]);
        if (!fs.existsSync(target)) report(file, `broken link ${href}`);
      }
    }
  }
}

function lintPacks() {
  const packs = require('../lib/packs');
  for (const d of fs.existsSync(packs.BUILTIN) ? fs.readdirSync(packs.BUILTIN) : []) {
    const dir = path.join(packs.BUILTIN, d);
    if (!fs.statSync(dir).isDirectory()) continue;
    try {
      const p = packs.readPack(dir);
      if (p.id !== d) report(path.join(dir, 'pack.yaml'), `id "${p.id}" must equal directory name "${d}"`);
    } catch (e) { report(path.join(dir, 'pack.yaml'), e.message); }
  }
}

// Stack-agnostic: stack literals live in lib/stack.js (detection), review/ and packs/. The policy
// engine is exempt: it recognises publish/global-install commands of every ecosystem.
const STACK_LITERAL = /\b(npm|npx|pnpm|yarn|pytest|jest|cargo|eslint|ruff|mypy|tsc|pyproject\.toml|package\.json|go\.mod|Gemfile|pom\.xml|node_modules|unit tests?)\b/i;
const NEUTRAL_EXEMPT = new Set(['lib/policy.js', 'lib/stack.js']);
// skills/_shared/conventions.md: one simple command per Bash call, no `cd … &&` chains (a compound `cd` asks
// for permission, and the gate judges every later segment from the guessed directory). Guidance may not give one.
const CD_CHAIN = /(^|[`\s(])cd\s+[^`\n;|]*?&&/;
const CD_CHAIN_RULE = /\b(no|never|not|avoid)\b[^.]*`cd/i;
function lintCdChains() {
  for (const d of ['skills', 'agents']) {
    for (const file of walk(path.join(ROOT, d), (f) => f.endsWith('.md'))) {
      fs.readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
        if (CD_CHAIN.test(line) && !CD_CHAIN_RULE.test(line)) report(file, `line ${i + 1}: guidance gives a \`cd … &&\` chain; use git -C <dir> or --cwd <dir> (skills/_shared/conventions.md)`);
      });
    }
  }
}

function lintNeutral() {
  for (const d of ['skills', 'agents', 'hooks', 'lib', 'bin', 'templates']) {
    for (const file of walk(path.join(ROOT, d), (f) => /\.(md|js|json|yaml)$/.test(f))) {
      if (NEUTRAL_EXEMPT.has(rel(file))) continue;
      fs.readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
        const m = STACK_LITERAL.exec(line);
        if (m) report(file, `line ${i + 1}: stack literal "${m[1]}" outside lib/stack.js; move it there or into a pack`);
      });
    }
  }
}

// The repo root is also its own one-plugin marketplace: the entry points at "./" with the manifest's name and version.
function lintMarketplace() {
  const f = path.join(ROOT, '.claude-plugin', 'marketplace.json');
  if (!fs.existsSync(f)) return;
  const read = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
  const m = read(f);
  const mf = read(path.join(ROOT, '.claude-plugin', 'plugin.json'));
  const e = (m.plugins || [])[0];
  if (!e || m.plugins.length !== 1 || e.source !== './') report(f, 'must list exactly one plugin, with source "./"');
  else if (e.name !== mf.name || e.version !== mf.version) report(f, `entry ${e.name}@${e.version} must match plugin.json ${mf.name}@${mf.version}`);
  const pkg = read(path.join(ROOT, 'package.json'));
  if (pkg.version !== mf.version) report(path.join(ROOT, 'package.json'), `version ${pkg.version} must match plugin.json ${mf.version}`);
}

lintSkills();
// Another project's name, task ids or the owner's local paths, in any tracked text file.
function lintProjectNames() {
  const { leaks } = require('./project-names');
  const tracked = require('child_process').execFileSync('git', ['ls-files', '-z'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1e8 }).split('\0').filter(Boolean);
  for (const f of tracked) {
    let text;
    try { text = fs.readFileSync(path.join(ROOT, f), 'utf8'); } catch { continue; }
    if (text.includes('\0')) continue;
    for (const l of leaks(text)) problems.push(`${f}:${l.line}:${l.column}: names another project or the owner's machine; use a neutral label ("project A")`);
  }
}

lintMarketplace();
lintPacks();
lintNeutral();
lintCdChains();
lintAgents();
lintHooks();
lintSchemas();
lintPolicy();
lintHygiene();
lintProjectNames();

if (problems.length) {
  console.error(`sir lint: ${problems.length} problem(s)`);
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}
console.log('sir lint: ok');
