'use strict';
// Feature/initiative planning artifacts: scaffold, structural checks, and import into the task index.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const schema = require('./schema');
const task = require('./task');
const todo = require('./todo');
const repo = require('./repo');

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
  const ph = placeholderIn(specText);
  if (ph) errors.push(placeholderError(ph));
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
    const l = task.lint(probe);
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
    const { id } = todo.addEntry(ctx.workDir, { prefix: ctx.config.project.prefix, digits: ctx.config.project.id_digits, title: t.title, lockDir, withFile: true, shared: require('./checks').sharedRuns(ctx.runs) });
    const contract = {
      id, title: t.title, goal: t.goal,
      inputs: [`Spec: \`${specRel}\` (${t.covers.join(', ')})`, `Plan: \`${planRel}\``, t.inputs].filter(Boolean).join('\n'),
      constraints: t.constraints || null, plan: t.plan || null,
      acceptance_criteria: t.acceptance_criteria,
      depends_on: (t.depends_on || []).map((d) => map[d]).filter(Boolean),
      tests_to_change: t.tests_to_change || [],
    };
    fs.writeFileSync(path.join(ctx.paths.tasks, `${id}.md`), task.render(contract));
    t.imported_as = id;
    map[t.id] = id;
    created.push({ task: t.id, id });
  }
  fs.writeFileSync(tasksPath, JSON.stringify(tj, null, 2) + '\n');
  const invalid = created.filter((c) => task.lint(task.parse(fs.readFileSync(path.join(ctx.paths.tasks, `${c.id}.md`), 'utf8')), { expectId: c.id }).errors.length);
  return { ok: invalid.length === 0, created, already_imported: tj.tasks.length - created.length, invalid };
}

// Gate approvals. /sir:plan records each approval the moment the user gives it, in
// work/specs/<slug>/approvals.json (committed with the plan), so a resumed session reads where it stopped
// instead of guessing: the gate, when, the artifact's content hash, and the HEAD commit it was approved at.
const GATES = { spec: 'spec.md', plan: 'plan.md' };
const PLACEHOLDER_RE = /<[a-z][^>]*>/;
// The first template placeholder outside fenced blocks and code spans, with its line, or null: `<worktree>` in
// `PYTHONPATH=<worktree>/src` is a value, not a blank to fill.
function placeholderIn(text) {
  let fence = false;
  const lines = String(text).split('\n');
  for (let i = 0; i < lines.length; i++) {
    if (/^\s*(```|~~~)/.test(lines[i])) { fence = !fence; continue; }
    if (fence) continue;
    const m = PLACEHOLDER_RE.exec(lines[i].replace(/(`+)[\s\S]*?\1/g, ''));
    if (m) return { text: m[0], line: i + 1 };
  }
  return null;
}
const placeholderError = (p) => `spec.md still contains template placeholders: "${p.text}" at line ${p.line}`;

function sha256(file) { return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'); }

function approvalsPath(ctx, slug) { return path.join(dirs(ctx, 'feature', slug), 'approvals.json'); }

function readApprovals(ctx, slug) {
  const p = approvalsPath(ctx, slug);
  if (!fs.existsSync(p)) return { gates: {} };
  const j = readJson(p);
  return { ...j, gates: j.gates || {} };
}

function gateState(ctx, slug, gate, rec) {
  const file = path.join(dirs(ctx, 'feature', slug), GATES[gate]);
  const exists = fs.existsSync(file);
  const current = exists ? sha256(file) : null;
  let st = 'not_approved';
  if (rec) st = rec.sha256 === current ? 'approved' : 'changed_since_approval';
  return { status: st, artifact: GATES[gate], exists, current_sha256: current, ...(rec ? { approved_at: rec.approved_at, sha256: rec.sha256, head: rec.head } : {}) };
}

function approve(ctx, slug, gate, { cwd = ctx.root } = {}) {
  if (!GATES[gate]) throw new Error(`gate must be spec or plan (got "${gate}")`);
  const file = path.join(dirs(ctx, 'feature', slug), GATES[gate]);
  if (!fs.existsSync(file)) throw new Error(`${path.relative(ctx.root, file)} does not exist`);
  const ph = gate === 'spec' ? placeholderIn(fs.readFileSync(file, 'utf8')) : null;
  if (ph) throw new Error(`${placeholderError(ph)}; fill it before approving (text in code spans and fenced blocks is not checked)`);
  const ap = readApprovals(ctx, slug);
  if (gate === 'plan') {
    // One gate at a time: the plan is approved against an approved, unchanged spec.
    const spec = gateState(ctx, slug, 'spec', ap.gates.spec);
    if (spec.status !== 'approved') throw new Error(`the spec gate is ${spec.status}: approve spec.md first (sir plan approve ${slug} spec)`);
  }
  const rec = { gate, artifact: GATES[gate], approved_at: new Date().toISOString(), sha256: sha256(file), head: repo.headCommit(cwd) || null };
  if (gate === 'plan') rec.spec_sha256 = ap.gates.spec.sha256;
  ap.gates[gate] = rec;
  const out = approvalsPath(ctx, slug);
  fs.writeFileSync(out, JSON.stringify({ feature: slug, gates: ap.gates }, null, 2) + '\n');
  return { ok: true, slug, ...rec, file: path.relative(ctx.root, out) };
}

// Where a resumed /sir:plan stands: each gate approved / not_approved / changed_since_approval, the stage to
// resume at, and whether HEAD has moved since the latest approval, and whether code outside sir state changed
// (which can stale plan.md's file:line citations).
function status(ctx, slug, { cwd = ctx.root } = {}) {
  const dir = dirs(ctx, 'feature', slug);
  const ap = readApprovals(ctx, slug);
  const gates = { spec: gateState(ctx, slug, 'spec', ap.gates.spec), plan: gateState(ctx, slug, 'plan', ap.gates.plan) };
  // A plan approved against an older spec is not approved for the current one.
  if (gates.plan.status === 'approved' && ap.gates.plan.spec_sha256 && ap.gates.plan.spec_sha256 !== gates.spec.current_sha256) gates.plan.status = 'changed_since_approval';
  let next = 'spec';
  if (gates.spec.status === 'approved') next = gates.plan.status === 'approved' ? 'tasks' : 'plan';
  if (next === 'tasks') {
    try {
      const tj = readJson(path.join(dir, 'tasks.json'));
      if (tj.tasks.length && tj.tasks.every((t) => t.imported_as)) next = 'done';
    } catch { /* not written yet */ }
  }
  const since = ap.gates.plan ? 'plan' : ap.gates.spec ? 'spec' : null;
  const head = { since_gate: since, approved_at_head: null, current: repo.headCommit(cwd) || null, moved: false, commits: 0, files_changed: [], recheck_citations: false };
  if (since && ap.gates[since].head) {
    const was = ap.gates[since].head;
    head.approved_at_head = was;
    head.moved = !!head.current && was !== head.current;
    if (head.moved) {
      const work = ctx.config.paths.work;
      const diff = repo.git(cwd, ['diff', '--name-only', was, 'HEAD']);
      const count = repo.git(cwd, ['rev-list', '--count', `${was}..HEAD`]);
      head.files_changed = diff == null ? null : diff.split('\n').filter(Boolean).filter((f) => !(f.startsWith('.sir/') || f.startsWith(`${work}/`) || f.startsWith('.claude/worktrees/')));
      head.commits = count == null ? null : Number(count);
      // An unknown base (history rewritten) cannot be diffed: recheck to be safe.
      head.recheck_citations = head.files_changed == null || head.files_changed.length > 0;
    }
  }
  return { slug, gates, next, head, file: path.relative(ctx.root, approvalsPath(ctx, slug)) };
}

// ---------------------------------------------------------------- initiative briefs

// The phase rows of roadmap.md's table, found by its header (Phase, Goal, Features, Exit criteria, Depends on).
function parseRoadmap(text) {
  const rows = text.split(/\r?\n/).filter((l) => /^\s*\|/.test(l))
    .map((l) => l.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim()));
  const hi = rows.findIndex((r) => r.some((c) => /^phase$/i.test(c)) && r.some((c) => /^features\b/i.test(c)));
  if (hi < 0) return null;
  const col = (re) => rows[hi].findIndex((c) => re.test(c));
  const at = { phase: col(/^phase$/i), goal: col(/^goal/i), features: col(/^features\b/i), exit: col(/^exit/i), deps: col(/^depends/i) };
  const cell = (r, k) => (at[k] >= 0 && r[at[k]] != null ? r[at[k]] : '');
  return rows.slice(hi + 1).filter((r) => !r.every((c) => /^:?-+:?$/.test(c) || c === '')).map((r) => ({
    phase: cell(r, 'phase'), goal: cell(r, 'goal'), exit: cell(r, 'exit'),
    features: cell(r, 'features').split(',').map((f) => f.replace(/`/g, '').trim()).filter(Boolean),
    deps: cell(r, 'deps').split(/[,\s]+/).map((d) => d.trim()).filter(Boolean),
    // Without a Depends on column the roadmap says nothing about order but the phases': /sir:yolo then builds each
    // phase after every earlier one (5.26.0, when features started to build at once).
    has_deps: at.deps >= 0,
  }));
}

function briefText(init, ph, slug, deps, sources) {
  const others = ph.features.filter((f) => f !== slug);
  const lines = [
    `# Brief: ${titleOf(slug)}`, '',
    `Written by \`sir plan briefs ${init}\` from the roadmap. Edit it freely; re-running never overwrites it.`, '',
    '## Why', `Phase ${ph.phase} of work/initiatives/${init}/roadmap.md: ${ph.goal || '(no goal given)'}`, '',
    '## Scope',
    `The part of phase ${ph.phase} that \`${slug}\` delivers.${ph.exit ? ` Phase exit criteria: ${ph.exit}` : ''}`,
  ];
  if (others.length) lines.push(`Other features in this phase, built separately: ${others.map((f) => `\`${f}\``).join(', ')}.`);
  lines.push('', '## Sources');
  for (const src of sources) lines.push(`- ${src}`);
  lines.push(
    `- work/initiatives/${init}/project.md: outcomes and scope`,
    `- work/initiatives/${init}/architecture.md: follow its decisions`,
    `- work/initiatives/${init}/verification.md: how outcomes are measured`, '',
    '## Depends on',
    deps.length ? `Built and merged first: ${deps.map((d) => `\`${d}\``).join(', ')}.` : 'Nothing: this can be built first.', '');
  return lines.join('\n');
}

// Write work/briefs/<feature>.md for every feature in an initiative's roadmap (never overwrites).
// Validates everything first; on any error nothing is written.
function briefs(ctx, init, { source = [] } = {}) {
  const dir = dirs(ctx, 'initiative', init);
  const rel = (p) => path.relative(ctx.root, p).split(path.sep).join('/');
  const roadmapPath = path.join(dir, 'roadmap.md');
  if (!fs.existsSync(roadmapPath)) return { ok: false, errors: [`${rel(roadmapPath)} is missing: run sir plan new initiative ${init} first`] };
  const errors = [];
  for (const s of source) if (!fs.existsSync(path.resolve(ctx.root, s))) errors.push(`source ${s} does not exist`);
  const phases = parseRoadmap(fs.readFileSync(roadmapPath, 'utf8'));
  if (!phases) return { ok: false, errors: [...errors, 'roadmap.md has no table with Phase and Features columns'] };
  if (!phases.length) errors.push('roadmap.md lists no phases');
  const seen = new Map();
  phases.forEach((ph, i) => {
    if (!ph.features.length) errors.push(`phase ${ph.phase || i + 1} lists no features`);
    for (const f of ph.features) {
      if (!SLUG_RE.test(f)) errors.push(`"${f}" is not a lowercase kebab-case slug (phase ${ph.phase})`);
      else if (seen.has(f)) errors.push(`${f} is listed twice (phases ${seen.get(f)} and ${ph.phase})`);
      else seen.set(f, ph.phase);
    }
    const earlier = phases.slice(0, i).map((p) => p.phase);
    for (const d of ph.deps) if (!earlier.includes(d)) errors.push(`phase ${ph.phase} depends on phase ${d}, which is not an earlier phase`);
  });
  if (errors.length) return { ok: false, errors };
  const byPhase = new Map(phases.map((p) => [p.phase, p]));
  const briefsDir = path.join(ctx.workDir, 'briefs');
  const out = [];
  for (const ph of phases) {
    const deps = ph.deps.flatMap((d) => byPhase.get(d).features);
    for (const slug of ph.features) {
      const file = path.join(briefsDir, `${slug}.md`);
      let status = 'kept';
      if (!fs.existsSync(file)) {
        fs.mkdirSync(briefsDir, { recursive: true });
        fs.writeFileSync(file, briefText(init, ph, slug, deps, source));
        status = 'created';
      }
      out.push({ phase: ph.phase, slug, path: rel(file), status, depends_on: deps });
    }
  }
  return { ok: true, initiative: init, briefs: out, commands: out.map((b) => `/sir:build ${b.path}`) };
}

module.exports = { briefs, parseRoadmap, scaffold, parseSpec, check, importTasks, findCycle, topo, approve, status, GATES, SLUG_RE };
