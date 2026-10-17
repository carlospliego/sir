#!/usr/bin/env node
'use strict';
// PostToolUse / PostToolUseFailure / SubagentStop / Stop / SessionStart: append a trace span.
const { run } = require('./_io');

function decide(input) { require('../../lib/trace').span(input); return null; }

if (require.main === module) run(decide);
module.exports = { decide };
