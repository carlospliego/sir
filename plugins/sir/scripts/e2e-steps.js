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

// When a usage limit resets, from its message ("resets 4:40pm (America/Denver)", "resets Oct 21, 5am
// (America/Denver)"): the next such wall-clock instant in that zone (the local zone if none), or null.
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
function zoneParts(t, tz) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }).formatToParts(new Date(t)).map((x) => [x.type, x.value]));
  return { y: +p.year, mo: +p.month - 1, d: +p.day, h: +p.hour % 24, mi: +p.minute, s: +p.second };
}
function inZone(tz, y, mo, d, h, mi) {
  const guess = Date.UTC(y, mo, d, h, mi);
  const z = zoneParts(guess, tz);
  const offset = Date.UTC(z.y, z.mo, z.d, z.h, z.mi, z.s) - guess;
  return guess - offset;
}
function resetAt(message, now = Date.now()) {
  const m = /resets\s+(?:([A-Za-z]{3})[a-z]*\s+(\d{1,2}),?\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)(?:\s*\(([^)]+)\))?/i.exec(String(message || ''));
  if (!m) return null;
  const tz = m[6] || Intl.DateTimeFormat().resolvedOptions().timeZone;
  try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); } catch { return null; }
  const h = (+m[3] % 12) + (m[5].toLowerCase() === 'pm' ? 12 : 0);
  const mi = +(m[4] || 0);
  const today = zoneParts(now, tz);
  if (m[1]) {
    const mo = MONTHS.indexOf(m[1].toLowerCase());
    if (mo < 0) return null;
    let t = inZone(tz, today.y, mo, +m[2], h, mi);
    if (t <= now) t = inZone(tz, today.y + 1, mo, +m[2], h, mi);
    return new Date(t);
  }
  let t = inZone(tz, today.y, today.mo, today.d, h, mi);
  if (t <= now) t = inZone(tz, today.y, today.mo, today.d + 1, h, mi);
  return new Date(t);
}

// --models implement=opus,check=opus: the case repo's `models` block (any existing one replaced), so a
// run records which model wrote and which judged. Aliases only, never a dated id.
const ROLES = ['orchestrate', 'implement', 'check'];
const ALIASES = ['sonnet', 'opus', 'haiku', 'fable', 'inherit'];
const LEVELS = ['low', 'medium', 'high', 'xhigh', 'max'];
const withModels = (config, spec) => withRoles(config, spec, 'models', ALIASES, 'alias');
const withEfforts = (config, spec) => withRoles(config, spec, 'effort', LEVELS, 'level');
function withRoles(config, spec, key, values, kind) {
  if (!spec) return config;
  const pairs = String(spec).split(',').map((p) => p.split('=').map((x) => x.trim()));
  for (const [role, v] of pairs) {
    if (!ROLES.includes(role)) throw new Error(`--${key === 'models' ? 'models' : 'efforts'}: unknown role "${role}" (${ROLES.join(', ')})`);
    if (!values.includes(v)) throw new Error(`--${key === 'models' ? 'models' : 'efforts'}: "${v}" is not a${kind === 'alias' ? 'n' : ''} ${kind} (${values.join(', ')})`);
  }
  const kept = [];
  let inModels = false;
  for (const line of String(config).split('\n')) {
    if (new RegExp(`^${key}:`).test(line)) { inModels = true; continue; }
    if (inModels && /^\S/.test(line)) inModels = false;
    if (!inModels) kept.push(line);
  }
  const body = kept.join('\n').replace(/\n*$/, '\n');
  return `${body}${key}:\n${pairs.map(([r, a]) => `  ${r}: ${a}\n`).join('')}`;
}

// The flags a continued case is re-run with: the case's settings, without the runner-level flags the
// parent handles (only the valued ones take the next argument with them).
function continueArgs(args, cases) {
  const valued = ['--parallel', '--json', '--runs', '--continue', '--max-waits', '--log'];
  return args.filter((a, i) => !cases.includes(a) && a !== '--auto-continue' && !valued.includes(a) && !valued.includes(args[i - 1]));
}

module.exports = { continueArgs, withModels, withEfforts, LIMIT, results, usageLimited, armedInterrupt, judgeContent, earlyStop, resetAt };
