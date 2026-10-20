#!/usr/bin/env node
'use strict';
// PreToolUse: an agent spawn that leaves out its `model` or `effort` gets the one `sir models route`
// gives that agent (skills are told to pass both; this makes it hold when one forgets). A model the
// spawn names is kept (a roster entry's own model). It only fills in: it never approves or denies.
const { run } = require('./_io');
const models = require('../../lib/models');
const work = require('../../lib/work');

function decide(input) {
  if (input.tool_name !== 'Agent' && input.tool_name !== 'Task') return null;
  const ti = input.tool_input || {};
  if (!ti.subagent_type) return null;
  let ctx;
  try { ctx = work.context(input.cwd || process.cwd()); } catch { return null; }
  const r = models.route(ctx.config, ctx.kit);
  const fill = {};
  if (!ti.model && r.agents[ti.subagent_type]) fill.model = r.agents[ti.subagent_type];
  if (!ti.effort && r.effort[ti.subagent_type]) fill.effort = r.effort[ti.subagent_type];
  if (!Object.keys(fill).length) return null;
  return { hookSpecificOutput: { hookEventName: 'PreToolUse', updatedInput: { ...ti, ...fill } } };
}

if (require.main === module) run(decide);
module.exports = { decide };
