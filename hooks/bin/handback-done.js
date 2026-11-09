#!/usr/bin/env node
'use strict';
// PostToolUse on SubagentHandback: a sir agent's valid return is on record the moment it is handed back. Its end
// goes to the agent log and, for a verifier or refuter, its verdict to .sir/runs/verdicts.jsonl (GAPS.md G1).
// SubagentStop can fire before Claude Code writes the handback to the agent's transcript, or give a transcript
// path that no longer exists once the session has entered a worktree; it then sees no return, so it could log
// nothing. agent-end and the return validator use this record, so nothing is lost or logged twice.
// Never produces output.
const { run } = require('./_io');

const HANDBACK = 'SubagentHandback';

function decide(input) {
  if (input.tool_name !== HANDBACK || !input.session_id) return null;
  const agentRuns = require('../../lib/agent-runs');
  if (!agentRuns.isSirAgent(input.agent_type)) return null;
  const validator = require('./return-validator');
  const agent = validator.agentName(input.agent_type);
  const message = (input.tool_input || {}).message;
  if (!agent || validator.problem(agent, message, 'handback message')) return null;
  let ctx;
  try { ctx = require('../../lib/work').context(input.cwd || process.cwd()); } catch { return null; }
  const rec = { session: input.session_id, type: input.agent_type, agent_id: input.agent_id || null };
  agentRuns.recordEnd(ctx.runs, { ...rec, via: 'handback' });
  if (rec.type === 'sir:ac-verifier' || rec.type === 'sir:ac-refuter') {
    try {
      const verdicts = require('../../lib/verdicts');
      if (!verdicts.logged(ctx.runs, rec)) verdicts.append(ctx.runs, { ...rec, agent_type: rec.type, ret: require('../../bin/commands/verify').extractJson(message) });
    } catch { /* never fails the tool */ }
  }
  return null;
}

if (require.main === module) run(decide);
module.exports = { decide };
