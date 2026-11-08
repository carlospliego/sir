'use strict';
const work = require('../../lib/work');
const spec = require('../../lib/spec');

module.exports = ({ cmd, out, cwdOf }) => {
  cmd('spec new', 'Scaffold a product spec (never overwrites): spec new <name> [--feature] → docs/<name>.md or docs/features/<name>.md', (args, flags) => {
    out(spec.scaffold(work.context(cwdOf(flags)).root, args[0], { feature: !!flags.feature }));
  });
  cmd('spec check', 'Check a product spec: required sections, numbered falsifiable requirements, design links (exit 1 on errors)', (args, flags) => {
    const r = spec.check(work.context(cwdOf(flags)).root, args[0] || '');
    out(r);
    return r.ok ? 0 : 1;
  });
};
