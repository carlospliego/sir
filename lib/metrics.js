'use strict';
// Impact metrics, computed (never estimated) from sir's own records. Playbook rule: "Pair, don't
// isolate" — every speed metric is reported next to the quality metric that keeps it honest.
const fs = require('fs');
const path = require('path');
const work = require('./work');
const verify = require('./verify');
const receipt = require('./receipt');
const trace = require('./trace');
const review = require('./review');
const repo = require('./repo');

const DAY = 24 * 3600 * 1000;

function median(xs) {
  const s = xs.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (!s.length) return null;
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
function mean(xs) { const s = xs.filter((x) => Number.isFinite(x)); return s.length ? s.reduce((a, b) => a + b, 0) / s.length : null; }
function ratio(a, b) { return b ? a / b : null; }
const round = (x, d = 2) => (x == null ? null : Math.round(x * 10 ** d) / 10 ** d);

function firstCommitTime(root, rel) {
  const out = repo.git(root, ['log', '--diff-filter=A', '--follow', '--format=%aI', '--', rel]);
  if (!out) return null;
  const lines = out.split('\n').filter(Boolean);
  return lines.length ? Date.parse(lines[lines.length - 1]) : null;
}

function readJsonl(f) {
  if (!fs.existsSync(f)) return [];
  return fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
}

function taskTimes(ctx, id) {
  const st = work.getRunState(ctx, id) || {};
  const acs = verify.readAcs(ctx, id);
  const r = receipt.read(ctx, id);
  const file = work.taskFile(ctx, id);
  const started = (st.history && st.history.length ? Date.parse(st.history[0].at) : null)
    || (file ? firstCommitTime(ctx.root, path.relative(ctx.root, file)) : null)
    || (acs.runs.length ? Date.parse(acs.runs[0].date) : null);
  const finished = r ? Date.parse(r.created) : null;
  return { started, finished };
}

function compute(cwd, { days = 90, now = Date.now() } = {}) {
  const ctx = work.context(cwd);
  const since = now - days * DAY;
  const entries = (() => { try { return work.list(ctx); } catch { return []; } })();

  // Tasks: first-pass verification, repairs, cycle time, cost per accepted change.
  const tasks = entries.map((e) => {
    const acs = verify.readAcs(ctx, e.id);
    const r = receipt.read(ctx, e.id);
    const t = taskTimes(ctx, e.id);
    const runs = acs.runs;
    return {
      id: e.id, done: e.done, shipped: !!(e.link && e.link.startsWith('done/')),
      verified_runs: runs.length,
      first_pass: runs.length ? runs[0].results.every((x) => x.verdict === 'PASS') : null,
      failed_runs: runs.filter((x) => x.results.some((y) => y.verdict !== 'PASS')).length,
      retries: r ? r.retries : null,
      tool_calls: r && r.cost ? r.cost.tool_calls : null,
      tokens: r && r.cost ? r.cost.actual_tokens : null,
      usd: r && r.cost && Number.isFinite(r.cost.usd) ? r.cost.usd : null,
      accepted: !!(r && r.status === 'verified'),
      cycle_hours: t.started && t.finished && t.finished >= t.started ? (t.finished - t.started) / 3600000 : null,
    };
  });
  const verifiedTasks = tasks.filter((t) => t.verified_runs > 0);
  const accepted = tasks.filter((t) => t.accepted);
  // Cost comes only from receipts priced per task (cost.usd, 5.3.0+): older receipts carry each session's whole
  // lifetime as their token count, cache reads at full weight, which overstates a change many times over (G3).
  const priced = accepted.filter((t) => t.usd !== null);

  // Specs: spec → plan cycle (git), plan review findings for that slug.
  const specsDir = path.join(ctx.workDir, 'specs');
  const specs = fs.existsSync(specsDir) ? fs.readdirSync(specsDir).filter((d) => fs.statSync(path.join(specsDir, d)).isDirectory()) : [];
  const specCycles = specs.map((slug) => {
    const rel = (f) => path.relative(ctx.root, path.join(specsDir, slug, f));
    const a = firstCommitTime(ctx.root, rel('spec.md'));
    const b = firstCommitTime(ctx.root, rel('plan.md'));
    return { slug, hours: a && b && b >= a ? (b - a) / 3600000 : null };
  });

  // Reviews: validation precision, repeat incidents (same category upheld ≥ 2× within the window).
  let upheld = 0;
  let rejected = 0;
  const byCategory = {};
  const planFindings = {};
  for (const prof of review.runProfiles(ctx.runs)) {
    const d = path.join(ctx.runs, 'review', prof);
    if (!fs.existsSync(d)) continue;
    for (const id of fs.readdirSync(d).filter((x) => /^\d{8}-\d{6}/.test(x))) {
      const t = Date.parse(`${id.slice(0, 4)}-${id.slice(4, 6)}-${id.slice(6, 8)}T${id.slice(9, 11)}:${id.slice(11, 13)}:${id.slice(13, 15)}`);
      const u = readJsonl(path.join(d, id, 'upheld.jsonl'));
      const r = readJsonl(path.join(d, id, 'rejected-by-validator.jsonl'));
      upheld += u.length;
      rejected += r.length;
      if (Number.isFinite(t) && t >= since) for (const f of u) byCategory[`${prof}:${f.category}`] = (byCategory[`${prof}:${f.category}`] || 0) + 1;
      if (prof === 'plan') for (const f of u) { const m = /specs\/([^/]+)\//.exec(f.file || ''); if (m) planFindings[m[1]] = (planFindings[m[1]] || 0) + 1; }
    }
  }
  const cats = Object.keys(byCategory);
  const repeats = cats.filter((c) => byCategory[c] >= 2);

  // Policy friction vs. safety events.
  const decisions = readJsonl(path.join(ctx.runs, 'policy-decisions.jsonl')).filter((d) => !d.ts || Date.parse(d.ts) >= since);
  const sessions = new Set(decisions.map((d) => d.session).filter(Boolean));
  const asks = decisions.filter((d) => d.decision === 'ask').length;
  const wouldAsks = decisions.filter((d) => d.decision === 'none' && d.would_decision === 'ask').length;
  const safety = decisions.filter((d) => d.decision === 'deny' && ['destructive', 'protected'].includes(d.class)).length;

  const spans = trace.read(ctx).filter((r) => !r.ts || Date.parse(r.ts) >= since);

  const m = {
    tasks_total: tasks.length,
    tasks_shipped: tasks.filter((t) => t.shipped).length,
    first_pass_verification_rate: round(ratio(verifiedTasks.filter((t) => t.first_pass).length, verifiedTasks.length)),
    repair_runs_per_task: round(mean(verifiedTasks.map((t) => t.failed_runs))),
    task_cycle_hours_median: round(median(tasks.map((t) => t.cycle_hours)), 1),
    accepted_changes: accepted.length,
    tool_calls_per_accepted_change: round(mean(accepted.map((t) => t.tool_calls)), 1),
    tokens_per_accepted_change: round(mean(priced.map((t) => t.tokens)), 0),
    usd_per_accepted_change: round(mean(priced.map((t) => t.usd)), 2),
    accepted_changes_priced: priced.length,
    spec_to_plan_hours_median: round(median(specCycles.map((s) => s.hours)), 1),
    plan_review_findings_per_spec: specs.length ? round(mean(specs.map((s) => planFindings[s] || 0))) : null,
    review_validation_precision: round(ratio(upheld, upheld + rejected)),
    review_findings_upheld: upheld,
    repeat_incident_rate: round(ratio(repeats.length, cats.length)),
    repeat_incident_categories: repeats,
    policy_asks_per_session: round(ratio(asks, sessions.size)),
    policy_would_ask_per_session: round(ratio(wouldAsks, sessions.size)),
    safety_blocks: safety,
    sessions: sessions.size,
    subagent_runs: spans.filter((s) => s.event === 'subagent_stop').length,
  };
  const pairs = [
    { speed: ['tasks_shipped', m.tasks_shipped], quality: ['first_pass_verification_rate', m.first_pass_verification_rate], why: 'more shipped tasks only count if they pass verification the first time' },
    { speed: ['task_cycle_hours_median', m.task_cycle_hours_median], quality: ['repair_runs_per_task', m.repair_runs_per_task], why: 'faster cycles that need more repairs point back at the contract, not the agent' },
    { speed: ['spec_to_plan_hours_median', m.spec_to_plan_hours_median], quality: ['plan_review_findings_per_spec', m.plan_review_findings_per_spec], why: 'a fast plan with many validated plan-review findings was rushed' },
    { speed: ['tool_calls_per_accepted_change', m.tool_calls_per_accepted_change], quality: ['repeat_incident_rate', m.repeat_incident_rate], why: 'cheap changes that let the same defect class recur are not cheap' },
    { speed: ['policy_asks_per_session', m.policy_asks_per_session], quality: ['safety_blocks', m.safety_blocks], why: 'fewer prompts are good only while dangerous actions keep getting blocked' },
  ];
  return { window_days: days, metrics: m, pairs, tasks, specs: specCycles };
}

function markdown(r) {
  const fmt = (v) => (v == null ? '—' : Array.isArray(v) ? (v.length ? v.join(', ') : '—') : String(v));
  const L = [`# sir metrics (last ${r.window_days} days)`, '', '| Speed | | Quality | | Why they are paired |', '|---|---|---|---|---|'];
  for (const p of r.pairs) L.push(`| ${p.speed[0]} | **${fmt(p.speed[1])}** | ${p.quality[0]} | **${fmt(p.quality[1])}** | ${p.why} |`);
  L.push('', '| Metric | Value |', '|---|---|');
  for (const [k, v] of Object.entries(r.metrics)) L.push(`| ${k} | ${fmt(v)} |`);
  L.push('', '_— = not enough data yet._');
  return L.join('\n');
}

module.exports = { compute, markdown, median, mean };
