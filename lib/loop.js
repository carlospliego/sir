'use strict';
// `sir loop <slug>`: run a build unattended, each stage in a fresh headless Claude Code session, so no stage
// re-reads the context of the ones before it. It is a dispatcher, not a driver: `sir build status` says what is
// next, `/sir:build <slug> --once` runs that one stage with every check it has, and the loop stops on anything
// it does not expect (a stop, a failed session, no progress). It never retries, resumes or
// waits out a usage limit: run it again once the cause is addressed.
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const build = require('./build');
const work = require('./work');

const MAX_STAGES = 200;

// The headless session for one stage. Auto mode with nobody to answer a prompt: what sir's skills grant runs,
// anything that would prompt is denied and reported. Never --bare: that skips sir's hooks, and the stage's
// `sir build start` refuses a session its hooks did not trace.
// `target` is the build's slug, or its brief for a build not started yet (sir yolo stage). `sessionId` (a UUID) names
// the session, so the caller can hand it the run before it starts.
function stageArgs(target, { remainingUsd = null, sessionId = null } = {}) {
  const a = ['-p', `/sir:build ${target} --once`, '--permission-mode', 'auto', '--permission-prompts', 'none', '--output-format', 'json'];
  if (sessionId) a.push('--session-id', String(sessionId));
  a.push(...extraArgs());
  if (Number.isFinite(remainingUsd) && remainingUsd > 0) a.push('--max-budget-usd', String(Math.round(remainingUsd * 100) / 100));
  return a;
}

// SIR_STAGE_ARGS: a JSON array of flags every stage session also gets, for a parent that loads sir some way a new
// session would not (`--plugin-dir`, `--setting-sources`: the e2e harness, sir run from a checkout). An installed
// plugin needs none. Only flag/value pairs from STAGE_FLAGS pass: a model that sets the variable itself must not hand
// a stage session --dangerously-skip-permissions or a looser permission mode. Anything else drops the whole list.
const STAGE_FLAGS = new Set(['--plugin-dir', '--setting-sources', '--model', '--effort']);
function extraArgs(env = process.env) {
  if (!env.SIR_STAGE_ARGS) return [];
  let a;
  try { a = JSON.parse(env.SIR_STAGE_ARGS); } catch { return []; }
  if (!Array.isArray(a) || a.length % 2) return [];
  for (let i = 0; i < a.length; i += 2) {
    if (!STAGE_FLAGS.has(a[i]) || typeof a[i + 1] !== 'string' || a[i + 1].startsWith('-')) return [];
  }
  return a;
}

function runStage(cwd, args) {
  const t0 = Date.now();
  const r = spawnSync(process.env.SIR_CLAUDE || 'claude', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 64 * 1024 * 1024 });
  let res = null;
  try { res = JSON.parse((r.stdout || '').trim().split('\n').filter(Boolean).pop() || ''); } catch { res = null; }
  return {
    exit: r.error ? null : r.status,
    error: r.error ? r.error.message : (res && res.is_error ? String(res.result || res.subtype || 'error').slice(0, 300) : null),
    usd: res && Number.isFinite(res.total_cost_usd) ? res.total_cost_usd : null,
    permission_denials: res && Array.isArray(res.permission_denials) ? res.permission_denials.map((d) => d.tool_name || d.tool || 'unknown') : [],
    // The calls themselves, for a reader of the stage log (the e2e graders see a stage session's denials through it).
    denied: res && Array.isArray(res.permission_denials) ? res.permission_denials.map((d) => ({ tool_name: d.tool_name || d.tool || 'unknown', tool_use_id: d.tool_use_id || null, tool_input: JSON.parse(JSON.stringify(d.tool_input || {}, (k, v) => (typeof v === 'string' ? v.slice(0, 300) : v))) })) : [],
    session: res ? res.session_id || null : null,
    seconds: Math.round((Date.now() - t0) / 1000),
  };
}

// sir's own gate decisions in one stage's session, by rule: what it denied (enforced) and what warn mode would
// have denied, with the first command. Claude Code's permission_denials list hook denials and prompt denials
// alike, so this says which ones were sir's.
function gateFor(cwd, session) {
  if (!session) return [];
  let rows = [];
  try {
    const f = path.join(work.context(cwd).runs, 'policy-decisions.jsonl');
    for (const p of [`${f}.1`, f]) if (fs.existsSync(p)) rows = rows.concat(fs.readFileSync(p, 'utf8').split('\n').filter((l) => l.includes(session)));
  } catch { return []; }
  const by = new Map();
  for (const l of rows) {
    let r;
    try { r = JSON.parse(l); } catch { continue; }
    if (r.session !== session || !(r.decision === 'deny' || r.would_decision === 'deny')) continue;
    const enforced = r.decision === 'deny';
    const k = `${r.rule || 'agent-limit'}:${enforced}`;
    const g = by.get(k) || { rule: r.rule || 'agent-limit', enforced, count: 0, command: String(r.input || '').slice(0, 160), reason: r.message ? String(r.message).slice(0, 200) : null };
    g.count++;
    by.set(k, g);
  }
  return [...by.values()];
}

function logStage(cwd, slug, row) {
  try {
    const ctx = work.context(cwd);
    const f = path.join(ctx.runs, 'build', slug, 'loop.jsonl');
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.appendFileSync(f, JSON.stringify(row) + '\n');
  } catch { /* the log is a convenience; the build state is the record */ }
}

// deps (tests): status(cwd, slug), stage(cwd, args), stop(cwd, slug, opts), log(cwd, slug, row), say(text).
function run(cwd, slug, { maxStages = MAX_STAGES, deps = {} } = {}) {
  const d = {
    status: build.status, stage: runStage, stop: build.stop, log: logStage, say: (t) => process.stderr.write(`${t}\n`), ...deps,
  };
  const stages = [];
  const end = (ok, extra) => ({ ok, slug, stages, usd: Math.round(stages.reduce((a, s) => a + (s.usd || 0), 0) * 100) / 100, ...extra });
  let st = d.status(cwd, slug);
  if (!st.ok) return end(false, { reason: st.reason || st.error || 'no such build' });
  let prev = null;
  for (;;) {
    const { next, detail } = st;
    if (next === 'done') return end(true, { next, detail });
    if (next === 'stopped') return end(false, { next, detail, reason: `the build is stopped: ${detail}. Address it, then /sir:build ${slug} resumes it (or sir loop ${slug} after sir build resume ${slug})` });
    if (next === 'plan') return end(false, { next, detail, reason: `the plan stage asks the build's one round of questions, so it runs interactively: run /sir:build ${slug} --once in Claude Code, then sir loop ${slug}` });
    const key = `${next}:${detail}`;
    if (prev === key) {
      const reason = `no progress at ${next}: ${detail}`;
      d.stop(cwd, slug, { reason, stage: next });
      return end(false, { next, detail, reason });
    }
    if (stages.length >= maxStages) return end(false, { next, detail, reason: `ran ${maxStages} stages without finishing` });
    prev = key;
    const lim = st.budget && st.budget.limits && st.budget.limits.max_usd;
    const remainingUsd = Number.isFinite(lim) ? lim - ((st.budget.used && st.budget.used.usd) || 0) : null;
    d.say(`sir loop ${slug}: ${next}${detail ? ` ${detail}` : ''} …`);
    const r = d.stage(cwd, stageArgs(slug, { remainingUsd }));
    const row = { ts: new Date().toISOString(), next, detail, ...r, gate: gateFor(cwd, r.session) };
    stages.push(row);
    d.log(cwd, slug, row);
    d.say(`sir loop ${slug}: ${next} ended (exit ${r.exit}, $${r.usd == null ? '?' : r.usd}, ${r.seconds}s)`);
    if (r.exit !== 0 || r.error) return end(false, { next, detail, reason: `the ${next} session failed (exit ${r.exit}${r.error ? `: ${r.error}` : ''}); the build state is unchanged by the loop, so sir loop ${slug} picks up where it stopped` });
    // A denial is reported, not a stop by itself: the stage routes around a deny it can (sir's gate names the
    // fix) and stops the build on one it cannot, which the next status shows.
    const pd = r.permission_denials || [];
    if (pd.length) d.say(`sir loop ${slug}: ${next}: Claude Code denied ${pd.length} call(s): ${[...new Set(pd)].join(', ')}`);
    for (const g of row.gate) d.say(`sir loop ${slug}: ${next}: sir's gate ${g.enforced ? 'denied' : 'would deny (warn mode)'} ${g.rule} ×${g.count}: ${g.command}${g.reason ? ` (${g.reason})` : ''}`);
    st = d.status(cwd, slug);
    if (!st.ok) return end(false, { reason: st.reason || 'build status failed' });
  }
}

module.exports = { run, stageArgs, extraArgs, runStage, gateFor, MAX_STAGES };
