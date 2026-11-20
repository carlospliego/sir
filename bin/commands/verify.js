'use strict';
const work = require('../../lib/work');
const verify = require('../../lib/verify');
const schema = require('../../lib/schema');

const AGENTS = ['surveyor', 'implementer', 'ac-verifier', 'ac-refuter', 'review-specialist', 'review-validator', 'fix-author'];

// Extract the last fenced ```json block (or the whole text) and parse it.
function extractJson(text) {
  const blocks = [...String(text).matchAll(/```(?:json)?\s*\n([\s\S]*?)```/g)];
  const candidate = blocks.length ? blocks[blocks.length - 1][1] : String(text).trim();
  return JSON.parse(candidate);
}

module.exports = ({ cmd, readInput, out, cwdOf, today }) => {
  cmd('verify mutant', 'One mutated copy of the work directory, and a check run in it: verify mutant --file <rel> --find <text> --replace <text> [--check <name>] [--name <id>] [--cwd <work dir>] (or --json {file, find, replace, check, name}); find must occur once; the copy goes under $TMPDIR, the source is never touched; killed = the check failed there', (args, flags) => {
    const src = cwdOf(flags);
    const inp = { ...(readInput(flags) || {}) };
    for (const k of ['file', 'find', 'replace', 'check', 'name']) if (inp[k] === undefined && flags[k] !== undefined && flags[k] !== true) inp[k] = String(flags[k]);
    if (inp.replace === undefined && flags.replace === true) inp.replace = '';
    if (!inp.file || inp.find === undefined || inp.replace === undefined) { out({ ok: false, reason: 'usage: verify mutant --file <rel> --find <text> --replace <text> [--check <name>]' }); return 2; }
    const m = require('../../lib/mutant').make({ src, file: inp.file, find: inp.find, replace: inp.replace, name: inp.name || null });
    if (!m.ok) { out(m); return 1; }
    if (!inp.check) { out({ ...m, check: null, killed: null }); return 0; }
    const ctx = work.context(src);
    const command = (ctx.config.checks || {})[inp.check];
    if (!command) { out({ ...m, ok: false, reason: `checks.${inp.check} is not configured in .sir/config.yaml` }); return 1; }
    // Logs go under the copy, not .sir/runs: a read-only agent runs this.
    // A declared resource is locked in the main checkout's .sir/runs/locks, like every other run of the check.
    const checks = require('../../lib/checks');
    const r = checks.run({ name: inp.check, command, cwd: m.dir, logsDir: require('path').join(m.dir, '.sir-mutant-logs'), resources: (ctx.config.check_resources || {})[inp.check], locksDir: checks.locksDirOf(ctx.runs) });
    out({ ...m, check: { name: r.name, result: r.result, exit_code: r.exit_code, summary: r.summary, log: r.log, ...(r.error ? { error: r.error } : {}), ...(r.resources ? { resources: r.resources, waited_sec: r.waited_sec } : {}) }, killed: r.result === 'fail' ? true : r.result === 'pass' ? false : null });
    return 0;
  });

  cmd('verify plan', 'Verification plan for a task: per-AC method, changed files, trivial predicate', (args, flags) => {
    const ctx = work.context(cwdOf(flags));
    out(verify.plan(ctx, args[0], { cwd: flags.cwd && cwdOf(flags) !== ctx.root ? cwdOf(flags) : undefined }));
  });

  cmd('verify record', 'Record verdicts: verify record <ID> --json {results:[...], partial?:bool}, or verify record <ID> --from-log [--partial] [--json {adjudications?:[{index, refuter, why}], results?:[...]}] to build them from the logged verifier and refuter returns', (args, flags) => {
    const ctx = work.context(cwdOf(flags));
    let inp = readInput(flags);
    if (flags['from-log']) {
      const partial = !!(flags.partial || (inp && inp.partial));
      const given = inp || {};
      inp = { results: verify.fromLog(ctx, args[0], { results: given.results || [], adjudications: given.adjudications || [], partial }), partial };
    }
    if (!inp || !Array.isArray(inp.results)) throw new Error('--json {"results": [...]} required, or --from-log');
    const res = verify.record(ctx, args[0], inp, today());
    out(res);
    return res.all_pass ? 0 : 3;
  });

  cmd('verify history', 'All recorded verification runs for a task', (args, flags) => {
    out(verify.readAcs(work.context(cwdOf(flags)), args[0]));
  });

  cmd('return check', `Validate a subagent return: return check <${AGENTS.join('|')}> --json <text-or-json>`, (args, flags) => {
    const agent = args[0];
    if (!AGENTS.includes(agent)) throw new Error(`unknown agent "${agent}"`);
    const fsm = require('fs');
    const raw = flags.json === '-' ? fsm.readFileSync(0, 'utf8') : typeof flags.json === 'string' && !flags.json.trim().startsWith('{') && fsm.existsSync(flags.json) ? fsm.readFileSync(flags.json, 'utf8') : flags.json;
    let value;
    try { value = typeof raw === 'string' ? extractJson(raw) : raw; } catch (e) { out({ ok: false, errors: [`not JSON: ${e.message}`] }); return 1; }
    const errors = schema.checkDef('returns', agent, value);
    out({ ok: errors.length === 0, errors, value });
    return errors.length ? 1 : 0;
  });
};

module.exports.extractJson = extractJson;
module.exports.AGENTS = AGENTS;
