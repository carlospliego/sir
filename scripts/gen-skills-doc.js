#!/usr/bin/env node
'use strict';
// Render docs/skills.md from skills/*/SKILL.md (GAPS.md G18): for each skill, what it may use and do before you run
// it: its allowed tools, its sections, the agents it starts, the other skills it hands off to and the sir commands
// it runs, counting the shared references it links to.
//   node scripts/gen-skills-doc.js          write the file
//   node scripts/gen-skills-doc.js --check  exit 1 if the file is out of date
const fs = require('fs');
const path = require('path');
const fm = require('../lib/frontmatter');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'docs', 'skills.md');
const SKILLS = fs.readdirSync(path.join(ROOT, 'skills')).filter((d) => !d.startsWith('_') && fs.existsSync(path.join(ROOT, 'skills', d, 'SKILL.md'))).sort();
const AGENTS = fs.readdirSync(path.join(ROOT, 'agents')).filter((f) => f.endsWith('.md')).map((f) => f.slice(0, -3)).sort();
// Every command the CLI registers (`cmd('task begin', …)`), longest first so `task begin` wins over `task`.
const COMMANDS = fs.readdirSync(path.join(ROOT, 'bin', 'commands')).flatMap((f) => [...fs.readFileSync(path.join(ROOT, 'bin', 'commands', f), 'utf8').matchAll(/\bcmd\('([a-z][a-z -]*)'/g)].map((m) => m[1]))
  .sort((a, b) => b.length - a.length);

// A skill's text plus every skills/_shared file it links to, followed once.
function text(skill) {
  const seen = new Set();
  const read = (file) => {
    if (seen.has(file) || !fs.existsSync(file)) return '';
    seen.add(file);
    const s = fs.readFileSync(file, 'utf8');
    const links = [...s.matchAll(/\]\(((?:\.\.\/)?_shared\/[^)#\s]+\.md|\.\.\/_shared\/[^)#\s]+\.md)\)/g)].map((m) => path.resolve(path.dirname(file), m[1]));
    return [s, ...links.map(read)].join('\n');
  };
  return read(path.join(ROOT, 'skills', skill, 'SKILL.md'));
}

function describe(skill) {
  const own = fs.readFileSync(path.join(ROOT, 'skills', skill, 'SKILL.md'), 'utf8');
  const { data: d0, body } = fm.split(own);
  const data = d0 || {};
  const all = text(skill);
  const sections = [...body.matchAll(/^##+ (.+)$/gm)].map((m) => m[1].trim());
  const agents = AGENTS.filter((a) => new RegExp(`\\bsir:${a}\\b`).test(all));
  const skills = SKILLS.filter((s) => s !== skill && new RegExp(`/sir:${s}\\b`).test(all));
  const used = new Set();
  for (const m of all.matchAll(/\bsir ([a-z][a-z -]*)/g)) {
    const c = COMMANDS.find((k) => m[1] === k || m[1].startsWith(`${k} `));
    if (c) used.add(c);
  }
  const tools = String(data['allowed-tools'] || '').split(/,\s*(?![^(]*\))/).map((t) => t.trim()).filter(Boolean);
  return { skill, description: String(data.description || '').split(/(?<=\.)\s/)[0], tools, sections, agents, skills, commands: [...used].sort() };
}

function render() {
  const code = (s) => '`' + String(s).replace(/`/g, "'") + '`';
  const lines = [
    '# sir skills reference',
    '',
    '<!-- GENERATED from skills/*/SKILL.md by scripts/gen-skills-doc.js — do not edit by hand. -->',
    '',
    'What each skill may use and do, before you run it: the tools it is allowed, its sections, the agents it starts, the skills it hands off to and the `sir` commands it runs (including the shared references it links to). Agents declare their own tool allowlists in `agents/*.md`; the policy gate judges every call either way (docs/policy-reference.md).',
    '',
  ];
  for (const d of SKILLS.map(describe)) {
    lines.push(`## /sir:${d.skill}`, '', d.description, '');
    lines.push(`- **Allowed tools:** ${d.tools.length ? d.tools.map(code).join(', ') : 'none declared'}`);
    lines.push(`- **Agents:** ${d.agents.length ? d.agents.map((a) => code(`sir:${a}`)).join(', ') : 'none'}`);
    lines.push(`- **Hands off to:** ${d.skills.length ? d.skills.map((s) => code(`/sir:${s}`)).join(', ') : 'none'}`);
    lines.push(`- **sir commands:** ${d.commands.length ? d.commands.map(code).join(', ') : 'none'}`);
    lines.push(`- **Sections:** ${d.sections.length ? d.sections.join(' · ') : 'none'}`, '');
  }
  return lines.join('\n');
}

if (require.main === module) {
  const want = render();
  if (process.argv.includes('--check')) {
    const have = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
    if (have !== want) { console.error('skills docs: out of date; run node scripts/gen-skills-doc.js'); process.exit(1); }
    console.log('skills docs: up to date');
  } else fs.writeFileSync(OUT, want);
}
module.exports = { render, describe };
