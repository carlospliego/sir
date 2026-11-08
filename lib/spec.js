'use strict';
// The product spec /sir:spec writes: docs/<name>.md (a new project) or docs/features/<name>.md (a feature).
// It says what and why; /sir:plan and /sir:build turn it into stories, tasks and code.
const fs = require('fs');
const path = require('path');
const { criterionIssue, PLACEHOLDER } = require('./task');
const { SLUG_RE } = require('./plan');

const TEMPLATE = path.join(__dirname, '..', 'templates', 'product-spec.md');
const SECTIONS = ['Goal', 'Users and main flows', 'Requirements', 'Decisions already made', 'Non-goals', 'Constraints', 'Open questions'];
const REQ = /^\s*[-*]\s+(?:\*\*)?(R-\d+)(?::\*\*|\*\*:|:)\s*(.*)$/;
const NONE = /^(none|n\/a|-)\.?$/i;

function titleOf(slug) { return slug.split('-').map((w) => w[0].toUpperCase() + w.slice(1)).join(' '); }
const posix = (p) => p.split(path.sep).join('/');

function scaffold(root, name, { feature = false } = {}) {
  if (!SLUG_RE.test(String(name))) throw new Error(`name must be lowercase kebab-case (got "${name}")`);
  const rel = feature ? `docs/features/${name}.md` : `docs/${name}.md`;
  const file = path.join(root, rel);
  if (fs.existsSync(file)) return { path: rel, created: false };
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, fs.readFileSync(TEMPLATE, 'utf8').replace(/\{\{title\}\}/g, titleOf(name)));
  return { path: rel, created: true };
}

// The body of each "## <name>" section, keyed by name.
function sections(text) {
  const out = new Map();
  let cur = null;
  for (const line of text.split(/\r?\n/)) {
    const h = /^##\s+(.+?)\s*$/.exec(line);
    if (h) { cur = h[1]; out.set(cur, []); continue; }
    if (cur) out.get(cur).push(line);
  }
  return out;
}

function check(root, rel) {
  const file = path.resolve(root, rel);
  const shown = posix(path.relative(root, file));
  if (!fs.existsSync(file)) return { ok: false, path: shown, errors: [`${shown} does not exist`], warnings: [] };
  const text = fs.readFileSync(file, 'utf8');
  const secs = sections(text);
  const errors = [];
  const warnings = [];
  for (const s of SECTIONS) if (!secs.has(s)) errors.push(`missing section "## ${s}"`);
  for (const [name, lines] of secs) {
    if (lines.some((l) => PLACEHOLDER.test(l.replace(/`[^`]*`/g, '')))) errors.push(`"## ${name}" still has a template placeholder (TODO/TBD or <...>)`);
  }
  const ids = new Map();
  let reqs = 0;
  for (const line of secs.get('Requirements') || []) {
    if (!/^\s*[-*]\s+\S/.test(line)) continue;
    const m = REQ.exec(line);
    if (!m) { errors.push(`requirement without an R-n id: "${line.replace(/^\s*[-*]\s+/, '').trim()}"`); continue; }
    const [, id, rest] = m;
    reqs++;
    if (ids.has(id)) errors.push(`${id} is used twice`);
    ids.set(id, true);
    const [statement, ...design] = rest.split(/\s*\bDesign:\s*/);
    const issue = criterionIssue(statement.trim());
    if (issue) (issue.level === 'error' ? errors : warnings).push(`${id}: ${issue.message}`);
    for (const ref of design.join(' ').split(/[,\s]+/).map((d) => d.replace(/[`.;]+$|^`/g, '')).filter(Boolean)) {
      if (!fs.existsSync(path.resolve(root, ref))) errors.push(`${id}: design file ${ref} does not exist`);
    }
  }
  const goal = (secs.get('Goal') || []).join(' ');
  if (secs.has('Goal') && !/\d/.test(goal)) warnings.push('Goal has no measurable success criterion: add how you will know it worked, with a number');
  if (secs.has('Requirements') && !reqs) errors.push('"## Requirements" has no "- R-1: ..." lines');
  const open = (secs.get('Open questions') || []).filter((l) => /^\s*[-*]\s+\S/.test(l) && !NONE.test(l.replace(/^\s*[-*]\s+/, '').trim())).length;
  if (open) warnings.push(`${open} open questions: a build asks them once or decides them itself and records the assumption`);
  return { ok: errors.length === 0, path: shown, requirements: reqs, open_questions: open, errors, warnings };
}

module.exports = { scaffold, check, SECTIONS };
