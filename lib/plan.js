'use strict';
// Feature/initiative planning artifacts: scaffold, structural checks, and import into the task index.
const fs = require('fs');
const path = require('path');
const schema = require('./schema');
const task = require('./task');
const todo = require('./todo');

const TEMPLATES = path.join(__dirname, '..', 'templates');
const SLUG_RE = /^[a-z0-9][a-z0-9-]{1,60}$/;

function dirs(ctx, kind, slug) {
  if (!SLUG_RE.test(slug)) throw new Error(`slug must be lowercase kebab-case (got "${slug}")`);
  const base = path.join(ctx.workDir, kind === 'initiative' ? 'initiatives' : 'specs', slug);
  return base;
}

function titleOf(slug) { return slug.split('-').map((w) => w[0].toUpperCase() + w.slice(1)).join(' '); }

function scaffold(ctx, kind, slug, title) {
  const dir = dirs(ctx, kind, slug);
  fs.mkdirSync(dir, { recursive: true });
  const t = title || titleOf(slug);
  const files = kind === 'initiative'
    ? { 'project.md': 'initiative-project.md', 'architecture.md': 'initiative-architecture.md', 'roadmap.md': 'initiative-roadmap.md', 'verification.md': 'initiative-verification.md' }
    : { 'spec.md': 'spec.md', 'plan.md': 'plan.md' };
  const created = [];
  const kept = [];
  for (const [name, tpl] of Object.entries(files)) {
    const p = path.join(dir, name);
    if (fs.existsSync(p)) { kept.push(name); continue; }
    fs.writeFileSync(p, fs.readFileSync(path.join(TEMPLATES, tpl), 'utf8').replace(/\{\{title\}\}/g, t));
    created.push(name);
  }
  return { dir: path.relative(ctx.root, dir), created, kept };
}

// Parse stories and their ACs from spec.md.
function parseSpec(text) {
  const stories = [];
  let cur = null;
  for (const line of text.split(/\r?\n/)) {
    const h = /^###\s+(US-\d+)\s*(?:—|–|-|:)\s*(.+?)\s*$/.exec(line);
    if (h) { cur = { id: h[1], title: h[2], acs: [] }; stories.push(cur); continue; }
    if (/^##\s/.test(line)) { cur = null; continue; }
    const ac = /^\s*[-*]\s+(?:\[[ xX]\]\s+)?(AC-\d+\.\d+)\s*:\s*(.+)$/.exec(line);
    if (ac && cur) cur.acs.push({ id: ac[1], text: ac[2].trim() });
  }
  return stories;
}

function readJson(p) { return JSON.parse(fs.readFileSync(p, 'utf8')); }

function check(ctx, slug) {
  const dir = dirs(ctx, 'feature', slug);
  const errors = [];
  const warnings = [];
  const specPath = path.join(dir, 'spec.md');
  const tasksPath = path.join(dir, 'tasks.json');
  if (!fs.existsSync(specPath)) errors.push('spec.md missing');
  if (!fs.existsSync(tasksPath)) errors.push('tasks.json missing');
  if (errors.length) return { ok: false, errors, warnings };
  const specText = fs.readFileSync(specPath, 'utf8');
  if (/<[a-z][^>]*>/.test(specText)) errors.push('spec.md still contains template placeholders like <title>');
  const stories = parseSpec(specText);
  if (!stories.length) errors.push('spec.md has no "### US-n — title" stories');
  let tj;
  try { tj = readJson(tasksPath); } catch (e) { return { ok: false, errors: [`tasks.json: ${e.message}`], warnings }; }
  for (const e of schema.check('tasks', tj)) errors.push(`tasks.json ${e}`);
  if (errors.length) return { ok: false, errors, warnings, stories: stories.length };
  const specAcs = new Map(stories.flatMap((s) => s.acs.map((a) => [a.id, s.id])));
  for (const s of stories) if (!s.acs.length) errors.push(`${s.id} has no acceptance criteria`);
  const ids = new Set();
  for (const t of tj.tasks) {
    if (ids.has(t.id)) errors.push(`duplicate task id ${t.id}`);
    ids.add(t.id);
  }
  const covered = new Set();
  for (const t of tj.tasks) {
    for (const c of t.covers) { if (!specAcs.has(c)) errors.push(`${t.id} covers unknown ${c}`); covered.add(c); }
    for (const r of t.story_refs || []) if (!stories.some((s) => s.id === r)) errors.push(`${t.id} references unknown ${r}`);
    for (const d of t.depends_on || []) if (!tj.tasks.some((x) => x.id === d)) errors.push(`${t.id} depends on unknown ${d}`);
    const probe = task.parse(task.render({ id: 'PLAN-001', title: t.title, goal: t.goal, plan: t.plan, acceptance_criteria: t.acceptance_criteria }));
    const l = task.lint(probe, { vocabulary: ctx.kit && ctx.kit.vocabulary });
    for (const e of l.errors) errors.push(`${t.id}: ${e}`);
    for (const w of l.warnings) warnings.push(`${t.id}: ${w}`);
  }
  for (const [ac, story] of specAcs) if (!covered.has(ac)) errors.push(`${ac} (${story}) is not covered by any task`);
  const cycle = findCycle(tj.tasks);
  if (cycle) errors.push(`dependency cycle: ${cycle.join(' → ')}`);
  return { ok: errors.length === 0, errors, warnings, stories: stories.length, acs: specAcs.size, tasks: tj.tasks.length };
}

function findCycle(tasks) {
  const deps = new Map(tasks.map((t) => [t.id, t.depends_on || []]));
  const state = new Map();
  const stack = [];
  function visit(id) {
    if (state.get(id) === 'done') return null;
    if (state.get(id) === 'active') return [...stack.slice(stack.indexOf(id)), id];
    state.set(id, 'active');
    stack.push(id);
    for (const d of deps.get(id) || []) { const c = visit(d); if (c) return c; }
    stack.pop();
    state.set(id, 'done');
    return null;
  }
  for (const t of tasks) { const c = visit(t.id); if (c) return c; }
  return null;
}

function topo(tasks) {
  const out = [];
  const seen = new Set();
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const visit = (t) => { if (seen.has(t.id)) return; seen.add(t.id); for (const d of t.depends_on || []) visit(byId.get(d)); out.push(t); };
  tasks.forEach(visit);
  return out;
}

// Create real task contracts for every not-yet-imported task, in dependency order. Idempotent.
function importTasks(ctx, slug) {
  const res = check(ctx, slug);
  if (!res.ok) return { ok: false, errors: res.errors };
  const dir = dirs(ctx, 'feature', slug);
  const tasksPath = path.join(dir, 'tasks.json');
  const tj = readJson(tasksPath);
  const lockDir = path.join(ctx.runs, 'locks', 'todo.lock');
  const map = Object.fromEntries(tj.tasks.filter((t) => t.imported_as).map((t) => [t.id, t.imported_as]));
  const created = [];
  const specRel = path.relative(ctx.root, path.join(dir, 'spec.md'));
  const planRel = path.relative(ctx.root, path.join(dir, 'plan.md'));
  for (const t of topo(tj.tasks)) {
    if (t.imported_as) continue;
    const { id } = todo.addEntry(ctx.workDir, { prefix: ctx.config.project.prefix, digits: ctx.config.project.id_digits, title: t.title, lockDir, withFile: true });
    const contract = {
      id, title: t.title, goal: t.goal,
      inputs: [`Spec: \`${specRel}\` (${t.covers.join(', ')})`, `Plan: \`${planRel}\``, t.inputs].filter(Boolean).join('\n'),
      constraints: t.constraints || null, plan: t.plan || null,
      acceptance_criteria: t.acceptance_criteria,
      depends_on: (t.depends_on || []).map((d) => map[d]).filter(Boolean),
    };
    fs.writeFileSync(path.join(ctx.paths.tasks, `${id}.md`), task.render(contract));
    t.imported_as = id;
    map[t.id] = id;
    created.push({ task: t.id, id });
  }
  fs.writeFileSync(tasksPath, JSON.stringify(tj, null, 2) + '\n');
  const invalid = created.filter((c) => task.lint(task.parse(fs.readFileSync(path.join(ctx.paths.tasks, `${c.id}.md`), 'utf8')), { expectId: c.id, vocabulary: ctx.kit && ctx.kit.vocabulary }).errors.length);
  return { ok: invalid.length === 0, created, already_imported: tj.tasks.length - created.length, invalid };
}

module.exports = { scaffold, parseSpec, check, importTasks, findCycle, SLUG_RE };
