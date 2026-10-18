#!/usr/bin/env node
'use strict';
// PreToolUse: the sir permission gate. Classifies every tool call against the merged policy and
// returns deny/ask with a reason, or nothing. It never returns "allow" (it can only tighten).
// Kill switch for humans: SIR_POLICY=off in the environment Claude Code was started with.
const fs = require('fs');
const path = require('path');
const { run } = require('./_io');
const policy = require('../../lib/policy');
const repo = require('../../lib/repo');

const SECRET_PATTERNS = [
  [/(authorization:\s*(bearer|basic|token)\s+)\S+/gi, '$1***'],
  [/\b(ghp_|gho_|ghs_|ghu_|github_pat_|sk-|sk_live_|rk_live_|xox[abprs]-|AKIA|ASIA|AIza)[A-Za-z0-9_\-]{8,}/g, '$1***'],
  [/((?:password|passwd|pwd|token|secret|api[_-]?key|access[_-]?key)\s*[=:]\s*)("[^"]*"|'[^']*'|\S+)/gi, '$1***'],
];
function redact(s) { return SECRET_PATTERNS.reduce((acc, [re, rep]) => acc.replace(re, rep), String(s)); }

function summarize(toolName, input) {
  if (toolName === 'Bash') return redact(String(input.command || '')).slice(0, 500);
  for (const k of ['file_path', 'notebook_path', 'path', 'url', 'pattern']) if (input[k]) return `${k}=${redact(input[k])}`.slice(0, 300);
  return '';
}

function log(r, input) {
  if (!r.sir_root) return;
  try {
    const dir = path.join(r.sir_root, '.sir', 'runs');
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, 'policy-decisions.jsonl');
    try { if (fs.statSync(file).size > 5 * 1024 * 1024) fs.renameSync(file, `${file}.1`); } catch { /* new log */ }
    fs.appendFileSync(file, JSON.stringify({
      ts: new Date().toISOString(), session: input.session_id || null, agent_type: input.agent_type || null,
      tool: input.tool_name, input: summarize(input.tool_name, input.tool_input || {}),
      class: r.class, rule: r.rule, decision: r.decision, would_decision: r.would_decision, mode: r.mode, policy_version: r.policy_version,
    }) + '\n');
  } catch { /* logging must never block */ }
}

function decide(input) {
  if (process.env.SIR_POLICY === 'off') return null;
  if (!input.tool_name) return null;
  const unsplit = input.tool_name === 'Bash' && policy.unsplitVariable(String((input.tool_input || {}).command || ''), process.env.SHELL);
  if (unsplit) {
    log({ sir_root: repo.findSirRoot(input.cwd || process.cwd()), class: 'unparseable', rule: 'zsh-unsplit-variable', decision: 'deny', would_decision: 'deny', mode: 'any' }, input);
    return { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: `Blocked by sir (this command cannot work): ${unsplit}` } };
  }
  const r = policy.evaluate({
    toolName: input.tool_name, toolInput: input.tool_input || {}, cwd: input.cwd || process.cwd(),
    sessionId: input.session_id, agentType: input.agent_type,
  });
  log(r, input);
  if (r.decision === 'none') return null;
  const prefix = r.decision === 'deny' ? 'Blocked by sir policy' : 'sir policy asks for confirmation';
  const tail = r.decision === 'deny' ? ' If this is genuinely needed, explain why and ask the user to run it themselves or adjust .sir/policy.yaml.' : '';
  return {
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      permissionDecision: r.decision,
      permissionDecisionReason: `${prefix} (${r.class}, mode ${r.mode}): ${r.reason}${r.repo_policy_error ? ' [note: .sir/policy.yaml is invalid; using plugin defaults]' : ''}${tail}`,
    },
  };
}

if (require.main === module) run(decide);
module.exports = { decide, redact };
