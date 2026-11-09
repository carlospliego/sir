#!/usr/bin/env node
'use strict';
// PreToolUse: a sir agent handing back its return (SubagentHandback) must hand back exactly one JSON block that
// matches its return schema. The check lives in return-validator.js, which also runs it at SubagentStop.
const { run } = require('./_io');
const { decideHandback } = require('./return-validator');

const decide = (input) => decideHandback(input);

if (require.main === module) run(decide);
module.exports = { decide };
