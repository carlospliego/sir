'use strict';
// Step bookkeeping for scripts/e2e.js, kept apart so it is unit-tested.

// The account's usage limit (not the case's own budget): the run is interrupted, not failed.
const LIMIT = /hit your (session|usage|weekly|daily)? ?limit|usage limit (reached|exceeded)|rate.?limit(ed)? .*resets?|limit · resets/i;

const results = (stdout) => String(stdout || '').split('\n').filter((l) => l.includes('"result"'))
  .map((l) => { try { return JSON.parse(l); } catch { return null; } })
  .filter((x) => x && x.type === 'result');

// A headless session re-invoked by background agents reports several results; the limit can land on
// any of them (the later ones are then empty), so any one counts.
function usageLimited(stdout, stderr) {
  const rs = results(stdout);
  return rs.some((x) => LIMIT.test(String(x.result || ''))) || LIMIT.test(String(stderr || '')) || (!rs.length && LIMIT.test(String(stdout || '')));
}

// A case's `interrupts` fire in order, each once: the next unfired one is armed on whichever session
// is running when its point comes (a scripted step or a resume), never on a /compact.
function armedInterrupt(interrupts, fired, prompt) {
  if (!interrupts || fired >= interrupts.length || String(prompt).startsWith('/compact')) return null;
  return interrupts[fired];
}

module.exports = { LIMIT, results, usageLimited, armedInterrupt };
