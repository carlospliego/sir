#!/usr/bin/env node
'use strict';
// PostToolUse: warn the agent when context runs low so it checkpoints durable state first.
const fs = require('fs');
const { run } = require('./_io');
const ctxmod = require('../../lib/context');
const config = require('../../lib/config');

function decide(input) {
  if (!input.session_id) return null;
  // Inside a subagent the session's figures are not the subagent's own context; warning there only
  // tells a fresh agent to stop.
  if (input.agent_id || input.agent_type) return null;
  let cfg = config.DEFAULTS;
  try { const l = config.load(input.cwd || process.cwd(), { strict: false }); if (l) cfg = l.config; } catch { /* defaults */ }
  const est = ctxmod.fromBridge(input.session_id) || ctxmod.fromTranscript(input.transcript_path, cfg.context.window_tokens);
  if (!est) return null;
  let prev = null;
  try { prev = JSON.parse(fs.readFileSync(ctxmod.statePath(input.session_id), 'utf8')); } catch { /* first call */ }
  const d = ctxmod.decide(est.remaining_pct, prev, { warnPct: cfg.context.warn_remaining_pct, criticalPct: cfg.context.critical_remaining_pct });
  try { fs.writeFileSync(ctxmod.statePath(input.session_id), JSON.stringify(d.state)); } catch { /* tmp not writable */ }
  if (!d.warn) return null;
  const msg = d.level === 'critical'
    ? `[sir] CRITICAL: ~${est.remaining_pct}% context remaining. Do not start new work. Checkpoint now: record progress in the task contract and run state (sir task state <ID> --json {"step": ...}), then tell the user to run /compact. The state spine restores task state after compaction.`
    : `[sir] WARNING: ~${est.remaining_pct}% context remaining. Finish the current step, then checkpoint durable state (task contract + sir task state) before starting anything new.`;
  return { hookSpecificOutput: { hookEventName: 'PostToolUse', additionalContext: msg } };
}

if (require.main === module) run(decide);
module.exports = { decide };
