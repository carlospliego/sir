'use strict';
const fs = require('fs');
const path = require('path');
const work = require('../../lib/work');
const review = require('../../lib/review');
const repo = require('../../lib/repo');

function ctxOf(cwd) {
  const c = work.context(cwd);
  return { root: c.root, runs: c.runs, defaultBranch: c.config.project.default_branch, work: c.config.paths.work, ctx: c };
}

function parseJsonInput(flags, readInput) {
  if (flags.json === '-' || flags.json === true) {
    const raw = fs.readFileSync(0, 'utf8');
    const { extractJson } = require('./verify');
    return extractJson(raw);
  }
  return readInput(flags);
}

module.exports = ({ cmd, readInput, out, cwdOf }) => {
  cmd('review init', 'Start a review run: review init <profile> [--all | --paths a,b | --task ID | --spec SLUG | --base SHA] [--lite | --full]', (args, flags) => {
    const cwd = cwdOf(flags);
    const c = ctxOf(cwd);
    let kind = 'diff';
    let paths = [];
    let base = flags.base || null;
    let where = c.root;
    if (flags.all) kind = 'all';
    if (flags.paths) { kind = 'paths'; paths = String(flags.paths).split(',').map((s) => s.trim()).filter(Boolean); }
    if (flags.spec) {
      // Document reviews of a /sir:plan feature: spec review = spec.md; plan review = plan.md + tasks.json (+ spec as reference).
      const d = `${c.work}/specs/${flags.spec}`;
      kind = 'paths';
      paths = (args[0] === 'plan' ? ['plan.md', 'tasks.json', 'spec.md'] : ['spec.md']).map((f) => `${d}/${f}`).filter((p) => fs.existsSync(path.join(c.root, p)));
      if (!paths.length) throw new Error(`no planning docs under ${d}`);
    }
    if (flags.task) {
      const st = work.getRunState(c.ctx, flags.task) || {};
      if (st.worktree && fs.existsSync(st.worktree)) where = st.worktree;
      base = st.base_commit || base;
    }
    const lite = flags.lite ? true : flags.full ? false : null;
    const profiles = review.listProfiles(c.ctx.kit);
    const profileId = args[0] || (profiles.includes('code') ? 'code' : null);
    if (!profileId) throw new Error(`name a review profile (kit ${c.ctx.kit.id}: ${profiles.join(', ')})`);
    const meta = review.init({ cwd: where, runsRoot: c.runs, profileId, kind, paths, base, lite, defaultBranch: c.defaultBranch, work: c.work, kit: c.ctx.kit, context: c.ctx.config.context || {} });
    out({ run_id: meta.run_id, ...(meta.reused ? { reused: true } : {}), profile: meta.profile, scope: { kind: meta.scope.kind, base: meta.scope.base, files: meta.scope.files.length, list: meta.scope.files.slice(0, 50) },
      lite: meta.lite, signals: meta.signals, specialists: meta.specialists.map((s) => ({ id: s.id, loop: s.loop, brief: s.brief, agent: s.agent || 'sir:review-specialist', ...(s.model ? { model: s.model } : {}), ...(s.chunk_size ? { chunk_size: s.chunk_size } : {}) })), skipped: meta.skipped,
      prepass: meta.prepass.map((p) => ({ name: p.name, available: p.available, relevant: p.relevant })), estimate: meta.estimate, known_root_issues: meta.known_root_issues, cwd: meta.cwd });
  });

  cmd('review profiles', 'Review profiles the active kit provides', (args, flags) => {
    const c = ctxOf(cwdOf(flags));
    out({ kit: c.ctx.kit.id, profiles: review.listProfiles(c.ctx.kit) });
  });

  cmd('review chunks', 'Chunks for a chunked specialist, in order, with the stored handoff and the next chunk: review chunks <profile> <run_id> <specialist>', (args, flags) => {
    const c = ctxOf(cwdOf(flags));
    out(review.chunks({ runsRoot: c.runs, profileId: args[0], id: args[1] || review.latestRun(c.runs, args[0]), specialist: args[2] }));
  });

  cmd('review seed', 'Set a chunked specialist starting handoff before its first chunk: review seed <profile> <run_id> <specialist> --json -', (args, flags) => {
    const c = ctxOf(cwdOf(flags));
    out(review.seed({ runsRoot: c.runs, profileId: args[0], id: args[1], specialist: args[2], handoff: parseJsonInput(flags, readInput) }));
  });

  cmd('review prepass', 'Run available deterministic tools for a run: review prepass <profile> <run_id>', (args, flags) => {
    const c = ctxOf(cwdOf(flags));
    out(review.prepass({ runsRoot: c.runs, profileId: args[0], id: args[1] || review.latestRun(c.runs, args[0]) }));
  });

  cmd('review add', 'Record one specialist return: review add <profile> <run_id> --json - (the agent output)', (args, flags) => {
    const c = ctxOf(cwdOf(flags));
    const ret = parseJsonInput(flags, readInput);
    const r = review.addFindings({ runsRoot: c.runs, profileId: args[0], id: args[1], ret });
    out(r);
    return r.ok ? 0 : 1;
  });

  cmd('review consolidate', 'Dedupe findings, suppress ledger-known ones, list what needs validation', (args, flags) => {
    const c = ctxOf(cwdOf(flags));
    out(review.consolidate({ runsRoot: c.runs, profileId: args[0], id: args[1] }));
  });

  cmd('review validate', 'Record validator votes: review validate <profile> <run_id> --json [{finding_id, upheld, proof, severity?}]', (args, flags) => {
    const c = ctxOf(cwdOf(flags));
    let votes = parseJsonInput(flags, readInput);
    if (!Array.isArray(votes)) votes = [votes];
    const r = review.validate({ runsRoot: c.runs, profileId: args[0], id: args[1], votes });
    out(r);
    return r.ok ? 0 : 1;
  });

  cmd('review report', 'Write REVIEW-REPORT.md (validated findings only) and update the ledger', (args, flags) => {
    const c = ctxOf(cwdOf(flags));
    const r = review.report({ runsRoot: c.runs, profileId: args[0], id: args[1] });
    out({ ...r, report: path.relative(c.root, r.report) });
  });

  cmd('review findings', 'Upheld findings of a run (for /sir:fix): review findings <profile> [run_id] [--min high]', (args, flags) => {
    const c = ctxOf(cwdOf(flags));
    const id = args[1] || review.latestRun(c.runs, args[0]);
    if (!id) throw new Error(`no ${args[0]} review runs yet`);
    const file = path.join(c.runs, 'review', args[0], id, 'upheld.jsonl');
    if (!fs.existsSync(file)) throw new Error(`run ${id} has no report yet (run review report first)`);
    const min = review.SEV.indexOf(flags.min || 'info');
    out({ run_id: id, findings: review.readJsonl(file).filter((f) => review.SEV.indexOf(f.severity) >= min) });
  });
};
