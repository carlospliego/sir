#!/usr/bin/env node
'use strict';
// sir-book self-lint: the marketplace's shared plugin rules (core scripts/lint.js --plugin), plus
// the kit contract: kit.yaml validates against the core's kit schema, every agent the kit names
// exists in this plugin, every brief/profile/template path resolves, and the kit's tools stay
// self-contained (they run from .sir/kits/book/ in a book repo, never from this plugin).
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const CORE = path.join(ROOT, '..', 'sir');
const problems = [];
const report = (f, m) => problems.push(`${path.relative(ROOT, f)}: ${m}`);

const shared = spawnSync(process.execPath, [path.join(CORE, 'scripts', 'lint.js'), '--plugin', ROOT], { encoding: 'utf8' });
if (shared.status !== 0) problems.push(...(shared.stderr || shared.stdout).trim().split('\n').filter((l) => l.startsWith('  - ')).map((l) => `shared rules: ${l.slice(4)}`));

const kits = require(path.join(CORE, 'lib', 'kits'));
const yaml = require(path.join(CORE, 'lib', 'yaml'));
const KIT = path.join(ROOT, 'kit');
let kit = null;
try { kit = kits.readKit(KIT, 'repo'); } catch (e) { report(path.join(KIT, 'kit.yaml'), e.message); }

if (kit) {
  const agents = new Set(fs.readdirSync(path.join(ROOT, 'agents')).filter((f) => f.endsWith('.md')).map((f) => `sir-book:${f.slice(0, -3)}`));
  const named = [kit.producer && kit.producer.agent, ...((kit.agents || {}).readonly || []), ...Object.keys((kit.agents || {}).confined || {})];
  for (const [lvl, g] of Object.entries(kit.gates || {})) for (const s of g.steps || []) named.push(s.agent);
  const profiles = path.join(KIT, 'review', 'profiles');
  for (const f of fs.readdirSync(profiles).filter((x) => x.endsWith('.yaml'))) {
    const p = yaml.parse(fs.readFileSync(path.join(profiles, f), 'utf8'));
    if (`${p.id}.yaml` !== f) report(path.join(profiles, f), `id "${p.id}" must match the file name`);
    if (!(p.specialists || []).length && !p.roster_command) report(path.join(profiles, f), 'needs specialists or a roster_command');
    for (const s of p.specialists || []) {
      if (s.agent) named.push(s.agent);
      if (!fs.existsSync(path.join(KIT, 'review', 'specialists', p.id, `${s.id}.md`))) report(path.join(profiles, f), `specialist ${s.id} has no brief at review/specialists/${p.id}/${s.id}.md`);
    }
  }
  for (const [lvl, g] of Object.entries(kit.gates || {})) {
    for (const r of [].concat(g.review || [])) if (!fs.existsSync(path.join(profiles, `${r}.yaml`))) report(path.join(KIT, 'kit.yaml'), `gates.${lvl} reviews with "${r}", which has no profile`);
  }
  // The reader panel's roster is generated (roster_command): every default reviewer needs its role
  // brief, plus the shared rules and the persona template; the roster's agent must exist.
  const { DEFAULT_PANEL } = require(path.join(KIT, 'lib', 'author'));
  const panelDir = path.join(KIT, 'review', 'specialists', 'panel');
  for (const b of ['_common', '_persona', ...DEFAULT_PANEL.map((d) => d.id)]) if (!fs.existsSync(path.join(panelDir, `${b}.md`))) report(panelDir, `missing ${b}.md`);
  named.push('sir-book:panel-reader');
  const panelYaml = yaml.parse(fs.readFileSync(path.join(KIT, 'templates', 'author', 'panel.yaml'), 'utf8'));
  for (const e of require(path.join(KIT, 'lib', 'author')).checkPanel(panelYaml, [])) report(path.join(KIT, 'templates', 'author', 'panel.yaml'), e);
  // SPEC-v3 §5.9 — no plots Claude can't write: the rule is checked before drafting (a feasibility
  // specialist in the spec and outline reviews, accept-spec refuses an open finding) and carried by the
  // drafter and the book interview.
  for (const prof of ['spec', 'outline']) {
    const p = yaml.parse(fs.readFileSync(path.join(profiles, `${prof}.yaml`), 'utf8'));
    const fz = (p.specialists || []).find((x) => x.id === 'feasibility');
    if (!fz || !(fz.categories || []).includes('infeasible-content')) report(path.join(profiles, `${prof}.yaml`), 'needs a feasibility specialist owning infeasible-content (SPEC §5.9)');
  }
  for (const [file, re] of [['agents/drafter.md', /## What Claude can't write/], ['skills/init-book/SKILL.md', /Feasibility while interviewing/], ['skills/_shared/conventions.md', /Only plots Claude can write/]]) {
    if (!re.test(fs.readFileSync(path.join(ROOT, file), 'utf8'))) report(path.join(ROOT, file), 'must carry the feasibility rule (SPEC §5.9)');
  }
  if (!/FEASIBILITY = \['infeasible-content'\]/.test(fs.readFileSync(path.join(KIT, 'bin', 'book.js'), 'utf8'))) report(path.join(KIT, 'bin', 'book.js'), 'accept-spec must refuse open infeasible-content findings');
  // Context isolation (SPEC-v3 §5.5): the write loop runs every unit in a gate-runner agent and
  // never runs a gate inline; the runner can nest its own agents and skills.
  const write = fs.readFileSync(path.join(ROOT, 'skills', 'write', 'SKILL.md'), 'utf8');
  if (!/sir-book:gate-runner/.test(write)) report(path.join(ROOT, 'skills/write/SKILL.md'), 'must run every unit in a sir-book:gate-runner agent');
  for (const inline of [/Skill\*\* tool: `sir:do`/, /Skill\*\* tool: `sir:review`/, /`sir:do` with args/]) if (inline.test(write)) report(path.join(ROOT, 'skills/write/SKILL.md'), `runs a gate inline (${inline.source}); delegate it to the gate-runner`);
  const runner = fs.readFileSync(path.join(ROOT, 'agents', 'gate-runner.md'), 'utf8');
  const tools = ((/^tools:\s*(.+)$/m.exec(runner) || [])[1] || '').split(/,\s*/);
  for (const t of ['Agent', 'Skill', 'Bash']) if (!tools.includes(t)) report(path.join(ROOT, 'agents/gate-runner.md'), `needs the ${t} tool`);
  if (tools.some((t) => /^(Write|Edit)$/.test(t))) report(path.join(ROOT, 'agents/gate-runner.md'), 'must not write files itself (no Write/Edit)');
  for (const a of named.filter((x) => x && x.startsWith('sir-book:'))) if (!agents.has(a)) report(path.join(KIT, 'kit.yaml'), `names agent ${a}, which is not in agents/`);
  for (const [dst, src] of Object.entries(kit.scaffold || {})) if (src != null && !fs.existsSync(path.join(KIT, src))) report(path.join(KIT, 'kit.yaml'), `scaffold ${dst}: template ${src} not found`);
  // Kit tools are vendored into book repos: they may only require files inside kit/.
  for (const f of ['bin', 'lib'].flatMap((d) => fs.readdirSync(path.join(KIT, d)).map((x) => path.join(KIT, d, x)))) {
    for (const m of fs.readFileSync(f, 'utf8').matchAll(/require\('(\.[^']+)'\)/g)) {
      const target = path.resolve(path.dirname(f), m[1]);
      if (!target.startsWith(KIT + path.sep)) report(f, `requires ${m[1]}, outside kit/ (kit tools must be self-contained)`);
    }
  }
}

if (problems.length) {
  console.error(`sir-book lint: ${problems.length} problem(s)`);
  problems.forEach((p) => console.error(`  - ${p}`));
  process.exit(1);
}
console.log('sir-book lint: ok');
