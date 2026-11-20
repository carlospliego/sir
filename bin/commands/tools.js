'use strict';
// Tools sir runs outside the OS sandbox for a build (listed in its excluded commands, lib/readiness.js).
module.exports = ({ cmd, out, cwdOf }) => {
  cmd('tools playwright-install', 'Install Playwright browsers outside the OS sandbox, whose proxy cuts large downloads short: tools playwright-install [chromium|firefox|webkit …] (default chromium). Installs the project\'s exact playwright-core version into .sir/runs/tools/ with install scripts off and runs that copy, never the project\'s code', (args, flags) => {
    const r = require('../../lib/stack').playwrightInstall(cwdOf(flags), args);
    out(r);
    return r.ok ? 0 : 1;
  });
};
