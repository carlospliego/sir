'use strict';
// Step bookkeeping for scripts/e2e.js, kept apart so it is unit-tested.

// The account's usage limit (not the case's own budget): the run is reported as interrupted, not failed.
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

// What an llm grader's judge reads. A file (a report, a spec) is shown whole: cutting it would
// hide its beginning. Past what one
// judge can read it is an error, never silently cut. Logs (last message, results, trace) keep their tail.
const FILE_MAX = 600000;
const LOG_MAX = 60000;
function judgeContent(text, target) {
  const s = String(text || '');
  if (target && target.source === 'file') return s.length > FILE_MAX ? { error: `${target.path} is ${s.length} chars, over the ${FILE_MAX} one judge reads; split the grader` } : { text: s };
  return { text: s.slice(-LOG_MAX) };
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

module.exports = { withModels, withEfforts, LIMIT, results, usageLimited, judgeContent };
