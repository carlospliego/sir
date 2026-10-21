'use strict';
// Independent AC verification bookkeeping: plan the verification, record verdicts with evidence.
// The judging itself is done by separate read-only agents; this module never decides a verdict
// except for deterministic `enumerate:` gates.
const fs = require('fs');
const path = require('path');
const work = require('./work');
const task = require('./task');
const schema = require('./schema');
const gitinfo = require('./gitinfo');
const glob = require('./glob');
const kits = require('./kits');

// Trivial = we KNOW the change is small and of a kind the active kit calls trivial (software: one
// small doc edit). No rule (null) means nothing is trivial. An empty or unknown change set (no base
// commit recorded, or the work is already committed) is never trivial: it gets full verification.
function trivialPredicate(stat, { baseKnown = true, rule = kits.trivialRule(kits.load(null, kits.DEFAULT_ID)) } = {}) {
  if (!rule || !baseKnown || !stat.files.length) return false;
  return stat.files.length <= (rule.max_files || 1) && stat.added + stat.removed <= (rule.max_lines || 10) && stat.files.every((f) => (rule.paths || []).some((g) => glob.match(g, f)));
}

function plan(ctx, id, { cwd } = {}) {
  const t = work.load(ctx, id);
  if (!t.parsed) throw new Error(`no contract for ${id}`);
  if (t.lint.errors.length) throw new Error(`contract has lint errors: ${t.lint.errors.join('; ')}`);
  const state = work.getRunState(ctx, id) || {};
  const where = cwd || state.worktree || ctx.root;
  const stat = gitinfo.diffStat(where, state.base_commit, { work: ctx.config.paths.work });
  const trivial = trivialPredicate(stat, { baseKnown: !!state.base_commit, rule: kits.trivialRule(ctx.kit) });
  return {
    id,
    title: t.parsed.title,
    goal: t.parsed.goal,
    cwd: where,
    base_commit: state.base_commit || null,
    changed: stat,
    trivial,
    judge: (ctx.kit.verify || {}).judge || 'evidence',
    acs: t.parsed.acceptance_criteria.map((a) => ({
      index: a.index,
      text: a.text,
      method: a.enumerate ? 'enumerate' : trivial ? 'trivial' : 'verifier+refuter',
      enumerate: a.enumerate || null,
    })),
  };
}

function acsPath(ctx, id) {
  const file = work.taskFile(ctx, id);
  return path.join(path.dirname(file || path.join(ctx.paths.tasks, `${id}.md`)), `${id}.acs.json`);
}

function readAcs(ctx, id) {
  try { return JSON.parse(fs.readFileSync(acsPath(ctx, id), 'utf8')); } catch { return { task_id: id, runs: [] }; }
}

function record(ctx, id, { results, partial = false, commit = null }, date) {
  const t = work.load(ctx, id);
  if (!t.parsed) throw new Error(`no contract for ${id}`);
  const n = t.parsed.acceptance_criteria.length;
  const acs = readAcs(ctx, id);
  let merged = results;
  if (partial) {
    const last = acs.runs.length ? acs.runs[acs.runs.length - 1].results : [];
    const byIdx = new Map(last.map((r) => [r.index, r]));
    for (const r of results) byIdx.set(r.index, r);
    merged = [...byIdx.values()];
  }
  merged = merged.slice().sort((a, b) => a.index - b.index);
  // Kits that judge by quote (e.g. prose): every PASS must rest on a verbatim passage. A missing,
  // paraphrased or misplaced quote turns the PASS into a FAIL — the tool decides, not the agent.
  if (((ctx.kit && ctx.kit.verify) || {}).judge === 'quote') {
    const state = work.getRunState(ctx, id) || {};
    const where = state.worktree || ctx.root;
    for (const r of merged) {
      if (r.verdict !== 'PASS' || r.method === 'enumerate' || !results.includes(r)) continue;
      const qc = require('./quote').check({ cwd: where, file: r.file, line: r.line, quote: r.quote });
      r.quote_check = qc.ok ? 'passed' : 'failed';
      if (!qc.ok) { r.verdict = 'FAIL'; r.evidence = `[quote check failed: ${qc.reason}] ${r.evidence || ''}`; }
    }
  }
  const idx = merged.map((r) => r.index);
  const missing = [];
  for (let i = 1; i <= n; i++) if (!idx.includes(i)) missing.push(i);
  if (missing.length) throw new Error(`no verdict for AC${missing.join(', AC')} (every AC needs a verdict; use partial to re-verify a subset)`);
  if (idx.some((i) => i < 1 || i > n) || new Set(idx).size !== idx.length) throw new Error(`AC indexes must be unique and within 1..${n}`);
  for (const r of merged) {
    if (r.verdict === 'PASS' && r.method === 'verifier+refuter' && !r.refuter) throw new Error(`AC${r.index}: PASS via verifier+refuter needs a refuter outcome`);
    if (r.verdict === 'PASS' && r.refuter === 'refuted') throw new Error(`AC${r.index}: cannot be PASS when the refutation was upheld`);
    if (!r.evidence || !String(r.evidence).trim()) throw new Error(`AC${r.index}: evidence is required`);
  }
  const run = { date, commit, results: merged };
  acs.runs.push(run);
  const errs = schema.check('acs', acs);
  if (errs.length) throw new Error(`acs record invalid: ${errs.join('; ')}`);
  fs.writeFileSync(acsPath(ctx, id), JSON.stringify(acs, null, 2) + '\n');
  let md = fs.readFileSync(t.file, 'utf8');
  for (const r of merged) md = task.setAcChecked(md, r.index, r.verdict === 'PASS');
  const allPass = merged.every((r) => r.verdict === 'PASS');
  md = task.setVerified(md, allPass ? date : null);
  fs.writeFileSync(t.file, md);
  const count = (v) => merged.filter((r) => r.verdict === v).length;
  const summary = { all_pass: allPass, pass: count('PASS'), fail: count('FAIL'), unclear: count('UNCLEAR'), total: n };
  work.setRunState(ctx, id, { last_verification: { date, ...summary } });
  return { ...summary, acs_file: path.relative(ctx.root, acsPath(ctx, id)), failing: merged.filter((r) => r.verdict !== 'PASS').map((r) => r.index) };
}

module.exports = { plan, record, readAcs, acsPath, trivialPredicate };
