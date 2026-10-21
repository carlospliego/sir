'use strict';
// High-level task operations over config + todo index + task contracts.
const fs = require('fs');
const path = require('path');
const config = require('./config');
const todo = require('./todo');
const task = require('./task');
const repo = require('./repo');
const kits = require('./kits');

class NotInitialized extends Error {
  constructor() { super('this repo is not initialized for sir — run /sir:init'); }
}

function context(cwd) {
  const loaded = config.load(cwd);
  if (!loaded) throw new NotInitialized();
  const workDir = config.workDir(loaded);
  return { ...loaded, workDir, paths: todo.paths(workDir), runs: repo.runsDir(cwd), kit: kits.active(loaded.root, loaded.config) };
}

function taskFile(ctx, id) {
  for (const dir of [ctx.paths.tasks, ctx.paths.done]) {
    const f = path.join(dir, `${id}.md`);
    if (fs.existsSync(f)) return f;
  }
  return null;
}

function load(ctx, id) {
  const file = taskFile(ctx, id);
  if (!file) return { id, file: null, parsed: null, lint: { errors: [`no task file for ${id}`], warnings: [] } };
  const parsed = task.parse(fs.readFileSync(file, 'utf8'));
  return { id, file, parsed, lint: task.lint(parsed, { expectId: id, vocabulary: ctx.kit && ctx.kit.vocabulary }) };
}

function list(ctx) {
  const text = todo.read(ctx.workDir);
  if (text == null) throw new Error(`${ctx.paths.todo} not found — run /sir:init`);
  return todo.parse(text);
}

// Rank open tasks: ready (valid contract, unchecked ACs, deps done) > needs-plan > blocked.
function next(ctx, n = 1) {
  const entries = list(ctx);
  const doneIds = new Set(entries.filter((e) => e.done).map((e) => e.id));
  const knownIds = new Set(entries.map((e) => e.id));
  const ranked = { ready: [], needs_plan: [], blocked: [] };
  for (const e of entries.filter((x) => !x.done)) {
    const t = load(ctx, e.id);
    const base = { id: e.id, title: e.title };
    if (!t.parsed || t.lint.errors.length) { ranked.needs_plan.push({ ...base, reasons: t.lint.errors.slice(0, 3) }); continue; }
    const unmet = t.parsed.depends_on.filter((d) => !doneIds.has(d));
    if (unmet.length) {
      ranked.blocked.push({ ...base, waiting_on: unmet, unknown: unmet.filter((d) => !knownIds.has(d)) });
      continue;
    }
    if (t.parsed.acceptance_criteria.every((a) => a.checked)) { ranked.needs_plan.push({ ...base, reasons: ['all ACs already checked; mark done or add criteria'] }); continue; }
    ranked.ready.push({ ...base, acs: t.parsed.acceptance_criteria.length, warnings: t.lint.warnings.length });
  }
  return { pick: ranked.ready.slice(0, n).map((r) => r.id), ...ranked };
}

function activePath(ctx) { return path.join(ctx.runs, 'active.json'); }

function getActive(ctx) {
  try { return JSON.parse(fs.readFileSync(activePath(ctx), 'utf8')); } catch { return null; }
}

function setActive(ctx, id, extra = {}) {
  fs.mkdirSync(ctx.runs, { recursive: true });
  if (id == null) { try { fs.unlinkSync(activePath(ctx)); } catch { /* none */ } return null; }
  const rec = { task_id: id, set_at: new Date().toISOString(), ...extra };
  fs.writeFileSync(activePath(ctx), JSON.stringify(rec, null, 2) + '\n');
  return rec;
}

// Per-task run state (checkpoints so an interrupted `do` can resume).
function runStatePath(ctx, id) { return path.join(ctx.runs, 'tasks', id, 'state.json'); }

function getRunState(ctx, id) {
  try { return JSON.parse(fs.readFileSync(runStatePath(ctx, id), 'utf8')); } catch { return null; }
}

function setRunState(ctx, id, patch) {
  const file = runStatePath(ctx, id);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const prev = getRunState(ctx, id) || { task_id: id, history: [] };
  const next_ = { ...prev, ...patch, updated: new Date().toISOString() };
  if (patch.step && patch.step !== prev.step) next_.history = [...(prev.history || []), { step: patch.step, at: next_.updated }].slice(-50);
  fs.writeFileSync(file, JSON.stringify(next_, null, 2) + '\n');
  return next_;
}

module.exports = { NotInitialized, context, taskFile, load, list, next, getActive, setActive, getRunState, setRunState, runStatePath };
