'use strict';
// Every verifier and refuter return the return validator accepts, logged as it happens (GAPS.md G1):
// .sir/runs/verdicts.jsonl. `sir verify record` folds a catch the session repaired before recording into
// acs.json, so a FAIL or a refutation never disappears from the record.
const fs = require('fs');
const path = require('path');

const AGENTS = { 'sir:ac-verifier': 'ac-verifier', 'sir:ac-refuter': 'ac-refuter' };
const fileOf = (runs) => path.join(runs, 'verdicts.jsonl');
// `sir verify record --from-log` records verdicts from these rows, so they keep the evidence and quote whole
// enough to stand on record.
const EVIDENCE_MAX = 2000;
const QUOTE_MAX = 600;

function append(runs, { session = null, agent_type, agent_id = null, ret }, now = Date.now()) {
  const agent = AGENTS[agent_type];
  if (!agent || !ret || !ret.task_id || !Number.isInteger(ret.ac_index)) return false;
  const row = {
    ts: new Date(now).toISOString(), session, agent, agent_id, task_id: ret.task_id, ac_index: ret.ac_index,
    outcome: agent === 'ac-verifier' ? ret.verdict : ret.result,
    evidence: String(ret.evidence || '').slice(0, EVIDENCE_MAX), file: ret.file || null, line: Number.isInteger(ret.line) ? ret.line : null,
    quote: ret.quote == null ? null : String(ret.quote).slice(0, QUOTE_MAX),
  };
  fs.mkdirSync(runs, { recursive: true });
  fs.appendFileSync(fileOf(runs), JSON.stringify(row) + '\n');
  return true;
}

// This task's logged returns, newer than `after` (an ISO timestamp), oldest first. Torn lines are skipped.
function read(runs, taskId, after = null) {
  let text;
  try { text = fs.readFileSync(fileOf(runs), 'utf8'); } catch { return []; }
  const out = [];
  for (const line of text.split('\n')) {
    if (!line) continue;
    let r;
    try { r = JSON.parse(line); } catch { continue; }
    if (r && r.task_id === taskId && (!after || r.ts > after)) out.push(r);
  }
  return out;
}

// The catches among `rows` that the new run's results do not already show, as acs results for an earlier run.
// A verifier FAIL/UNCLEAR is shown when the new run has that AC as non-PASS; a refutation is shown when the new
// run records a refuter outcome of refuted or rejected for it (the orchestrator weighed it on the record).
function unshownCatches(rows, results) {
  const byIdx = new Map(results.map((r) => [r.index, r]));
  const caught = new Map();
  for (const r of rows) {
    const now = byIdx.get(r.ac_index);
    let entry = null;
    if (r.agent === 'ac-verifier' && (r.outcome === 'FAIL' || r.outcome === 'UNCLEAR')) {
      if (!now || now.verdict === 'PASS') entry = { index: r.ac_index, verdict: r.outcome, method: 'verifier+refuter', refuter: null };
    } else if (r.agent === 'ac-refuter' && r.outcome === 'REFUTED') {
      if (!now || !['refuted', 'rejected'].includes(now.refuter)) entry = { index: r.ac_index, verdict: 'FAIL', method: 'verifier+refuter', refuter: 'refuted' };
    }
    if (!entry || caught.has(r.ac_index)) continue;
    caught.set(r.ac_index, { ...entry, evidence: `[logged ${r.agent} return, repaired before this record] ${r.evidence}`, file: r.file, line: r.line });
  }
  return [...caught.values()].sort((a, b) => a.index - b.index);
}

// This agent's return is already in the log (the handback recorded it; the stop must not log it again).
function logged(runs, { session = null, agent_id = null }) {
  if (!agent_id) return false;
  let text;
  try { text = fs.readFileSync(fileOf(runs), 'utf8'); } catch { return false; }
  return text.split('\n').some((line) => { try { const r = JSON.parse(line); return r && r.agent_id === agent_id && r.session === session; } catch { return false; } });
}

module.exports = { logged, append, read, unshownCatches, fileOf, AGENTS };
