'use strict';
const path = require('path');
const detect = require('../../lib/detect');
const init = require('../../lib/init');
const repo = require('../../lib/repo');
const kits = require('../../lib/kits');
const config = require('../../lib/config');

module.exports = ({ cmd, readInput, out, cwdOf }) => {
  const rootOf = (flags) => repo.worktreeRoot(cwdOf(flags)) || cwdOf(flags);
  // --kit <id> (bundled, or vendored with `sir kit add`), else the configured kit, else the default.
  const kitOf = (root, flags) => {
    let id = flags.kit;
    if (!id) { try { const l = config.load(root, { strict: false }); id = l && l.config.kit; } catch { /* invalid config: default */ } }
    return kits.load(root, id || kits.DEFAULT_ID);
  };

  cmd('init detect', 'Detect the repo and propose kit checks/versioning/prefix (JSON): init detect [--kit ID]', (args, flags) => {
    const root = rootOf(flags);
    out(detect.detect(root, kitOf(root, flags)));
  });

  cmd('init apply', 'Scaffold .sir/, work/ and the kit scaffold from detection + --json answers (never overwrites): init apply [--kit ID]', (args, flags) => {
    const root = rootOf(flags);
    const answers = readInput(flags) || {};
    const kit = kitOf(root, flags);
    const res = init.apply(root, detect.detect(root, kit), answers, kit);
    require('../../lib/env').write(root);
    out({ root, created: res.created, updated: res.updated, kept: res.kept, config: res.config });
  });

  cmd('init verify', 'On-disk check of every init artifact (exit 1 if any missing)', (args, flags) => {
    const res = init.verify(rootOf(flags));
    out(res);
    return res.ok ? 0 : 1;
  });
};
