#!/usr/bin/env node
'use strict';
// SessionStart (startup | resume | clear | compact): inject the state spine, and record where the
// core CLI lives (.sir/runs/env.json) so kit plugins — which cannot see this plugin's files — can call it.
const { run } = require('./_io');
const spine = require('../../lib/spine');

function decide(input) {
  const cwd = input.cwd || process.cwd();
  require('../../lib/env').writeFor(cwd);
  const text = spine.build(cwd);
  if (!text) return null;
  const header = input.source === 'compact'
    ? '[sir] Context was compacted. Durable state below is authoritative; re-read the task contract before acting.\n'
    : '';
  return { hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: header + text } };
}

if (require.main === module) run(decide);
module.exports = { decide };
