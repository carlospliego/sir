'use strict';
const work = require('../../lib/work');
const gitinfo = require('../../lib/gitinfo');
const repo = require('../../lib/repo');

module.exports = ({ cmd, out, cwdOf }) => {
  cmd('git preflight', 'Sync pre-flight: branch vs upstream, dirty files outside sir state (--no-fetch to skip fetch)', (args, flags) => {
    const cwd = cwdOf(flags);
    let workDir = 'work';
    try { workDir = work.context(cwd).config.paths.work; } catch { /* default */ }
    const r = gitinfo.preflight(cwd, { work: workDir, fetch: !flags['no-fetch'] });
    let def = 'main';
    try { def = work.context(cwd).config.project.default_branch; } catch { def = repo.detectDefaultBranch(cwd); }
    out({ ...r, default_branch: def, on_default_branch: r.branch === def });
  });
  cmd('git work-branch', 'Switch off the default branch onto the kit work branch (isolation: branch), or onto --name <branch>; without --name, no-op on any other branch', (args, flags) => {
    out(require('../../lib/checkpoint').workBranch(work.context(cwdOf(flags)), { name: flags.name || null }));
  });
  cmd('git checkpoint', 'Commit the task gate checkpoint paths as a rollback point: git checkpoint <ID> [--message M] (never on the default branch)', (args, flags) => {
    if (!args[0] || !/^[A-Z][A-Z0-9]{1,9}-\d{2,6}$/.test(args[0])) throw new Error('usage: git checkpoint <ID> [--message M]');
    out(require('../../lib/checkpoint').checkpoint(work.context(cwdOf(flags)), args[0], { message: typeof flags.message === 'string' ? flags.message.replace(/[\r\n]+/g, ' ').slice(0, 120) : null }));
  });
  cmd('git changed', 'Files changed since a base commit, incl. uncommitted: git changed [--base SHA] [--cwd DIR]', (args, flags) => {
    out(gitinfo.diffStat(cwdOf(flags), flags.base || null));
  });
};
