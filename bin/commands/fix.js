'use strict';
const fs = require('fs');
const path = require('path');
const work = require('../../lib/work');
const review = require('../../lib/review');
const fix = require('../../lib/fix');
const repo = require('../../lib/repo');

module.exports = ({ cmd, readInput, out, cwdOf }) => {
  cmd('fix prepare', 'Output dir + finding for a fix-author: fix prepare <profile> <run_id> <finding_id>', (args, flags) => {
    const ctx = work.context(cwdOf(flags));
    const [profile, runId, fid] = args;
    const file = path.join(ctx.runs, 'review', profile, runId, 'upheld.jsonl');
    const f = review.readJsonl(file).find((x) => x.id === fid);
    if (!f) throw new Error(`${fid} is not a validated finding of ${profile} run ${runId}`);
    const dir = path.join(ctx.runs, 'fix', runId);
    fs.mkdirSync(dir, { recursive: true });
    out({ finding: f, out_dir: path.relative(ctx.root, dir), test_command_hint: ctx.config.checks.test, repo_root: repo.mainRoot(ctx.root) });
  });

  cmd('fix apply', 'Apply a fix-author proposal red→green and commit on a fix branch (or with --here on the current non-default branch): fix apply <profile> <run_id> --json <fix-author return> [--here] [--dry-run]', (args, flags) => {
    const cwd = cwdOf(flags);
    const ctx = work.context(cwd);
    const [profile, runId] = args;
    let proposal = readInput(flags);
    if (typeof proposal === 'string') proposal = require('./verify').extractJson(proposal);
    if (!proposal || proposal.status !== 'ready') throw new Error('proposal must be a fix-author return with status "ready"');
    const f = review.readJsonl(path.join(ctx.runs, 'review', profile, runId, 'upheld.jsonl')).find((x) => x.id === proposal.finding_id);
    if (!f) throw new Error(`${proposal.finding_id} is not a validated finding of run ${runId}`);
    const r = fix.apply({ cwd: repo.worktreeRoot(cwd) || cwd, ctx, proposal, finding: f, dryRun: !!flags['dry-run'], here: !!flags.here });
    out(r);
    return r.ok ? 0 : 1;
  });
};
