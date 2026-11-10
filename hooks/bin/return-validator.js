#!/usr/bin/env node
'use strict';
// SubagentStop: sir agents must end with a JSON block matching their return schema.
// One bounded retry (stop_hook_active) — after that the orchestrator treats it as malformed.
// An agent that returns through the SubagentHandback tool (Claude Code 2.1.319+) ends with an empty
// last_assistant_message: its return is the handed-back message, checked when it is handed back
// (decideHandback, on PreToolUse, where a denial still reaches the agent) and read from the transcript here.
const fs = require('fs');
const path = require('path');
const { run } = require('./_io');
const schema = require('../../lib/schema');
const { extractJson, AGENTS } = require('../../bin/commands/verify');

const HANDBACK = 'SubagentHandback';

function agentName(type) {
  const m = /^(?:sir:)?([a-z-]+)$/.exec(String(type || ''));
  return m && AGENTS.includes(m[1]) && String(type).startsWith('sir:') ? m[1] : null;
}

// The message of the last SubagentHandback call in a subagent transcript, or null.
function handbackMessage(file) {
  let text;
  try { text = fs.readFileSync(String(file || ''), 'utf8'); } catch { return null; }
  let found = null;
  for (const line of text.split('\n')) {
    if (!line.includes(HANDBACK)) continue;
    let e;
    try { e = JSON.parse(line); } catch { continue; }
    const content = e && e.type === 'assistant' && e.message && Array.isArray(e.message.content) ? e.message.content : [];
    for (const c of content) if (c && c.type === 'tool_use' && c.name === HANDBACK && c.input && typeof c.input.message === 'string') found = c.input.message;
  }
  return found;
}

// What the agent returned: its final message, or else what it handed back. via: 'message' | 'handback' | null.
function returnText(input) {
  const m = String(input.last_assistant_message || '');
  if (m.trim()) return { text: m, via: 'message' };
  const h = handbackMessage(input.agent_transcript_path);
  return h != null ? { text: h, via: 'handback' } : { text: '', via: null };
}

// What `sir review add` prints when it recorded a specialist's findings (lib/review.js).
const isReviewAck = (v) => !!v && typeof v === 'object' && v.ok === true && typeof v.specialist === 'string' && v.specialist !== '' && Number.isInteger(v.pass) && Array.isArray(v.added);

// What `sir review validate` prints when it recorded a validator's vote (lib/review.js validate): exactly this.
const isVoteAck = (v) => !!v && typeof v === 'object' && !Array.isArray(v) && v.ok === true && Number.isInteger(v.recorded) && v.recorded >= 1 && Object.keys(v).length === 2;

// Why `text` is not a valid `agent` return, or null when it is.
function problem(agent, text, where = 'final message') {
  // Exactly one block: a second one (a self-correction) leaves the orchestrator two verdicts to choose from.
  const blocks = (String(text || '').match(/```(?:json)?\s*\n[\s\S]*?```/g) || []).length;
  if (blocks > 1) return `[sir] Your ${where} has ${blocks} JSON blocks; it must be exactly one fenced JSON block matching the ${agent} return shape. If you changed your mind, give only the final one.`;
  let value;
  try { value = extractJson(text || ''); } catch (e) {
    return `[sir] Your ${where} must be exactly one fenced JSON block matching the ${agent} return shape in your instructions (it did not parse: ${e.message}). Give only that block.`;
  }
  // A review specialist records its findings with `sir review add`, which validates them, and returns only that
  // command's acknowledgement (agents/review-specialist.md). An acknowledgement that it failed is not a return.
  if (agent === 'review-specialist' && isReviewAck(value)) return null;
  // A review validator records its vote with `sir review validate`, which checks it against this same schema, and
  // returns only that command's acknowledgement (agents/review-validator.md). A failed or empty one is not a return.
  if (agent === 'review-validator' && isVoteAck(value)) return null;
  const errors = schema.checkDef('returns', agent, value);
  return errors.length ? `[sir] Your JSON return does not match the ${agent} schema: ${errors.slice(0, 5).join('; ')}. Give only the corrected JSON block.` : null;
}

// The return the validator accepts for this stop, parsed, or null.
function accepted(input) {
  const agent = agentName(input.agent_type);
  const { text } = returnText(input);
  if (!agent || problem(agent, text)) return null;
  return extractJson(text);
}

function handedBackHere(input) {
  try {
    const runs = require('../../lib/work').context(input.cwd || process.cwd()).runs;
    return require('../../lib/agent-runs').handedBack(runs, input.session_id, input.agent_id);
  } catch { return false; }
}

function decide(input) {
  if (input.stop_hook_active) return null;
  const agent = agentName(input.agent_type);
  if (!agent) return null;
  const r = returnText(input);
  // A handed-back return was checked at the handback; the agent has delivered it, so a block here cannot reach it.
  if (r.via === 'handback') return null;
  // The transcript may not hold the handback yet (or be where the stop says): its record at the handback counts.
  if (!r.text.trim() && handedBackHere(input)) return null;
  const reason = problem(agent, r.text);
  return reason ? { decision: 'block', reason } : null;
}

// PreToolUse on SubagentHandback: the same check, as a denial the agent can act on. Bounded like the stop-time
// retry: one denial per agent, then the handback goes through and the orchestrator treats it as malformed.
function decideHandback(input) {
  if (input.tool_name !== HANDBACK) return null;
  const agent = agentName(input.agent_type);
  if (!agent) return null;
  const reason = problem(agent, (input.tool_input || {}).message, 'handback message');
  if (!reason) return null;
  let runs;
  try { runs = require('../../lib/work').context(input.cwd || process.cwd()).runs; } catch { return null; }
  const file = path.join(runs, 'handback-retries.json');
  let seen = {};
  try { seen = JSON.parse(fs.readFileSync(file, 'utf8')) || {}; } catch { /* first one */ }
  const key = `${input.session_id || '-'}:${input.agent_id || input.agent_type}`;
  if (seen[key]) return null;
  seen[key] = new Date().toISOString();
  try { fs.mkdirSync(runs, { recursive: true }); fs.writeFileSync(file, JSON.stringify(seen) + '\n'); } catch { return null; }
  return require('./_gate-log').deny(reason);
}

if (require.main === module) run(decide);
module.exports = { decide, decideHandback, agentName, returnText, handbackMessage, problem, accepted };
