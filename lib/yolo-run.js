'use strict';
// `sir yolo run <initiative>`: a /sir:yolo run with no conducting session, from a person's terminal (the gate
// refuses it from Claude [owner-only]). `sir yolo status` says what is next. A build stage runs in a fresh headless
// session (`claude -p "/sir:build <brief|slug> --once"`, as `sir loop` runs one), so no stage re-reads the
// context of the features and tasks before it. A merge and the init after the scaffold need no model: they run
// here, through the same `sir yolo merge` and `sir yolo init` code with every check they make.
//
// Before each stage the run is handed to the new session (its id chosen here, passed as --session-id), so the
// gate's yolo exemptions and secret guard bind to it exactly as they bind to a typed /sir:yolo session. After
// it, the session must have been traced by sir's hooks, or the run stops: the gate would have been off.
// Like sir loop it never retries, resumes or waits: anything unexpected stops the run, and running it again
// resumes from there.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const yolo = require('./yolo');
const build = require('./build');
const loop = require('./loop');
const work = require('./work');

const MAX_STEPS = 500;

function logStep(cwd, init, row) {
  try {
    const f = path.join(path.dirname(yolo.statePath(work.context(cwd), init)), 'run.jsonl');
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.appendFileSync(f, JSON.stringify(row) + '\n');
  } catch { /* the log is a convenience; the run state is the record */ }
}

// deps (tests): start, status, merge, init, stop, rotate, buildStatus, stage(cwd, args), traced(cwd, session),
// log(cwd, init, row), say(text), uuid().
function run(cwd, init, { maxSteps = MAX_STEPS, deps = {} } = {}) {
  const d = {
    start: yolo.start, status: yolo.status, merge: yolo.merge, init: yolo.initAfterScaffold, stop: yolo.stop,
    rotate: yolo.rotateSession, buildStatus: build.status, stage: loop.runStage,
    traced: (c, s) => build.hooksTraced(work.context(c), s), log: logStep,
    say: (t) => process.stderr.write(`${t}\n`), uuid: () => crypto.randomUUID(), ...deps,
  };
  const steps = [];
  const end = (ok, extra) => ({ ok, initiative: init, steps, usd: Math.round(steps.reduce((a, s) => a + (s.usd || 0), 0) * 100) / 100, ...extra });
  const halt = (reason, extra = {}) => { d.stop(cwd, init, { reason }); return end(false, { reason: `${reason}. Address it, then sir yolo run ${init} resumes`, ...extra }); };
  const s = d.start(cwd, init, { terminal: true });
  if (!s.ok) return end(false, { reason: s.reason });
  d.say(`sir yolo run ${init}: ${(s.steps || []).join('; ') || 'started'}`);
  for (const w of s.warnings || []) d.say(`sir yolo run ${init}: warning: ${w}`);
  let prev = null;
  for (;;) {
    const st = d.status(cwd, init);
    if (!st.ok) return end(false, { reason: st.reason || 'sir yolo status failed' });
    const { next, detail } = st;
    const sum = { next, detail, merged: st.merged, total: st.total };
    if (next === 'done') return end(true, sum);
    if (next === 'stopped') return end(false, { ...sum, reason: `the run is stopped: ${detail}. Address it, then sir yolo run ${init} resumes` });
    const key = `${next}:${detail}`;
    if (prev === key) return halt(`no progress at ${next}: ${detail}`, sum);
    if (steps.length >= maxSteps) return halt(`ran ${maxSteps} steps without finishing`, sum);
    prev = key;
    d.say(`sir yolo run ${init}: ${next}${detail ? ` ${detail}` : ''} …`);
    if (next === 'merge' || next === 'init') {
      const r = next === 'merge' ? d.merge(cwd, init, { session: st.session }) : d.init(cwd, init, { session: st.session });
      const row = { ts: new Date().toISOString(), next, detail, slug: st.slug, ok: !!r.ok, ...(r.ok ? {} : { reason: r.reason }), ...(r.pr ? { pr: r.pr } : {}) };
      steps.push(row);
      d.log(cwd, init, row);
      if (!r.ok) {
        // sir yolo merge and init stop the run themselves on a refusal a person must resolve; any other refusal stops it here.
        if (!r.stopped) d.stop(cwd, init, { reason: `${next}: ${r.reason}` });
        return end(false, { ...sum, reason: `${next} refused: ${r.reason}. Address it, then sir yolo run ${init} resumes` });
      }
      d.say(`sir yolo run ${init}: ${next === 'merge' ? `PR #${r.pr} merged` : `init re-run on ${r.branch || 'no branch'}`}`);
      continue;
    }
    // next === 'build': one stage, in a fresh session the run is handed to first.
    const session = d.uuid();
    const h = d.rotate(cwd, init, session);
    if (!h.ok) return end(false, { ...sum, reason: h.reason });
    let remainingUsd = null;
    if (st.started) {
      const bs = d.buildStatus(cwd, st.slug);
      const lim = bs && bs.ok && bs.budget && bs.budget.limits && bs.budget.limits.max_usd;
      if (Number.isFinite(lim)) remainingUsd = lim - ((bs.budget.used && bs.budget.used.usd) || 0);
    }
    const r = d.stage(cwd, loop.stageArgs(st.started ? st.slug : st.brief, { remainingUsd, sessionId: session }));
    const row = { ts: new Date().toISOString(), next, detail, slug: st.slug, ...r, session: r.session || session, gate: loop.gateFor(cwd, r.session || session) };
    steps.push(row);
    d.log(cwd, init, row);
    d.say(`sir yolo run ${init}: ${st.slug} stage ended (exit ${r.exit}, $${r.usd == null ? '?' : r.usd}, ${r.seconds}s)`);
    if (r.exit !== 0 || r.error) return halt(`the ${st.slug} stage session failed (exit ${r.exit}${r.error ? `: ${r.error}` : ''})`, sum);
    if (!d.traced(cwd, session)) return halt(`sir's hooks did not run in the ${st.slug} stage session ${session} (no session_start trace): the policy gate and done-gate were off. Enable the sir plugin with its hooks`, sum);
    const pd = r.permission_denials || [];
    if (pd.length) d.say(`sir yolo run ${init}: Claude Code denied ${pd.length} call(s): ${[...new Set(pd)].join(', ')}`);
    for (const g of row.gate) d.say(`sir yolo run ${init}: sir's gate ${g.enforced ? 'denied' : 'would deny (warn mode)'} ${g.rule} ×${g.count}: ${g.command}${g.reason ? ` (${g.reason})` : ''}`);
  }
}

module.exports = { run, MAX_STEPS };
