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

// What an llm grader's judge reads. A file (a manuscript, a report) is shown whole: cutting it would
// hide its beginning (a long book's early chapters) and fail the spec it delivers. Past what one
// judge can read it is an error, never silently cut. Logs (last message, results, trace) keep their tail.
const FILE_MAX = 600000;
const LOG_MAX = 60000;
function judgeContent(text, target) {
  const s = String(text || '');
  if (target && target.source === 'file') return s.length > FILE_MAX ? { error: `${target.path} is ${s.length} chars, over the ${FILE_MAX} one judge reads; split the grader` } : { text: s };
  return { text: s.slice(-LOG_MAX) };
}

// A session stopped early when it ended on its own while the case's loop was mid-run (its idle file
// exists and does not match). Before the loop's state exists there is no loop to stop: a planning
// session (spec, outline) that ends as asked is not an early stop.
function earlyStop({ end, prompt, idle, read, done }) {
  if (end !== 'success' || !idle || String(prompt).startsWith('/compact') || done) return false;
  const text = read(idle.path);
  return text != null && !new RegExp(idle.pattern).test(text);
}

module.exports = { LIMIT, results, usageLimited, armedInterrupt, judgeContent, earlyStop };
