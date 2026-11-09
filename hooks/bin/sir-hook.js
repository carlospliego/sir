#!/usr/bin/env node
'use strict';
// Single hook dispatcher: one Node process per hook event runs every sir handler for it.
// Handlers run in order; the first non-null output is emitted. Tracing always runs last and
// never produces output. Handlers are required lazily so each event loads only what it needs.
//   node sir-hook.js <session-start|pre-tool|post-tool|post-tool-failure|stop|subagent-stop|pre-compact>
// Every handler fails safe (errors go to stderr, nothing to stdout) except the policy gate on
// pre-tool, which fails closed: unreadable input denies every call, and a gate error denies every
// tool outside READ_TOOLS. SIR_POLICY=off turns both off. Input on a stdin timeout
// (SIR_HOOK_STDIN_MS) counts as unreadable for the gate, but other events still get the buffered
// payload. Fail-closed denies are logged and built by _gate-log.js, the writer the gate uses.
const { run } = require('./_io');
const gateLog = require('./_gate-log');

const HANDLERS = {
  'session-start': ['./state-spine', './trace'],
  'pre-tool': ['./policy-gate', './handback-check', './model-route', './agent-start'],
  'post-tool': ['./context-monitor', './handback-done', './trace'],
  'post-tool-failure': ['./agent-end', './trace'],
  stop: ['./done-gate', './trace'],
  'subagent-stop': ['./return-validator', './agent-end', './trace'],
  'pre-compact': ['./pre-compact'],
};
const GATE = './policy-gate';
const BYPASS = ' Set SIR_POLICY=off to bypass.';

// Loaded defensively: if lib/policy itself is what is broken, the core read-only tools still pass.
function readTools() {
  try { return require('../../lib/policy').READ_TOOLS || new Set(['Read', 'Grep', 'Glob', 'LS']); } catch { return new Set(['Read', 'Grep', 'Glob', 'LS']); }
}

// A fail-closed deny, logged like every gate decision. It holds in every policy mode.
function logGateError(input, kind, message) {
  gateLog.logDecision(gateLog.sirRootFor(input), input, {
    class: 'gate-error', rule: kind, decision: 'deny', would_decision: 'deny', mode: 'any', policy_version: null, message,
  });
}

function dispatch(event, input, meta) {
  const names = HANDLERS[event];
  if (!names) throw new Error(`unknown hook event "${event}"`);
  input = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  const closed = event === 'pre-tool' && process.env.SIR_POLICY !== 'off';
  if (closed) {
    const kind = (meta && meta.inputError) || (typeof input.tool_name === 'string' && input.tool_name ? null : 'no-tool-name');
    if (kind) {
      logGateError(input, kind, 'hook input could not be read');
      return gateLog.deny(`Blocked by sir (hook input could not be read: ${kind}): the call cannot be checked, so every call is denied.${BYPASS}`);
    }
  }
  let output = null;
  for (const n of names) {
    try {
      const out = require(n).decide(input);
      if (out && !output) output = out;
    } catch (e) {
      const message = e && e.message ? e.message : String(e);
      process.stderr.write(`[sir hook] ${n}: ${message}\n`);
      // Only the policy gate fails closed; every other handler fails safe and the rest still run.
      if (closed && n === GATE && !readTools().has(input.tool_name)) {
        logGateError(input, 'gate-threw', message);
        return gateLog.deny(`Blocked by sir (gate error): ${message}. The sir policy gate failed, so this call was not checked.${BYPASS}`);
      }
    }
  }
  return output;
}

if (require.main === module) run((input, meta) => dispatch(process.argv[2], input, meta));
module.exports = { dispatch, HANDLERS };
