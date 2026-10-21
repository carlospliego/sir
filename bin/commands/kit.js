'use strict';
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const work = require('../../lib/work');
const kits = require('../../lib/kits');
const config = require('../../lib/config');
const repo = require('../../lib/repo');

function rootOf(cwd) {
  const loaded = config.load(cwd, { strict: false });
  return { root: loaded ? loaded.root : (repo.mainRoot(cwd) || repo.worktreeRoot(cwd) || cwd), config: loaded ? loaded.config : {} };
}

function summary(kit) {
  return {
    id: kit.id, title: kit.title, version: kit.version, source: kit.source, dir: kit.dir, description: kit.description || null,
    producer: kits.producer(kit),
    checks: Object.keys(kit.checks || {}),
    gates: Object.fromEntries(['task', 'group', 'final'].map((l) => [l, kits.gate(kit, l)]).filter(([, g]) => g)),
    review_profiles: fs.existsSync(kits.reviewDirs(kit).profiles) ? fs.readdirSync(kits.reviewDirs(kit).profiles).filter((f) => f.endsWith('.yaml')).map((f) => f.replace(/\.yaml$/, '')) : [],
    verify: { judge: (kit.verify || {}).judge || 'evidence', trivial: kits.trivialRule(kit) },
    template: kit.task && kit.task.template ? path.join(kit.dir, kit.task.template) : null,
  };
}

module.exports = ({ cmd, out, cwdOf }) => {
  cmd('kit show', 'The active kit (or --id X): producer, checks, gates, review profiles, verify rules', (args, flags) => {
    const { root, config: c } = rootOf(cwdOf(flags));
    out(summary(flags.id ? kits.load(root, flags.id) : kits.active(root, c)));
  });
  cmd('kit gate', 'One gate of the active kit, ready to follow: kit gate <task|group|final>', (args, flags) => {
    const { root, config: c } = rootOf(cwdOf(flags));
    const level = args[0] || 'task';
    if (!['task', 'group', 'final'].includes(level)) throw new Error('usage: kit gate <task|group|final>');
    const g = kits.gate(kits.active(root, c), level);
    out(g || { level, none: true });
  });
  cmd('kit list', 'Kits bundled with the core and kits vendored into this repo', (args, flags) => {
    const { root, config: c } = rootOf(cwdOf(flags));
    let activeId = null;
    try { activeId = kits.active(root, c).id; } catch { /* invalid */ }
    out({ active: activeId, builtin: kits.builtinIds(), repo: kits.installed(root).map((k) => ({ id: k.id, title: k.title, version: k.version })) });
  });
  cmd('kit add', 'Vendor a kit directory into this repo (.sir/kits/<id>/): kit add <dir> [--replace]', (args, flags) => {
    if (!args[0]) throw new Error('usage: kit add <dir> [--replace]');
    const cwd = cwdOf(flags);
    const { root } = rootOf(cwd);
    const kit = kits.add(root, path.resolve(cwd, args[0]), { replace: !!flags.replace });
    out({ added: kit.id, dir: path.relative(root, kit.dir), version: kit.version });
  });
  cmd('kit scope', 'Resolve and store a task\'s write scope from the kit\'s scope_command: kit scope <ID>', (args, flags) => {
    const ctx = work.context(cwdOf(flags));
    const id = args[0];
    if (!id) throw new Error('usage: kit scope <ID>');
    if (!work.list(ctx).some((e) => e.id === id)) throw new Error(`${id} is not in todo.md`);
    const p = kits.producer(ctx.kit);
    if (!p.scope_command) { out({ id, writes: null, note: 'this kit does not confine the producer to a per-task scope' }); return 0; }
    const r = spawnSync('sh', ['-c', p.scope_command.split('{task}').join(id)], { cwd: ctx.root, encoding: 'utf8' });
    if (r.status !== 0) throw new Error(`scope command failed: ${(r.stderr || r.stdout || '').trim()}`);
    let writes;
    try { writes = JSON.parse(r.stdout).writes; } catch { throw new Error(`scope command did not print {"writes": [...]}: ${r.stdout.trim()}`); }
    if (!Array.isArray(writes) || !writes.length || writes.some((w) => typeof w !== 'string' || path.isAbsolute(w) || w.includes('..'))) throw new Error('scope must be a non-empty list of repo-relative paths');
    work.setRunState(ctx, id, { write_scope: writes });
    out({ id, writes });
  });
};
