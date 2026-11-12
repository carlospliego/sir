'use strict';
// Shared by the PreToolUse policy gate (policy-gate.js) and the dispatcher's fail-closed path
// (sir-hook.js): the one writer of .sir/runs/policy-decisions.jsonl and the one builder of the
// PreToolUse decision envelope. It never loads lib/policy, so a broken policy still gets logged.
// Every record has the same fields; the input is summarized and redacted, and the log rotates to
// policy-decisions.jsonl.1 above 5 MB. Not a handler: the `_` prefix keeps test preloads off it.
const fs = require('fs');
const path = require('path');

const LOG = 'policy-decisions.jsonl';
const MAX_LOG_BYTES = 5 * 1024 * 1024;

const SECRET_PATTERNS = [
  [/(authorization:\s*(bearer|basic|token)\s+)\S+/gi, '$1***'],
  [/\b(ghp_|gho_|ghs_|ghu_|github_pat_|sk-|sk_live_|rk_live_|xox[abprs]-|AKIA|ASIA|AIza)[A-Za-z0-9_\-]{8,}/g, '$1***'],
  [/((?:password|passwd|pwd|token|secret|api[_-]?key|access[_-]?key)\s*[=:]\s*)("[^"]*"|'[^']*'|\S+)/gi, '$1***'],
];
function redact(s) { return SECRET_PATTERNS.reduce((acc, [re, rep]) => acc.replace(re, rep), String(s)); }

function summarize(toolName, toolInput) {
  const input = toolInput && typeof toolInput === 'object' ? toolInput : {};
  if (toolName === 'Bash') return redact(String(input.command || '')).slice(0, 500);
  for (const k of ['file_path', 'notebook_path', 'path', 'url', 'pattern']) if (input[k]) return `${k}=${redact(input[k])}`.slice(0, 300);
  return '';
}

// The sir root for a hook input's cwd, or null (outside sir repos nothing is written).
function sirRootFor(input) {
  try { return require('../../lib/repo').findSirRoot((input && input.cwd) || process.cwd()); } catch { return null; }
}

// Append one decision. r: {class, rule, decision, would_decision?, mode?, policy_version?, message? | reason?}.
// policy.evaluate names it `reason`; the dispatcher's fail-closed path names it `message`. Both are the text the agent saw.
function logDecision(sirRoot, input, r) {
  if (!sirRoot) return;
  try {
    const dir = path.join(sirRoot, '.sir', 'runs');
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, LOG);
    try { if (fs.statSync(file).size > MAX_LOG_BYTES) fs.renameSync(file, `${file}.1`); } catch { /* new log */ }
    const tool = typeof input.tool_name === 'string' && input.tool_name ? input.tool_name : null;
    fs.appendFileSync(file, JSON.stringify({
      ts: new Date().toISOString(), session: input.session_id || null, agent_type: input.agent_type || null,
      tool, input: summarize(tool, input.tool_input),
      class: r.class, rule: r.rule == null ? null : r.rule, decision: r.decision,
      would_decision: r.would_decision == null ? null : r.would_decision, mode: r.mode == null ? null : r.mode,
      policy_version: r.policy_version == null ? null : r.policy_version,
      message: (r.message != null ? r.message : r.reason) == null ? null : redact(r.message != null ? r.message : r.reason).slice(0, 300),
    }) + '\n');
  } catch { /* logging must never block */ }
}

// The PreToolUse hook output for a deny or ask decision.
function decision(permissionDecision, reason) {
  return { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision, permissionDecisionReason: reason } };
}
const deny = (reason) => decision('deny', reason);

module.exports = { logDecision, sirRootFor, decision, deny, redact, summarize, LOG, MAX_LOG_BYTES };
