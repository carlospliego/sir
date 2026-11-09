#!/usr/bin/env node
'use strict';
// GAPS.md tooling for the /gaps development skill (.claude/skills/gaps/SKILL.md). Dev-only: not shipped.
//   node scripts/gaps.js score [--file GAPS.md] [--note "<text>"] [--date YYYY-MM-DD]
//       recompute the score from the ## Gaps table, rewrite the score block, add or replace today's History row
//   node scripts/gaps.js check [--file GAPS.md]
//       exit 1 if the table is malformed or the score block is stale (run by npm run lint)
//   node scripts/gaps.js discover
//       list sibling repos with sir config and real activity (read nothing else; the skill asks before using them)
//   node scripts/gaps.js evidence [--repos <dir>,<dir>] [--write] [--file GAPS.md]
//       measured signals from this repo, plus the repos named in --repos; --write puts them in GAPS.md
//   node scripts/gaps.js denials [--repos <dir>,<dir>]
//       replay each repo's logged gate denials against today's gate and count them by root cause (counts only)
// Score: 100 × (1 − debt / total). Each gap weighs high 3, medium 2, low 1; open counts fully, partial half,
// fixed not at all. Fixed gaps stay in the table, so fixing raises the score and finding new gaps lowers it.
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const WEIGHT = { high: 3, medium: 2, low: 1 };
const STATUS = { open: 1, partial: 0.5, fixed: 0 };
const MARK = {
  score: ['<!-- gaps:score:start -->', '<!-- gaps:score:end -->'],
  evidence: ['<!-- gaps:evidence:start -->', '<!-- gaps:evidence:end -->'],
  history: ['<!-- gaps:history:start -->', '<!-- gaps:history:end -->'],
};

function cells(line) {
  return line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
}

function section(text, heading) {
  const m = new RegExp(`(?:^|\\n)## ${heading}\\n([\\s\\S]*?)(?=\\n## |$)`).exec(text);
  return m ? m[1] : null;
}

// Rows of the ## Gaps table: | ID | Gap | Severity | Status | Done when |
function parseGaps(text) {
  const errors = [];
  const body = section(text, 'Gaps');
  if (body === null) return { gaps: [], errors: ['no "## Gaps" section'] };
  const gaps = [];
  const seen = new Set();
  for (const line of body.split('\n')) {
    if (!/^\|\s*G/.test(line)) continue;
    const [id, title, severity, status, doneWhen] = cells(line);
    if (!/^G\d+$/.test(id)) errors.push(`bad gap id "${id}"`);
    if (seen.has(id)) errors.push(`${id}: duplicate id`);
    seen.add(id);
    if (!(severity in WEIGHT)) errors.push(`${id}: severity "${severity}" is not one of ${Object.keys(WEIGHT).join(', ')}`);
    if (!(status in STATUS)) errors.push(`${id}: status "${status}" is not one of ${Object.keys(STATUS).join(', ')}`);
    if (!title) errors.push(`${id}: no title`);
    if (!doneWhen) errors.push(`${id}: no "done when" signal`);
    gaps.push({ id, title, severity, status, doneWhen });
  }
  if (!gaps.length) errors.push('the ## Gaps table has no rows');
  for (const g of gaps) {
    if (!new RegExp(`\\n### ${g.id} — `).test(text)) errors.push(`${g.id}: no "### ${g.id} — …" plan entry`);
  }
  return { gaps, errors };
}

function score(gaps) {
  let debt = 0;
  let total = 0;
  const counts = { open: 0, partial: 0, fixed: 0 };
  for (const g of gaps) {
    const w = WEIGHT[g.severity] || 0;
    total += w;
    debt += w * (STATUS[g.status] ?? 0);
    if (g.status in counts) counts[g.status]++;
  }
  return { score: total ? Math.round(100 * (1 - debt / total)) : 100, debt, total, ...counts };
}

function scoreLine(s) {
  return `**Score: ${s.score}/100** · open ${s.open} · partial ${s.partial} · fixed ${s.fixed} · weighted debt ${s.debt} of ${s.total}`;
}

function between(text, [start, end]) {
  const a = text.indexOf(start);
  const b = text.indexOf(end);
  if (a < 0 || b < a) return null;
  return text.slice(a + start.length, b).trim();
}

function replaceBetween(text, [start, end], content) {
  const a = text.indexOf(start);
  const b = text.indexOf(end);
  if (a < 0 || b < a) throw new Error(`markers ${start} … ${end} missing`);
  return `${text.slice(0, a + start.length)}\n${content}\n${text.slice(b)}`;
}

function check(text) {
  const { gaps, errors } = parseGaps(text);
  for (const k of Object.keys(MARK)) if (between(text, MARK[k]) === null) errors.push(`missing ${MARK[k][0]} markers`);
  if (!errors.length) {
    const want = scoreLine(score(gaps));
    const have = between(text, MARK.score);
    if (have !== want) errors.push(`score block is stale: run node scripts/gaps.js score (have "${have}", want "${want}")`);
  }
  return errors;
}

// Rewrite the score block and add (or replace, for the same date) one History row.
function applyScore(text, { date, note = '' }) {
  const { gaps, errors } = parseGaps(text);
  if (errors.length) throw new Error(errors.join('\n'));
  const s = score(gaps);
  let out = replaceBetween(text, MARK.score, scoreLine(s));
  const hist = between(out, MARK.history) || '';
  const header = ['| Date | Score | Open | Partial | Fixed | Note |', '|---|---|---|---|---|---|'];
  const rows = hist.split('\n').filter((l) => /^\|\s*\d{4}-\d{2}-\d{2}/.test(l) && cells(l)[0] !== date);
  rows.push(`| ${date} | ${s.score} | ${s.open} | ${s.partial} | ${s.fixed} | ${note.replace(/\|/g, '/')} |`);
  rows.sort();
  out = replaceBetween(out, MARK.history, [...header, ...rows].join('\n'));
  return { text: out, score: s };
}

// ---- evidence -------------------------------------------------------------------------------

function readJson(f) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } }

function verdicts(repo) {
  const out = { tasks: 0, verdicts: 0, non_pass: 0, refuted: 0, reverified_tasks: 0 };
  for (const dir of ['work/done', 'work/tasks']) {
    const d = path.join(repo, dir);
    if (!fs.existsSync(d)) continue;
    for (const f of fs.readdirSync(d).filter((x) => x.endsWith('.acs.json'))) {
      const j = readJson(path.join(d, f));
      if (!j || !Array.isArray(j.runs)) continue;
      out.tasks++;
      if (j.runs.length > 1) out.reverified_tasks++;
      for (const r of j.runs) for (const x of r.results || []) {
        out.verdicts++;
        if (x.verdict !== 'PASS') out.non_pass++;
        if (x.refuter === 'refuted') out.refuted++;
      }
    }
  }
  return out;
}

function repoEvidence(repo) {
  const e = { repo: path.basename(repo), ...verdicts(repo) };
  const retroDir = path.join(repo, '.sir', 'runs', 'retro');
  e.retro_runs = fs.existsSync(retroDir) ? fs.readdirSync(retroDir).filter((f) => f.endsWith('.md')).length : 0;
  try {
    const m = require(path.join(ROOT, 'lib', 'metrics.js')).compute(repo).metrics;
    e.tasks_shipped = m.tasks_shipped;
    e.repeat_incident_rate = m.repeat_incident_rate;
    e.usd_per_accepted_change = m.usd_per_accepted_change;
    e.accepted_changes = m.accepted_changes;
    e.accepted_changes_priced = m.accepted_changes_priced;
  } catch (err) {
    e.metrics_error = String(err.message || err).split('\n')[0];
  }
  return e;
}

function evalEvidence(now = Date.now()) {
  const b = readJson(path.join(ROOT, 'evals', 'baseline.json'));
  if (!b) return null;
  const cases = Object.values(b.cases || {});
  return {
    baseline_updated: b.updated,
    baseline_age_days: b.updated ? Math.floor((now - Date.parse(b.updated)) / 864e5) : null,
    cases: cases.length,
    min_runs_per_case: cases.length ? Math.min(...cases.map((c) => c.runs || 0)) : 0,
    cases_at_100pct: cases.filter((c) => c.pass_rate === 1).length,
  };
}

// Sibling repos that use sir for real: a .sir/config.yaml (written by /sir:init) plus activity, meaning at least
// one task verification record or a non-empty trace file. Only directory listings and file sizes are read.
function activity(dir) {
  let acs = 0;
  for (const sub of ['work/done', 'work/tasks']) {
    const d = path.join(dir, sub);
    if (fs.existsSync(d)) acs += fs.readdirSync(d).filter((f) => f.endsWith('.acs.json')).length;
  }
  const traces = path.join(dir, '.sir', 'runs', 'traces.jsonl');
  const traced = fs.existsSync(traces) && fs.statSync(traces).size > 0;
  return { acs_records: acs, traced };
}

function discoverRepos({ parent = path.dirname(ROOT), root = ROOT } = {}) {
  return fs.readdirSync(parent, { withFileTypes: true })
    .filter((e) => e.isDirectory() && path.join(parent, e.name) !== root)
    .map((e) => path.join(parent, e.name))
    .filter((d) => fs.existsSync(path.join(d, '.sir', 'config.yaml')))
    .map((d) => ({ repo: path.basename(d), path: d, ...activity(d) }))
    .filter((r) => r.acs_records > 0 || r.traced)
    .sort((a, b) => a.repo.localeCompare(b.repo));
}

// This repo always; other repos only when named (the /gaps skill asks the user first).
function resolveRepos(f) {
  const extra = typeof f.repos === 'string' ? f.repos.split(',').filter(Boolean).map((r) => path.resolve(r)) : [];
  return [ROOT, ...extra.filter((r) => r !== ROOT)];
}

// Root cause of a logged gate denial, judged by replaying it against today's gate (plan v4, M2). Rule labels
// mislead: `S=<temp>; rm -rf $S` is filed as rm-recursive although the cause is an unresolved variable.
//   passes-now           today's gate allows it
//   unresolved-variable  a path the gate sees only as $NAME (or a variable used as a command)
//   mutation-in-repo     a read-only agent writing inside the repository or a task worktree
//   destructive          a real destructive action (the rule names it)
//   other                anything else
function denialCause(row, repo, policy = require('../lib/policy')) {
  const toolInput = row.tool === 'Bash' ? { command: row.input } : (typeof row.input === 'string' ? { file_path: row.input } : row.input || {});
  let d;
  try { d = policy.evaluate({ toolName: row.tool, toolInput, cwd: repo, sessionId: 'replay', agentType: row.agent_type || undefined }); } catch { return { cause: 'other', rule: null }; }
  if (d.decision !== 'deny' && d.decision !== 'ask') return { cause: 'passes-now', rule: null };
  const acts = (d.findings || []).map((x) => String(x.action || ''));
  if (d.rule === 'zsh-unsplit-variable' || acts.some((a) => /^(write|exec): .*\$\{?[A-Za-z_]/.test(a))) return { cause: 'unresolved-variable', rule: d.rule };
  if (row.agent_type && policy.READONLY_AGENTS.has(row.agent_type) && acts.some((a) => /^write: (?!\/)/.test(a))) return { cause: 'mutation-in-repo', rule: d.rule };
  if (d.class === 'destructive') return { cause: 'destructive', rule: d.rule };
  return { cause: 'other', rule: d.rule };
}

function denials(repo, policy) {
  let rows = [];
  // The log rotates at about 5 MB to .jsonl.1; read both, oldest first.
  for (const f of ['policy-decisions.jsonl.1', 'policy-decisions.jsonl']) {
    try { rows = rows.concat(fs.readFileSync(path.join(repo, '.sir', 'runs', f), 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean)); } catch { /* none */ }
  }
  const denied = rows.filter((r) => r.decision === 'deny' || r.decision === 'ask');
  const by = {};
  for (const r of denied) {
    const { cause, rule } = denialCause(r, repo, policy);
    const k = cause === 'destructive' ? `destructive:${rule || '-'}` : cause;
    by[k] = (by[k] || 0) + 1;
  }
  return { repo: path.basename(repo), decisions: rows.length, denied: denied.length, by_cause: by };
}

// USD per accepted change over the receipts priced per task (5.3.0+), with how many of the accepted ones that is.
function usdCell(r) {
  if (!Number.isFinite(r.usd_per_accepted_change)) return r.accepted_changes ? `— (0 of ${r.accepted_changes} priced)` : '—';
  return `$${r.usd_per_accepted_change.toFixed(2)} (${r.accepted_changes_priced} of ${r.accepted_changes} priced)`;
}

function evidenceMarkdown(ev, date) {
  const fmt = (v) => (v === null || v === undefined ? '—' : typeof v === 'number' && !Number.isInteger(v) ? v.toFixed(2) : String(v));
  const lines = [`Measured ${date} by \`node scripts/gaps.js evidence\`. Repos: this one plus those the user chose to include.`, '',
    '| Repo | Tasks with verdicts | Verdicts | Non-PASS | Refuted | Re-verified tasks | Retro runs | Repeat incident rate | USD / accepted change |',
    '|---|---|---|---|---|---|---|---|---|'];
  for (const r of ev.repos) {
    lines.push(`| ${r.repo} | ${r.tasks} | ${r.verdicts} | ${r.non_pass} | ${r.refuted} | ${r.reverified_tasks} | ${r.retro_runs} | ${fmt(r.repeat_incident_rate)} | ${usdCell(r)} |`);
  }
  if (ev.evals) {
    const e = ev.evals;
    lines.push('', `Eval baseline: updated ${e.baseline_updated} (${e.baseline_age_days} days ago), ${e.cases} cases, at least ${e.min_runs_per_case} run(s) each, ${e.cases_at_100pct}/${e.cases} at 100% pass.`);
  }
  return lines.join('\n');
}

// ---- CLI ------------------------------------------------------------------------------------

function flags(argv) {
  const f = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) {
      const k = argv[i].slice(2);
      f[k] = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true;
    }
  }
  return f;
}

function main(argv) {
  const [cmd, ...rest] = argv;
  const f = flags(rest);
  const file = path.resolve(f.file || path.join(ROOT, 'GAPS.md'));
  const now = new Date();
  const local = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const date = f.date || local;
  if (cmd === 'check') {
    const errors = check(fs.readFileSync(file, 'utf8'));
    for (const e of errors) console.error(`GAPS.md: ${e}`);
    return errors.length ? 1 : 0;
  }
  if (cmd === 'score') {
    const { text, score: s } = applyScore(fs.readFileSync(file, 'utf8'), { date, note: typeof f.note === 'string' ? f.note : '' });
    fs.writeFileSync(file, text);
    console.log(JSON.stringify({ ok: true, date, ...s }));
    return 0;
  }
  if (cmd === 'discover') {
    console.log(JSON.stringify({ candidates: discoverRepos() }, null, 2));
    return 0;
  }
  if (cmd === 'evidence') {
    const repos = resolveRepos(f);
    const ev = { date, repos: repos.map(repoEvidence), evals: evalEvidence() };
    if (f.write) fs.writeFileSync(file, replaceBetween(fs.readFileSync(file, 'utf8'), MARK.evidence, evidenceMarkdown(ev, date)));
    console.log(JSON.stringify(ev, null, 2));
    return 0;
  }
  if (cmd === 'denials') {
    console.log(JSON.stringify(resolveRepos(f).map((r) => denials(r)), null, 2));
    return 0;
  }
  console.error('usage: gaps.js score|check|discover|evidence|denials [--file GAPS.md] [--note text] [--date YYYY-MM-DD] [--repos a,b] [--write]');
  return 2;
}

if (require.main === module) process.exit(main(process.argv.slice(2)));

module.exports = { denialCause, denials, parseGaps, score, scoreLine, check, applyScore, verdicts, evidenceMarkdown, discoverRepos, resolveRepos, WEIGHT, STATUS };
