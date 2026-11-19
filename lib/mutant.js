'use strict';
// `sir verify mutant`: make one mutated copy of a work directory and run a configured check in it, as one literal
// command. Verifiers and refuters already probe this way by hand (copy to $TMPDIR, sed, `checks run --cwd`), and in
// project A (2026-11-09) the shell loops and variables around those copies were 3 of the 4 gate denials, while the
// orchestrator pre-built mutants for every task by hand. This does the copy and the edit; the agent still decides
// what to mutate and what the result means. It never touches the source directory.
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');

// Ignored dependency directories are linked, not copied, so the check can run (lib/stack.js DEP_DIRS).
const LINKED = require('./stack').DEP_DIRS;

function sourceFiles(src) {
  const r = spawnSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: src, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  if (r.status !== 0) return null;
  return r.stdout.split('\0').filter(Boolean);
}

function tempBase() {
  return fs.realpathSync(process.env.TMPDIR || os.tmpdir());
}

// { ok, dir, file, line, reason? }. `find` must occur exactly once in `file`.
function make({ src, file, find, replace, name = null }) {
  src = fs.realpathSync(src);
  const rel = path.normalize(file).replace(/^(\.\/)+/, '');
  if (path.isAbsolute(rel) || rel.startsWith('..')) return { ok: false, reason: `file must be inside the work directory: ${file}` };
  const target = path.join(src, rel);
  let text;
  try { text = fs.readFileSync(target, 'utf8'); } catch { return { ok: false, reason: `not found: ${rel}` }; }
  if (typeof find !== 'string' || !find.length) return { ok: false, reason: 'find must be a non-empty string' };
  const at = text.indexOf(find);
  if (at < 0) return { ok: false, reason: `find text does not occur in ${rel}` };
  if (text.indexOf(find, at + 1) >= 0) return { ok: false, reason: `find text occurs more than once in ${rel}; quote more of the line` };
  const files = sourceFiles(src);
  if (!files) return { ok: false, reason: `not a git checkout: ${src}` };
  const id = name ? String(name).replace(/[^\w.-]/g, '_').slice(0, 40) : crypto.createHash('sha1').update(`${src}\0${rel}\0${find}\0${replace}`).digest('hex').slice(0, 10);
  const dir = path.join(tempBase(), `sir-mutant-${id}`);
  fs.rmSync(dir, { recursive: true, force: true });
  for (const f of files) {
    const from = path.join(src, f);
    let st;
    try { st = fs.lstatSync(from); } catch { continue; }
    const to = path.join(dir, f);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    if (st.isSymbolicLink()) fs.symlinkSync(fs.readlinkSync(from), to);
    else if (st.isFile()) fs.copyFileSync(from, to);
  }
  for (const d of LINKED) {
    const from = path.join(src, d);
    if (fs.existsSync(from) && !fs.existsSync(path.join(dir, d))) fs.symlinkSync(from, path.join(dir, d));
  }
  // sir config, so `checks run --cwd <dir>` finds the same checks.
  const cfg = path.join(src, '.sir', 'config.yaml');
  if (fs.existsSync(cfg) && !fs.existsSync(path.join(dir, '.sir', 'config.yaml'))) { fs.mkdirSync(path.join(dir, '.sir'), { recursive: true }); fs.copyFileSync(cfg, path.join(dir, '.sir', 'config.yaml')); }
  fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
  fs.writeFileSync(path.join(dir, rel), text.slice(0, at) + String(replace) + text.slice(at + find.length));
  return { ok: true, dir, file: rel, line: text.slice(0, at).split('\n').length };
}

module.exports = { make, LINKED };
