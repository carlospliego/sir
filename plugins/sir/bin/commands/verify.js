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
  cmd('verify plan', 'Verification plan for a task: per-AC method, changed files, trivial predicate', (args, flags) => {
    const ctx = work.context(cwdOf(flags));
    out(verify.plan(ctx, args[0], { cwd: flags.cwd && cwdOf(flags) !== ctx.root ? cwdOf(flags) : undefined }));
  });

  cmd('verify record', 'Record verdicts: verify record <ID> --json {results:[...], partial?:bool}', (args, flags) => {
    const ctx = work.context(cwdOf(flags));
    const inp = readInput(flags);
    if (!inp || !Array.isArray(inp.results)) throw new Error('--json {"results": [...]} required');
    const res = verify.record(ctx, args[0], inp, today());
    out(res);
    return res.all_pass ? 0 : 3;
  });

  cmd('verify quote-check', 'Is a quoted passage verbatim in a file (near a line)? verify quote-check --file F [--line N] --quote "..." [--cwd DIR]', (args, flags) => {
    const r = require('../../lib/quote').check({ cwd: cwdOf(flags), file: flags.file, line: flags.line ? parseInt(flags.line, 10) : null, quote: typeof flags.quote === 'string' ? flags.quote : '' });
    out(r);
    return r.ok ? 0 : 1;
  });

  cmd('verify history', 'All recorded verification runs for a task', (args, flags) => {
    out(verify.readAcs(work.context(cwdOf(flags)), args[0]));
  });

  cmd('return check', `Validate a subagent return: return check <${AGENTS.join('|')}> --json <text-or-json>`, (args, flags) => {
    const agent = args[0];
    if (!AGENTS.includes(agent)) throw new Error(`unknown agent "${agent}"`);
    const raw = flags.json === '-' ? require('fs').readFileSync(0, 'utf8') : flags.json;
    let value;
    try { value = typeof raw === 'string' ? extractJson(raw) : raw; } catch (e) { out({ ok: false, errors: [`not JSON: ${e.message}`] }); return 1; }
    const errors = schema.checkDef('returns', agent, value);
    out({ ok: errors.length === 0, errors, value });
    return errors.length ? 1 : 0;
  });
};

module.exports.extractJson = extractJson;
module.exports.AGENTS = AGENTS;
