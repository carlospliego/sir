'use strict';
const work = require('../../lib/work');
const packs = require('../../lib/packs');
const review = require('../../lib/review');

module.exports = ({ cmd, out, cwdOf }) => {
  cmd('pack list', 'Installed packs and built-in packs available', (args, flags) => {
    const ctx = work.context(cwdOf(flags));
    out({ installed: packs.installed(ctx.root).map((p) => ({ id: p.id, title: p.title, version: p.version })), builtin: packs.builtins().map((p) => ({ id: p.id, title: p.title, description: p.description })) });
  });
  cmd('pack suggest', 'Built-in packs that apply to this repo and are not installed', (args, flags) => {
    const ctx = work.context(cwdOf(flags));
    const files = review.scope({ cwd: ctx.root, kind: 'all', work: ctx.config.paths.work }).files;
    const have = new Set(packs.installed(ctx.root).map((p) => p.id));
    out(packs.builtins().filter((p) => !have.has(p.id) && packs.applies(p, files)).map((p) => ({ id: p.id, title: p.title, description: p.description })));
  });
  cmd('pack add', 'Vendor a pack into .sir/packs/: pack add <builtin-id | path> [--replace]', (args, flags) => {
    const ctx = work.context(cwdOf(flags));
    const p = packs.add(ctx.root, args[0], { replace: !!flags.replace });
    const missing = Object.fromEntries(Object.entries(((p.detect || {}).checks) || {}).filter(([k]) => !ctx.config.checks[k]));
    out({ ok: true, id: p.id, installed_to: `.sir/packs/${p.id}`, review: Object.fromEntries(Object.entries(p.review || {}).map(([k, v]) => [k, v.specialists.map((s) => s.id)])), policy_rules: ((p.policy || {}).rules || []).map((r) => r.id), suggested_checks: missing, suggested_lessons: p.lessons || [] });
  });
  cmd('pack remove', 'Remove an installed pack: pack remove <id>', (args, flags) => {
    out(packs.remove(work.context(cwdOf(flags)).root, args[0]));
  });
};
