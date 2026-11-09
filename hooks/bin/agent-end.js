#!/usr/bin/env node
'use strict';
// SubagentStop / PostToolUseFailure: record that a sir agent this session started has ended, for
// the Stop gate. A SubagentStop the return validator sends back is not an end (the agent goes on to
// fix its return). A failed Agent launch ends the start with the same tool_use_id. Never produces output.
const { run } = require('./_io');

function decide(input) {
  if (!input.session_id) return null;
  const agentRuns = require('../../lib/agent-runs');
  let rec;
  if (input.tool_name) {
    // PostToolUseFailure: only a failed launch of a sir agent.
    const ti = input.tool_input || {};
    if (!agentRuns.AGENT_TOOLS.has(input.tool_name) || !agentRuns.isSirAgent(ti.subagent_type) || !input.tool_use_id) return null;
    rec = { session: input.session_id, tool_use_id: input.tool_use_id };
  } else {
    if (!agentRuns.isSirAgent(input.agent_type)) return null;
    if (require('./return-validator').decide(input)) return null;
    rec = { session: input.session_id, type: input.agent_type, agent_id: input.agent_id || null };
  }
  let ctx;
  try { ctx = require('../../lib/work').context(input.cwd || process.cwd()); } catch { return null; }
  agentRuns.recordEnd(ctx.runs, rec);
  // A verifier or refuter return that passed the validator goes on record now, so a catch the session repairs
  // before `sir verify record` still reaches acs.json (GAPS.md G1).
  if (rec.type === 'sir:ac-verifier' || rec.type === 'sir:ac-refuter') {
    try {
      // Its final message, or what it handed back (SubagentHandback), once the validator accepts it.
      const ret = require('./return-validator').accepted(input);
      const verdicts = require('../../lib/verdicts');
      if (ret && !verdicts.logged(ctx.runs, rec)) verdicts.append(ctx.runs, { session: rec.session, agent_type: rec.type, agent_id: rec.agent_id, ret });
    } catch { /* never fails the stop */ }
  }
  // An implementer that stopped gives up its worktree lane, so a fresh implementer can repair that task (G19).
  if (rec.type === 'sir:implementer' && rec.agent_id) { try { require('../../lib/policy').releaseLane(ctx.root, { session: rec.session, agent: rec.agent_id }); } catch { /* no lanes */ } }
  return null;
}

if (require.main === module) run(decide);
module.exports = { decide };
