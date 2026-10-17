#!/usr/bin/env node
'use strict';
// SessionStart (startup | resume | clear | compact): inject the state spine.
const { run } = require('./_io');
const spine = require('../../lib/spine');

run((input) => {
  const text = spine.build(input.cwd || process.cwd());
  if (!text) return null;
  const header = input.source === 'compact'
    ? '[sir] Context was compacted. Durable state below is authoritative; re-read the task contract before acting.\n'
    : '';
  return { hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: header + text } };
});
