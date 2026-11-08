'use strict';
const path = require('path');
const detect = require('../../lib/detect');
const init = require('../../lib/init');
const repo = require('../../lib/repo');

module.exports = ({ cmd, readInput, out, cwdOf }) => {
  const rootOf = (flags) => repo.worktreeRoot(cwdOf(flags)) || cwdOf(flags);

  cmd('init detect', 'Detect the repo and propose checks/versioning/prefix (JSON)', (args, flags) => {
    const root = rootOf(flags);
    out(detect.detect(root));
  });

  cmd('init apply', 'Scaffold .sir/ and work/ from detection + --json answers (never overwrites)', (args, flags) => {
    const root = rootOf(flags);
    const answers = readInput(flags) || {};
    const res = init.apply(root, detect.detect(root), answers);
    const cc = require('../../lib/ccversion');
    const version = cc.message(cc.check());
    out({ root, created: res.created, updated: res.updated, kept: res.kept, config: res.config, ...(version ? { warnings: [version] } : {}) });
  });

  cmd('init verify', 'On-disk check of every init artifact (exit 1 if any missing)', (args, flags) => {
    const res = init.verify(rootOf(flags));
    out(res);
    return res.ok ? 0 : 1;
  });
};
