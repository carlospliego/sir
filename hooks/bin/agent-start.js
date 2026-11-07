#!/usr/bin/env node
'use strict';
// PreToolUse: record that this session started a sir agent (Agent tool with a sir:* subagent_type),
// with the task that is active for it, so the Stop gate can wait on it. Never produces output.
const { run } = require('./_io');

function decide(input) {
  const ti = input.tool_input || {};
  if (!input.session_id || !(input.tool_name === 'Agent' || input.tool_name === 'Task')) return null;
  const agentRuns = require('../../lib/agent-runs');
  if (!agentRuns.isSirAgent(ti.subagent_type)) return null;
  const work = require('../../lib/work');
  let ctx;
  try { ctx = work.context(input.cwd || process.cwd()); } catch { return null; }
  const active = work.getActive(ctx);
  const mine = active && active.task_id && (!active.session_id || active.session_id === input.session_id);
  agentRuns.recordStart(ctx.runs, {
    session: input.session_id, type: ti.subagent_type, tool_use_id: input.tool_use_id || null, task: mine ? active.task_id : null,
  });
  return null;
}

if (require.main === module) run(decide);
module.exports = { decide };
