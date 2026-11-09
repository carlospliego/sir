#!/usr/bin/env node
'use strict';
// SubagentStop: sir agents must end with a JSON block matching their return schema.
// One bounded retry (stop_hook_active) — after that the orchestrator treats it as malformed.
const { run } = require('./_io');
const schema = require('../../lib/schema');
const { extractJson, AGENTS } = require('../../bin/commands/verify');

function agentName(type) {
  const m = /^(?:sir:)?([a-z-]+)$/.exec(String(type || ''));
  return m && AGENTS.includes(m[1]) && String(type).startsWith('sir:') ? m[1] : null;
}

function decide(input) {
  if (input.stop_hook_active) return null;
  const agent = agentName(input.agent_type);
  if (!agent) return null;
  // Exactly one block: a second one (a self-correction) leaves the orchestrator two verdicts to choose from.
  const blocks = (String(input.last_assistant_message || '').match(/```(?:json)?\s*\n[\s\S]*?```/g) || []).length;
  if (blocks > 1) return { decision: 'block', reason: `[sir] Your final message has ${blocks} JSON blocks; it must be exactly one fenced JSON block matching the ${agent} return shape. If you changed your mind, reply with only the final one.` };
  let value;
  try { value = extractJson(input.last_assistant_message || ''); } catch (e) {
    return { decision: 'block', reason: `[sir] Your final message must be exactly one fenced JSON block matching the ${agent} return shape in your instructions (it did not parse: ${e.message}). Reply with only that block.` };
  }
  const errors = schema.checkDef('returns', agent, value);
  if (!errors.length) return null;
  return { decision: 'block', reason: `[sir] Your JSON return does not match the ${agent} schema: ${errors.slice(0, 5).join('; ')}. Reply with only the corrected JSON block.` };
}

if (require.main === module) run(decide);
module.exports = { decide, agentName };
