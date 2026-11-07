'use strict';
const work = require('../../lib/work');
const gitinfo = require('../../lib/gitinfo');
const repo = require('../../lib/repo');

module.exports = ({ cmd, out, cwdOf }) => {
  cmd('git preflight', 'Sync pre-flight: branch vs upstream, tracked changes outside sir state (dirty_outside_sir) and untracked files outside it (untracked_outside_sir) (--no-fetch to skip fetch)', (args, flags) => {
    const cwd = cwdOf(flags);
    let workDir = 'work';
    try { workDir = work.context(cwd).config.paths.work; } catch { /* default */ }
    const r = gitinfo.preflight(cwd, { work: workDir, fetch: !flags['no-fetch'] });
    let def = 'main';
    try { def = work.context(cwd).config.project.default_branch; } catch { def = repo.detectDefaultBranch(cwd); }
    out({ ...r, default_branch: def, on_default_branch: r.branch === def });
  });
  cmd('git changed', 'Files changed since a base commit, incl. uncommitted: git changed [--base SHA] [--cwd DIR]', (args, flags) => {
    out(gitinfo.diffStat(cwdOf(flags), flags.base || null));
  });
};
