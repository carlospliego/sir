#!/usr/bin/env node
'use strict';
// Single hook dispatcher: one Node process per hook event runs every sir handler for it.
// Handlers run in order; the first non-null output is emitted. Tracing always runs last and
// never produces output. Handlers are required lazily so each event loads only what it needs.
//   node sir-hook.js <session-start|pre-tool|post-tool|post-tool-failure|stop|subagent-stop|pre-compact|stop-failure>
const { run } = require('./_io');

const HANDLERS = {
  'session-start': ['./state-spine', './trace'],
  'pre-tool': ['./policy-gate'],
  'post-tool': ['./context-monitor', './trace'],
  'post-tool-failure': ['./trace'],
  stop: ['./done-gate', './trace'],
  'subagent-stop': ['./return-validator', './trace'],
  'pre-compact': ['./pre-compact'],
  'stop-failure': ['./limit-continue'],
};

function dispatch(event, input) {
  const names = HANDLERS[event];
  if (!names) throw new Error(`unknown hook event "${event}"`);
  let output = null;
  for (const n of names) {
    try {
      const out = require(n).decide(input);
      if (out && !output) output = out;
    } catch (e) {
      // One failing handler must not stop the others (the gate fails safe inside its own module).
      process.stderr.write(`[sir hook] ${n}: ${e && e.message ? e.message : e}\n`);
    }
  }
  return output;
}

if (require.main === module) run((input) => dispatch(process.argv[2], input));
module.exports = { dispatch, HANDLERS };
