'use strict';
// `sir yolo stage <initiative> --session <conductor>`: one build stage of a /sir:yolo run, in a fresh headless
// session. The session that typed /sir:yolo conducts (status, merge) and never builds, so its context stays
// small; each stage runs as `claude -p "/sir:build <brief|slug> --once"` (auto mode, nobody answering prompts, as
// `sir loop` runs one) and re-reads nothing from the stages before it. A real run conducted in one session reached
// about 121k tokens mid-initiative; stage sessions peak at what one stage needs.
//
// Before the stage its feature is handed to the new session (its id chosen here, passed as --session-id), so the
// gate's yolo exemptions and secret guard bind to it for that feature's branch; after it, the feature goes back to
// the conductor. Several stages run at once, one per feature, each in the feature's own checkout (5.26.0). A build that stopped is resumed once in a fresh stage, then parked (budget: parked at once); a stage
// session that fails is tried once more, then its feature is parked. The run goes on with the rest. Only a stage
// session sir's hooks never traced (the gate would have been off) stops the run: every later stage would be the same.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const yolo = require('./yolo');
const build = require('./build');
const loop = require('./loop');
const work = require('./work');
const depsLib = require('./deps');
const repo = require('./repo');
const features = require('./features');
const { spawnSync } = require('child_process');

// Retries of one feature's stops, across reasons: a build that keeps stopping somewhere new is parked after these.
const MAX_RECOVERIES = 3;

function logStage(cwd, init, row) {
  try {
    const f = path.join(path.dirname(yolo.statePath(yolo.mainCtx(cwd), init)), 'stages.jsonl');
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.appendFileSync(f, JSON.stringify(row) + '\n');
  } catch { /* the log is a convenience; the run and build state are the record */ }
}

// Where feature `slug` builds: its feature checkout (made at the default branch as origin has it), or the main
// checkout for a build that began there before 5.26.0. Returns the root, or throws.
function checkoutOf(cwd, slug, { legacy = null } = {}) {
  const main = repo.repoMain(cwd) || cwd;
  if (legacy === slug) return main;
  const co = yolo.checkoutFor(main, slug);
  if (co) return co.root;
  const ctx = work.context(main);
  const def = ctx.config.project.default_branch;
  spawnSync('git', ['fetch', '-q', 'origin', def], { cwd: main });
  const remote = spawnSync('git', ['rev-parse', '--verify', '--quiet', `refs/remotes/origin/${def}`], { cwd: main }).status === 0;
  const r = features.ensure(main, slug, { base: remote ? `origin/${def}` : def });
  if (!r.ok) throw new Error(r.reason);
  return r.root;
}

// deps (tests): status, handTo, handBack, stop, buildStatus, spawn(cwd, args), traced(cwd, session), log, uuid,
// checkout(cwd, slug, action).
function stage(cwd, init, { session = null, feature = null, deps = {} } = {}) {
  const d = {
    status: yolo.status, handTo: yolo.handTo, handBack: yolo.handBack, stop: yolo.stop, buildStatus: build.status,
    park: (c, i, slug, reason) => yolo.park(c, i, slug, { reason, internal: true }), retry: yolo.noteRetry,
    resume: (c, slug) => build.resume(c, slug),
    spawn: loop.runStage, traced: (c, s) => build.hooksTraced(work.context(c), s), log: logStage,
    uuid: () => crypto.randomUUID(),
    checkout: (c, slug, st) => checkoutOf(c, slug, { legacy: st.legacy || null }),
    // The checkout's dependencies, installed with no prompt before the stage needs them (lib/deps.js).
    ensureDeps: (c) => { try { return depsLib.ensure(work.context(c)); } catch (e) { return { ran: false, error: e.message }; } },
    behind: behindDefault, sync: (c, slug) => build.sync(c, slug, { push: true }),
    ...deps,
  };
  if (!session || session === true) return { ok: false, reason: '--session <id> is required: the session conducting the run' };
  if (feature === true) feature = null;
  const st = d.status(cwd, init);
  if (!st.ok) return st;
  const ready = (st.actions || []).filter((a) => a.kind === 'build');
  const act = feature ? ready.find((a) => a.slug === feature) : ready[0];
  if (!act) {
    const running = (st.in_flight || []).find((x) => x.slug === feature);
    return { ok: false, reason: running ? `a stage of ${feature} is already running (session ${running.session})` : `no build stage is ready${feature ? ` for ${feature}` : ''}: next is ${st.next}${st.detail ? ` (${st.detail})` : ''}` };
  }
  const slug = act.slug;
  // The feature is held first (under the run's lock: one stage per feature), then its checkout made and a stopped
  // build resumed, so two calls for one feature never race; whatever happens next, it is handed back.
  const child = d.uuid();
  const h = d.handTo(cwd, init, child, { conductor: String(session), slug });
  if (!h.ok) return h;
  const parkIt = (reason) => { const p = d.park(cwd, init, slug, reason) || {}; return { ok: true, slug, parked: slug, reason, blocked: p.blocked || [], done: !!p.done }; };
  let where;
  let retried = null;
  let remainingUsd = null;
  let installed = null;
  let r;
  try {
    try { where = d.checkout(cwd, slug, st); } catch (e) { return parkIt(`its checkout could not be made: ${e.message}`); }
    // A PR that conflicts with, or fell behind, the default branch is not the build's fault, and a session that only
    // polls the PR stops on it again (5.26.2: in project E's run every such recovery did, until the conductor ran sir
    // build sync by hand). The default branch is carried in first: clean, the merge is pushed and the build resumes at
    // ready; a conflict in code or a failing check leaves `next: sync` for this stage's session. Not counted as a
    // retry, since each one brings in something new; with nothing to bring in, it is an ordinary recovery.
    let synced = null;
    if (act.recover && !act.recover.budget && d.behind(where, slug)) {
      d.resume(where, slug);
      const s = d.sync(where, slug) || {};
      // Only a sync that brought something in this time skips the retry count. One already waiting for a session
      // (`sync` on the refusal) brought in nothing: an ordinary recovery, capped, so a conflict no session resolves is
      // parked rather than retried without end.
      if ((s.ok && s.merged) || ((s.conflicts || s.checks_failed) && !s.sync)) synced = s;
    }
    if (synced) retried = `${act.recover.reason} (sir build sync: ${synced.ok ? `${synced.summary || 'merged'}${synced.pushed ? ', pushed' : ''}` : synced.reason || 'left for this stage'})`;
    else if (act.recover) {
      if (act.recover.budget) return parkIt(`its budget is spent: ${act.recover.reason}`);
      if (act.recover.retries >= 1) return parkIt(`stopped again after a retry: ${act.recover.reason}`);
      if ((act.recover.total || 0) >= MAX_RECOVERIES) return parkIt(`stopped ${act.recover.total + 1} times: ${act.recover.reason}`);
      d.retry(cwd, init, slug, 'stop', act.recover.reason);
      d.resume(where, slug);
      retried = act.recover.reason;
    }
    if (act.started) {
      const bs = d.buildStatus(where, slug);
      const lim = bs && bs.ok && bs.budget && bs.budget.limits && bs.budget.limits.max_usd;
      if (Number.isFinite(lim)) remainingUsd = lim - ((bs.budget.used && bs.budget.used.usd) || 0);
    }
    installed = d.ensureDeps(where);
    r = d.spawn(where, loop.stageArgs(act.started ? slug : act.brief, { remainingUsd, sessionId: child }));
  } finally {
    d.handBack(cwd, init, child);
  }
  const row = { ts: new Date().toISOString(), slug, detail: act.detail, checkout: where, deps: installed, ...r, session: child, gate: loop.gateFor(where, child) };
  d.log(cwd, init, row);
  const out = { slug, stage: act.detail, checkout: where, ...(retried ? { retried } : {}), session: child, exit: r.exit, usd: r.usd, seconds: r.seconds, permission_denials: r.permission_denials || [], denied_calls: deniedCalls(r.denied), gate: row.gate, deps: installed };
  const halt = (reason) => { d.stop(cwd, init, { reason }); return { ok: false, stopped: true, reason, ...out }; };
  if (r.exit !== 0 || r.error) {
    const why = `the ${slug} stage session failed (exit ${r.exit}${r.error ? `: ${r.error}` : ''})`;
    if (d.retry(cwd, init, slug, 'stage_failure') >= 2) return { ...out, ...parkIt(`${why}, twice`) };
    return { ok: true, ...out, failed: why, note: 'the next stage tries it again in a fresh session' };
  }
  d.retry(cwd, init, slug, 'stage_ok');
  if (!d.traced(where, child)) return halt(`sir's hooks did not run in the ${slug} stage session ${child} (no session_start trace): the policy gate and done-gate were off. A new session must load sir with its hooks: install the plugin, or, when this session loads it with --plugin-dir, set SIR_STAGE_ARGS to a JSON array of the flags a stage session needs (e.g. ["--plugin-dir", "<path>"])`);
  return { ok: true, ...out };
}

// Whether the build's last `sir ship ready` result says its PR conflicts with, or is behind, the default branch.
function behindDefault(where, slug) {
  try {
    const bs = build.status(where, slug);
    if (!bs || !bs.ok || !bs.branch) return false;
    const rd = JSON.parse(fs.readFileSync(path.join(require('./ship').shipDirOf(work.context(where), bs.branch), 'ready.json'), 'utf8'));
    return Array.isArray(rd.reasons) && rd.reasons.some((x) => x && (x.kind === 'conflict' || x.kind === 'behind'));
  } catch { return false; }
}

// Claude Code's denials with what each call was: `Bash <command>`, `Write <path>` (the tool name alone says nothing).
function deniedCalls(denied) {
  return (Array.isArray(denied) ? denied : []).map((d) => {
    const i = d.tool_input || {};
    const what = i.command || i.file_path || i.path || i.url || i.pattern || '';
    return `${d.tool_name || 'unknown'}${what ? ` ${String(what).replace(/\s+/g, ' ').slice(0, 200)}` : ''}`;
  });
}

module.exports = { stage, checkoutOf, behindDefault };
