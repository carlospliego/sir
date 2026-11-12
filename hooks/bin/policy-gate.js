#!/usr/bin/env node
'use strict';
// PreToolUse: the sir permission gate. Classifies every tool call against the merged policy and
// returns deny/ask with a reason, or nothing. It never returns "allow" (it can only tighten).
// Kill switch for humans: SIR_POLICY=off in the environment Claude Code was started with.
// Decisions are logged and envelopes built by _gate-log.js, the writer the dispatcher shares.
const { run } = require('./_io');
const gateLog = require('./_gate-log');
const policy = require('../../lib/policy');

const { redact } = gateLog;

function decide(input) {
  if (process.env.SIR_POLICY === 'off') return null;
  if (!input.tool_name) return null;
  const unsplit = input.tool_name === 'Bash' && policy.unsplitVariable(String((input.tool_input || {}).command || ''), process.env.SHELL);
  if (unsplit) {
    gateLog.logDecision(gateLog.sirRootFor(input), input, { class: 'unparseable', rule: 'zsh-unsplit-variable', decision: 'deny', would_decision: 'deny', mode: 'any', message: unsplit });
    return gateLog.deny(`Blocked by sir (this command cannot work): ${unsplit}`);
  }
  const r = policy.evaluate({
    toolName: input.tool_name, toolInput: input.tool_input || {}, cwd: input.cwd || process.cwd(),
    sessionId: input.session_id, agentType: input.agent_type, agentId: input.agent_id || null,
  });
  gateLog.logDecision(r.sir_root, input, r);
  if (r.lane_bind && r.decision !== 'deny' && r.sir_root) { try { policy.bindLane(r.sir_root, r.lane_bind); } catch { /* the next write re-binds */ } }
  if (r.decision === 'none') return null;
  const prefix = r.decision === 'deny' ? 'Blocked by sir policy' : 'sir policy asks for confirmation';
  const tail = r.decision === 'deny' ? ' If this is genuinely needed, explain why and ask the user to run it themselves or adjust .sir/policy.yaml.' : '';
  return gateLog.decision(r.decision,
    `${prefix} (${r.class}, mode ${r.mode}): ${r.reason}${r.repo_policy_error ? ' [note: .sir/policy.yaml is invalid; using plugin defaults]' : ''}${tail}`);
}

if (require.main === module) run(decide);
module.exports = { decide, redact };
