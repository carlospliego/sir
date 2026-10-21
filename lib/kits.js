'use strict';
// Kits: the domain knowledge the core reads (producer, vocabulary, checks, gates, review rosters,
// policy, spine). One kit is active per repo (`kit:` in .sir/config.yaml, default "software").
// A kit is resolved from the repo first (.sir/kits/<id>/, vendored and committed — this is how a
// separate plugin such as sir-book reaches the core), then from the kits bundled with the core.
const fs = require('fs');
const path = require('path');
const yaml = require('./yaml');
const schema = require('./schema');

const BUILTIN = path.join(__dirname, '..', 'kits');
const DEFAULT_ID = 'software';
const cache = new Map();

function repoDir(root) { return path.join(root, '.sir', 'kits'); }

function dirFor(root, id) {
  const vendored = root ? path.join(repoDir(root), id) : null;
  if (vendored && fs.existsSync(path.join(vendored, 'kit.yaml'))) return { dir: vendored, source: 'repo' };
  const builtin = path.join(BUILTIN, id);
  if (fs.existsSync(path.join(builtin, 'kit.yaml'))) return { dir: builtin, source: 'builtin' };
  return null;
}

function readKit(dir, source = 'repo') {
  const file = path.join(dir, 'kit.yaml');
  const mtime = fs.statSync(file).mtimeMs;
  const hit = cache.get(file);
  if (hit && hit.mtime === mtime) return hit.kit;
  const doc = yaml.parse(fs.readFileSync(file, 'utf8')) || {};
  const errors = schema.check('kit', doc);
  for (const w of [...((doc.vocabulary || {}).anchors || []), ...((doc.vocabulary || {}).vague || [])]) {
    try { new RegExp(w); } catch { errors.push(`vocabulary: "${w}" is not a valid pattern`); }
  }
  for (const [lvl, g] of Object.entries(doc.gates || {})) {
    for (const s of g.steps || []) if (!fs.existsSync(path.join(dir, s.brief))) errors.push(`gates.${lvl}.${s.id}: brief ${s.brief} not found`);
  }
  if (doc.task && doc.task.template && !fs.existsSync(path.join(dir, doc.task.template))) errors.push(`task.template ${doc.task.template} not found`);
  if (doc.detect && doc.detect.script && !fs.existsSync(path.join(dir, doc.detect.script))) errors.push(`detect.script ${doc.detect.script} not found`);
  if (errors.length) throw new Error(`${file}: ${errors.join('; ')}`);
  const kit = { ...doc, dir, source, file };
  cache.set(file, { mtime, kit });
  return kit;
}

function load(root, id = DEFAULT_ID) {
  const where = dirFor(root, id);
  if (!where) throw new Error(`no kit "${id}" (bundled kits: ${builtinIds().join(', ')}; repo kits live in .sir/kits/<id>/)`);
  return readKit(where.dir, where.source);
}

function active(root, config) { return load(root, (config && config.kit) || DEFAULT_ID); }

function builtinIds() {
  if (!fs.existsSync(BUILTIN)) return [];
  return fs.readdirSync(BUILTIN).filter((x) => fs.existsSync(path.join(BUILTIN, x, 'kit.yaml'))).sort();
}

function installed(root) {
  const d = repoDir(root);
  if (!fs.existsSync(d)) return [];
  return fs.readdirSync(d).filter((x) => fs.existsSync(path.join(d, x, 'kit.yaml'))).sort().map((x) => readKit(path.join(d, x), 'repo'));
}

function copyDir(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, e.name);
    const d = path.join(dst, e.name);
    if (e.isDirectory()) copyDir(s, d); else fs.copyFileSync(s, d);
  }
}

// Vendor a kit directory into the repo (.sir/kits/<id>/). The repo's copy is what the core reads,
// so a kit plugin's update reaches a repo only when someone re-adds it (and commits the diff).
function add(root, srcDir, { replace = false } = {}) {
  const src = path.resolve(srcDir);
  if (!fs.existsSync(path.join(src, 'kit.yaml'))) throw new Error(`${src} has no kit.yaml`);
  const kit = readKit(src, 'repo');
  const dst = path.join(repoDir(root), kit.id);
  if (path.resolve(dst) === src) return readKit(dst, 'repo');
  if (fs.existsSync(dst)) {
    if (!replace) throw new Error(`kit ${kit.id} is already in this repo (pass --replace to update it)`);
    fs.rmSync(dst, { recursive: true, force: true });
  }
  copyDir(src, dst);
  return readKit(dst, 'repo');
}

// ---- what the core asks of the active kit ----

function gate(kit, level = 'task') {
  const g = (kit.gates || {})[level];
  if (!g) return null;
  return {
    level,
    checks: g.checks == null ? (level === 'task' ? 'all' : []) : g.checks,
    verify: g.verify !== false && level === 'task',
    review: g.review == null ? [] : [].concat(g.review),
    block_on: g.block_on || ['critical', 'high'],
    steps: (g.steps || []).map((s) => ({ ...s, brief: path.join(kit.dir, s.brief) })),
    checkpoint: g.checkpoint || null,
  };
}

function producer(kit) {
  const p = kit.producer || {};
  return { agent: p.agent || null, multi_agent: p.multi_agent || p.agent || null, isolation: p.isolation || 'worktree', branch: p.branch || null, scope_command: p.scope_command || null };
}

function reviewDirs(kit) {
  return { profiles: path.join(kit.dir, 'review', 'profiles'), specialists: path.join(kit.dir, 'review', 'specialists') };
}

function trivialRule(kit) {
  const v = kit.verify || {};
  return v.trivial === undefined ? null : v.trivial;
}

function mtime(root, config) {
  try { return fs.statSync(active(root, config).file).mtimeMs; } catch { return 0; }
}

module.exports = { BUILTIN, DEFAULT_ID, dirFor, readKit, load, active, builtinIds, installed, add, gate, producer, reviewDirs, trivialRule, mtime };
