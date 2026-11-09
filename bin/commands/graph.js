'use strict';
// sir graph: the code graph (lib/graph.js, GAPS.md G28). build saves the cache; queries never write, so
// read-only agents can run them. All paths are relative to the checkout (--cwd, default the current directory).
const path = require('path');
const work = require('../../lib/work');
const graph = require('../../lib/graph');
const repo = require('../../lib/repo');

module.exports = ({ cmd, out, cwdOf }) => {
  const open = (flags, save = false) => {
    const cwd = cwdOf(flags);
    const ctx = work.context(cwd);
    if (ctx.config.graph && ctx.config.graph.enabled === false) return { off: true, ctx };
    const root = repo.worktreeRoot(cwd) || ctx.root;
    const r = graph.refresh(root, ctx.runs, { save });
    if (r.error) return { error: r.error, ctx };
    return { ctx, root, r, v: save ? null : graph.view(r.graph) };
  };
  const guard = (g) => (g.off ? { ok: false, reason: 'graph.enabled is false in .sir/config.yaml' } : g.error ? { ok: false, reason: g.error } : null);

  cmd('graph build', 'Build or refresh the code graph of this checkout and save it: graph build [--cwd DIR]', (args, flags) => {
    const t = Date.now();
    const g = open(flags, true);
    const bad = guard(g); if (bad) { out(bad); return 1; }
    out({ ok: true, root: g.root, ...graph.stats(g.r.graph), parsed: g.r.parsed, ms: Date.now() - t, cache: path.relative(g.ctx.root, g.r.path) });
    return 0;
  });

  cmd('graph find', 'Where a symbol is defined and which files (and tests) reference it: graph find <name> [--limit N] [--cwd DIR]', (args, flags) => {
    if (!args[0]) { out({ ok: false, reason: 'usage: graph find <name>' }); return 2; }
    const g = open(flags);
    const bad = guard(g); if (bad) { out(bad); return 1; }
    out({ ok: true, ...graph.find(g.v, args[0], { limit: flags.limit ? parseInt(flags.limit, 10) : 20 }) });
    return 0;
  });

  cmd('graph file', 'A file\'s symbols, imports, importers and tests: graph file <path> [--cwd DIR]', (args, flags) => {
    if (!args[0]) { out({ ok: false, reason: 'usage: graph file <path>' }); return 2; }
    const g = open(flags);
    const bad = guard(g); if (bad) { out(bad); return 1; }
    const rel = path.isAbsolute(args[0]) ? path.relative(g.root, args[0]) : path.normalize(args[0]);
    out({ ok: true, ...graph.fileInfo(g.v, rel.split(path.sep).join('/')) });
    return 0;
  });

  cmd('graph hot', 'The files this repo\'s tasks change and read most (from receipts and the gate log): graph hot [N] [--cwd DIR]', (args, flags) => {
    const cwd = cwdOf(flags);
    const ctx = work.context(cwd);
    if (ctx.config.graph && ctx.config.graph.enabled === false) { out({ ok: false, reason: 'graph.enabled is false in .sir/config.yaml' }); return 1; }
    out({ ok: true, files: graph.hot(ctx.runs, ctx.root, { limit: args[0] ? parseInt(args[0], 10) : 15 }) });
    return 0;
  });
};
