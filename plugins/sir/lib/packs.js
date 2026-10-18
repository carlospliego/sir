'use strict';
// Stack packs: stack-specific knowledge plugged into the data the core already reads (review
// rosters, check detection, policy, lessons). Installed packs are vendored into .sir/packs/<id>/
// (committed, shared by the team). Reference packs ship with the plugin in packs/.
const fs = require('fs');
const path = require('path');
const yaml = require('./yaml');
const schema = require('./schema');
const glob = require('./glob');

const BUILTIN = path.join(__dirname, '..', 'packs');

function readPack(dir) {
  const file = path.join(dir, 'pack.yaml');
  const doc = yaml.parse(fs.readFileSync(file, 'utf8'));
  const errors = schema.check('pack', doc);
  for (const [prof, sec] of Object.entries(doc.review || {})) {
    for (const s of sec.specialists) if (!fs.existsSync(path.join(dir, s.brief))) errors.push(`review.${prof}.${s.id}: brief ${s.brief} not found`);
  }
  if (errors.length) throw new Error(`${file}: ${errors.join('; ')}`);
  return { ...doc, dir };
}

function installedDir(root) { return path.join(root, '.sir', 'packs'); }

function installed(root) {
  const d = installedDir(root);
  if (!root || !fs.existsSync(d)) return [];
  return fs.readdirSync(d).filter((x) => fs.existsSync(path.join(d, x, 'pack.yaml'))).sort().map((x) => readPack(path.join(d, x)));
}

function builtins() {
  if (!fs.existsSync(BUILTIN)) return [];
  return fs.readdirSync(BUILTIN).filter((x) => fs.existsSync(path.join(BUILTIN, x, 'pack.yaml'))).sort().map((x) => readPack(path.join(BUILTIN, x)));
}

function applies(pack, files) {
  return files.some((f) => pack.applies_when.some((g) => glob.match(g, f)));
}

function copyDir(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, e.name);
    const d = path.join(dst, e.name);
    if (e.isDirectory()) copyDir(s, d); else fs.copyFileSync(s, d);
  }
}

// Resolve a pack by builtin id or by a directory path, validate, and vendor it into the repo.
function add(root, ref, { replace = false } = {}) {
  const src = fs.existsSync(path.join(path.resolve(root, ref), 'pack.yaml')) ? path.resolve(root, ref) : path.join(BUILTIN, ref);
  if (!fs.existsSync(path.join(src, 'pack.yaml'))) throw new Error(`no pack "${ref}" (built-in packs: ${builtins().map((p) => p.id).join(', ') || 'none'})`);
  const pack = readPack(src);
  const dst = path.join(installedDir(root), pack.id);
  if (fs.existsSync(dst)) {
    if (!replace) throw new Error(`pack ${pack.id} is already installed (pass --replace to update it)`);
    fs.rmSync(dst, { recursive: true, force: true });
  }
  copyDir(src, dst);
  return readPack(dst);
}

function remove(root, id) {
  const dst = path.join(installedDir(root), id);
  if (!fs.existsSync(dst)) throw new Error(`pack ${id} is not installed`);
  fs.rmSync(dst, { recursive: true, force: true });
  return { removed: id };
}

// Review specialists contributed by installed packs that apply to the scope.
function reviewSpecialists(root, profileId, files) {
  const out = [];
  for (const p of installed(root)) {
    const sec = (p.review || {})[profileId];
    if (!sec || !applies(p, files)) continue;
    for (const s of sec.specialists) out.push({ ...s, brief: path.join(p.dir, s.brief), pack: p.id });
  }
  return out;
}

// Policy contributions, shaped like a repo override (tighten-only when merged).
function policyOverlay(root) {
  const rules = [];
  for (const p of installed(root)) for (const r of ((p.policy || {}).rules || [])) rules.push({ ...r, id: `${p.id}:${r.id}`.replace(/[^a-z0-9-]/g, '-'), source: `pack:${p.id}` });
  return rules.length ? { version: 1, rules } : null;
}

function packFilesMtime(root) {
  let m = 0;
  for (const p of installed(root)) { try { m = Math.max(m, fs.statSync(path.join(p.dir, 'pack.yaml')).mtimeMs); } catch { /* gone */ } }
  return m;
}

module.exports = { BUILTIN, readPack, installed, builtins, applies, add, remove, reviewSpecialists, policyOverlay, packFilesMtime };
