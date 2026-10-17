#!/usr/bin/env node
'use strict';
// PostToolUse / PostToolUseFailure / SubagentStop / Stop / SessionStart (async): append a trace span.
const { run } = require('./_io');
const trace = require('../../lib/trace');

run((input) => { trace.span(input); return null; });
