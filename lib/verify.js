'use strict';
// Independent AC verification bookkeeping: plan the verification, record verdicts with evidence.
// The judging itself is done by separate read-only agents; this module never decides a verdict
// except for deterministic `enumerate:` gates.
const fs = require('fs');
const verdicts = require('./verdicts');
const path = require('path');
const work = require('./work');
const task = require('./task');
const schema = require('./schema');
const gitinfo = require('./gitinfo');
const glob = require('./glob');

// Trivial = we KNOW the change is one small doc edit. No rule (null) means nothing is trivial. An
// empty or unknown change set (no base commit recorded, or the work is already committed) is never
// trivial: it gets full verification.
const TRIVIAL = { max_files: 1, max_lines: 10, paths: ['**/*.md', '**/*.mdx', '**/*.txt', '**/*.rst', '**/*.adoc', 'docs/**', 'doc/**', '**/docs/**', '**/doc/**'] };
function trivialPredicate(stat, { baseKnown = true, rule = TRIVIAL } = {}) {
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
  const trivial = trivialPredicate(stat, { baseKnown: !!state.base_commit });
  return {
    id,
    title: t.parsed.title,
    goal: t.parsed.goal,
    cwd: where,
    base_commit: state.base_commit || null,
    changed: stat,
    trivial,
    acs: t.parsed.acceptance_criteria.map((a) => ({
      index: a.index,
      text: a.text,
      // after-commit: sir task commit runs its enumerate command in the committed checkout; nothing judges it before.
      method: a.after === 'commit' ? 'after-commit' : a.enumerate ? 'enumerate' : trivial ? 'trivial' : 'verifier+refuter',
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

// The indexes of the criteria checked after the commit (`- after: commit`).
const afterCommitOf = (parsed) => parsed.acceptance_criteria.filter((a) => a.after === 'commit').map((a) => a.index);

function record(ctx, id, { results, partial = false, commit = null }, date) {
  const t = work.load(ctx, id);
  if (!t.parsed) throw new Error(`no contract for ${id}`);
  const pinned = require('./test-guard').pinIssue(id, work.getRunState(ctx, id), t.parsed);
  if (pinned) throw new Error(pinned);
  const n = t.parsed.acceptance_criteria.length;
  // A criterion checked after the commit gets its verdict from sir task commit alone, never from this record: a
  // verdict given here would be for a tree that is not committed yet. Every record is for changed code, so an
  // after-commit verdict from an earlier commit is dropped too.
  const after = afterCommitOf(t.parsed);
  for (const r of results) if (after.includes(r.index)) throw new Error(`AC${r.index} is checked after the commit: sir task commit runs its enumerate command in the committed checkout. Leave it out of the results`);
  const acs = readAcs(ctx, id);
  let merged = results;
  if (partial) {
    // Merge onto the last run the session recorded, never onto a round folded in from logged returns.
    const recorded = acs.runs.filter((r) => r.source !== 'agent-returns');
    const last = recorded.length ? recorded[recorded.length - 1].results : [];
    const byIdx = new Map(last.map((r) => [r.index, r]));
    for (const r of results) byIdx.set(r.index, r);
    merged = [...byIdx.values()];
  }
  merged = merged.filter((r) => !after.includes(r.index)).sort((a, b) => a.index - b.index);
  const idx = merged.map((r) => r.index);
  const missing = [];
  for (let i = 1; i <= n; i++) if (!idx.includes(i) && !after.includes(i)) missing.push(i);
  if (missing.length) throw new Error(`no verdict for AC${missing.join(', AC')} (every AC needs a verdict; use partial to re-verify a subset)`);
  if (idx.some((i) => i < 1 || i > n) || new Set(idx).size !== idx.length) throw new Error(`AC indexes must be unique and within 1..${n}`);
  for (const r of merged) {
    if (r.verdict === 'PASS' && r.method === 'verifier+refuter' && !r.refuter) throw new Error(`AC${r.index}: PASS via verifier+refuter needs a refuter outcome`);
    if (r.verdict === 'PASS' && r.refuter === 'refuted') throw new Error(`AC${r.index}: cannot be PASS when the refutation was upheld`);
    if (!r.evidence || !String(r.evidence).trim()) throw new Error(`AC${r.index}: evidence is required`);
  }
  // Catches the session repaired before recording (logged verifier and refuter returns this run does not
  // already show) go on record as an earlier run, so the record keeps every round (GAPS.md G1).
  const since = acs.runs.reduce((m, r) => (r.returns_through && r.returns_through > m ? r.returns_through : m), '');
  const logged = verdicts.read(ctx.runs, id, since || null);
  // Verdicts come from independent agents, never from the session (the procedure's rule, made mechanical): each
  // verdict this call records by an agent method needs a sir:ac-verifier return logged since the last record,
  // and a full-path PASS also a sir:ac-refuter return. An UNCLEAR for a return that would not parse is marked
  // `malformed`; an enumerate gate is a human-authored command, not an agent.
  for (const r of results) {
    if (r.method === 'enumerate' || (r.verdict === 'UNCLEAR' && r.malformed === true)) continue;
    const has = (agent) => logged.some((x) => x.agent === agent && x.ac_index === r.index);
    if (!has('ac-verifier')) throw new Error(`AC${r.index}: no logged sir:ac-verifier return backs this verdict since the last record. Spawn the verifier: verdicts come from independent agents, not the session (an unparseable return is recorded as UNCLEAR with "malformed": true)`);
    if (r.verdict === 'PASS' && r.method === 'verifier+refuter' && !has('ac-refuter')) throw new Error(`AC${r.index}: no logged sir:ac-refuter return backs this PASS since the last record. Spawn the refuter`);
  }
  const through = logged.length ? logged[logged.length - 1].ts : (since || undefined);
  const folded = verdicts.unshownCatches(logged, merged);
  if (folded.length) acs.runs.push({ date, commit, source: 'agent-returns', results: folded });
  const run = { date, commit, results: merged, ...(through ? { returns_through: through } : {}) };
  acs.runs.push(run);
  const errs = schema.check('acs', acs);
  if (errs.length) throw new Error(`acs record invalid: ${errs.join('; ')}`);
  fs.writeFileSync(acsPath(ctx, id), JSON.stringify(acs, null, 2) + '\n');
  let md = fs.readFileSync(t.file, 'utf8');
  for (const r of merged) md = task.setAcChecked(md, r.index, r.verdict === 'PASS');
  for (const i of after) md = task.setAcChecked(md, i, false);
  // all_pass: every criterion checked before the commit passed. The contract says "All criteria verified" only
  // once the after-commit ones pass too (sir task commit).
  const allPass = merged.every((r) => r.verdict === 'PASS');
  md = task.setVerified(md, allPass && !after.length ? date : null);
  fs.writeFileSync(t.file, md);
  const count = (v) => merged.filter((r) => r.verdict === v).length;
  const summary = { all_pass: allPass, pass: count('PASS'), fail: count('FAIL'), unclear: count('UNCLEAR'), total: n, after_commit: after };
  work.setRunState(ctx, id, { last_verification: { date, ...summary } });
  return { ...summary, acs_file: path.relative(ctx.root, acsPath(ctx, id)), failing: merged.filter((r) => r.verdict !== 'PASS').map((r) => r.index) };
}

// The after-commit criteria's verdicts from sir task commit (lib/build.js commitTask), which ran their enumerate
// commands in the committed checkout: results [{index, verdict, evidence}]. Recorded as a run merged onto the last
// recorded one, so the run holds every criterion's verdict; all PASS stamps the contract. A failure leaves the
// failing criteria listed in last_verification.after_commit_failed, and the stamp off.
function recordAfterCommit(ctx, id, { results, commit }, date) {
  const t = work.load(ctx, id);
  if (!t.parsed) throw new Error(`no contract for ${id}`);
  const after = afterCommitOf(t.parsed);
  const n = t.parsed.acceptance_criteria.length;
  const acs = readAcs(ctx, id);
  const recorded = acs.runs.filter((r) => r.source !== 'agent-returns');
  const prev = recorded.length ? recorded[recorded.length - 1].results : [];
  const byIdx = new Map(prev.filter((r) => !after.includes(r.index)).map((r) => [r.index, r]));
  for (const r of results) {
    if (!after.includes(r.index)) throw new Error(`AC${r.index} is not an after-commit criterion`);
    // Recorded as what it is, an enumerate gate's verdict (the run's source says it ran on the commit).
    byIdx.set(r.index, { index: r.index, verdict: r.verdict, method: 'enumerate', refuter: null, evidence: String(r.evidence || '').trim() || `exit ${r.exit_code}` });
  }
  const merged = [...byIdx.values()].sort((a, b) => a.index - b.index);
  acs.runs.push({ date, commit: commit || null, source: 'after-commit', results: merged });
  const errs = schema.check('acs', acs);
  if (errs.length) throw new Error(`acs record invalid: ${errs.join('; ')}`);
  fs.writeFileSync(acsPath(ctx, id), JSON.stringify(acs, null, 2) + '\n');
  let md = fs.readFileSync(t.file, 'utf8');
  for (const r of merged) md = task.setAcChecked(md, r.index, r.verdict === 'PASS');
  const allPass = merged.length === n && merged.every((r) => r.verdict === 'PASS');
  md = task.setVerified(md, allPass ? date : null);
  fs.writeFileSync(t.file, md);
  const failed = results.filter((r) => r.verdict !== 'PASS').map((r) => r.index);
  const last = (work.getRunState(ctx, id) || {}).last_verification || {};
  work.setRunState(ctx, id, { last_verification: { ...last, after_commit: failed.length ? after : [], after_commit_failed: failed, after_commit_commit: commit || null } });
  return { all_pass: allPass, failed };
}

// The verdicts the logged verifier and refuter returns since the last record give (`sir verify record --from-log`),
// so the session neither re-checks each return (the return validator did, at SubagentStop) nor copies it into a
// results file. The CLI never decides a refutation: a REFUTED return needs the session's adjudication
// (`adjudications: [{index, refuter: "refuted"|"rejected", why}]`). `results` may carry what no agent returns: an
// enumerate gate's verdict, or an UNCLEAR for a return that would not parse. Without `partial`, every AC needs one.
function fromLog(ctx, id, { results = [], adjudications = [], partial = false } = {}) {
  const p = plan(ctx, id);
  const acs = readAcs(ctx, id);
  const since = acs.runs.reduce((m, r) => (r.returns_through && r.returns_through > m ? r.returns_through : m), '');
  const logged = verdicts.read(ctx.runs, id, since || null);
  const given = new Map(results.map((r) => [r.index, r]));
  const adj = new Map();
  for (const a of adjudications) {
    if (!a || !['refuted', 'rejected'].includes(a.refuter) || !String(a.why || '').trim()) throw new Error(`AC${a && a.index}: an adjudication is {index, refuter: "refuted" or "rejected", why}`);
    adj.set(a.index, a);
  }
  const out = [];
  const used = new Set();
  for (const ac of p.acs) {
    const i = ac.index;
    if (given.has(i)) { out.push(given.get(i)); continue; }
    // Checked after the commit, by sir task commit: no verdict here.
    if (ac.method === 'after-commit') continue;
    if (ac.method === 'enumerate') {
      if (partial) continue;
      throw new Error(`AC${i}: an enumerate gate; run \`sir enumerate ${id} ${i}\` and pass its verdict in results`);
    }
    const vs = logged.filter((x) => x.agent === 'ac-verifier' && x.ac_index === i);
    const v = vs[vs.length - 1];
    if (!v) {
      if (partial) continue;
      throw new Error(`AC${i}: no logged sir:ac-verifier return since the last record. Spawn the verifier, or, when its return would not parse, pass {index: ${i}, verdict: "UNCLEAR", malformed: true, evidence} in results`);
    }
    const base = { index: i, verdict: v.outcome, method: ac.method, refuter: null, evidence: v.evidence, file: v.file, line: v.line, quote: v.quote == null ? null : v.quote };
    if (v.outcome !== 'PASS') { out.push(base); continue; }
    if (ac.method === 'trivial') { out.push({ ...base, refuter: 'skipped' }); continue; }
    const rs = logged.filter((x) => x.agent === 'ac-refuter' && x.ac_index === i && x.ts >= v.ts);
    const r = rs[rs.length - 1];
    if (!r) throw new Error(`AC${i}: the verifier passed it, but there is no logged sir:ac-refuter return since. Spawn the refuter`);
    if (r.outcome === 'CONFIRMED') { out.push({ ...base, refuter: 'confirmed' }); continue; }
    const a = adj.get(i);
    if (!a) throw new Error(`AC${i}: the refuter refuted this PASS (${r.file || '?'}:${r.line || '?'}: ${r.evidence}). Read the cited file:line and adjudicate it: pass {adjudications: [{index: ${i}, refuter: "refuted" or "rejected", why}]}`);
    used.add(i);
    out.push(a.refuter === 'refuted'
      ? { ...base, verdict: 'FAIL', refuter: 'refuted', evidence: `refutation upheld: ${a.why} (refuter: ${r.evidence})`, file: r.file, line: r.line, quote: null }
      : { ...base, refuter: 'rejected', evidence: `${v.evidence}; refutation rejected: ${a.why}` });
  }
  for (const i of adj.keys()) if (!used.has(i)) throw new Error(`AC${i}: no logged refutation since the last record to adjudicate`);
  if (!out.length) throw new Error('no logged verifier returns since the last record: nothing to record');
  return out;
}

module.exports = { plan, record, recordAfterCommit, afterCommitOf, fromLog, readAcs, acsPath, trivialPredicate };
