'use strict';
const spine = require('../../lib/spine');

module.exports = ({ cmd, out, cwdOf }) => {
  cmd('spine', 'Print the state spine injected at session start / after compaction', (args, flags) => {
    const s = spine.build(cwdOf(flags));
    out(s || '[sir] not initialized in this repo (run /sir:init to enable).');
  });
};
