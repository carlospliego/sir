'use strict';
// `task begin` and `task finish`: the CLI steps /sir:do runs around a task, as one call each (docs/roadmap.md,
// Phase 2). Each runs the same commands, in the same order, as the steps it replaces, and stops at the first one
// that fails. Every step is safe to repeat, so after a failure the whole command can simply be run again.
const path = require('path');
const { spawnSync } = require('child_process');
const work = require('../../lib/work');
const quick = require('../../lib/quick');

const SIR = path.join(__dirname, '..', 'sir.js');

// Run sir subcommands in order; stop at the first that fails. { ok, steps: [{ step, ok, out }], stopped_at? }
function sequence(cwd, steps) {
  const done = [];
  for (const [step, args] of steps) {
    const r = spawnSync(process.execPath, [SIR, ...args], { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    let res = null;
    try { res = JSON.parse(r.stdout); } catch { res = (r.stdout || r.stderr || '').trim(); }
    const ok = r.status === 0 && !(res && typeof res === 'object' && res.ok === false);
    done.push({ step, ok, out: res });
    if (!ok) return { ok: false, steps: done, stopped_at: step };
  }
  return { ok: true, steps: done };
}

module.exports = ({ cmd, out, cwdOf }) => {
  cmd('task begin', 'Start a task: task begin <ID> --session S [--ttl SEC] = task claim, task active, task state {"step":"surveying","quick":<eligible>}; reports quick {eligible, files, reasons} (the small-change path); stops at the first failure; safe to re-run', (args, flags) => {
    const id = args[0];
    if (!id || !flags.session || flags.session === true) { out({ error: 'usage: task begin <ID> --session S [--ttl SEC]' }); return 2; }
    const ttl = flags.ttl ? ['--ttl', String(flags.ttl)] : [];
    // GAPS.md G6: whether this task takes the small-change path, recorded in run state with the checkpoint.
    const ctx = work.context(cwdOf(flags));
    const t = work.load(ctx, id);
    const q = t.parsed ? quick.check(ctx, t.parsed) : { eligible: false, files: [], reasons: ['no contract'] };
    const r = sequence(cwdOf(flags), [
      ['claim', ['task', 'claim', id, '--session', flags.session, ...ttl]],
      ['active', ['task', 'active', id, '--session', flags.session]],
      ['checkpoint', ['task', 'state', id, '--json', JSON.stringify({ step: 'surveying', quick: q.eligible })]],
    ]);
    // GAPS.md G28: the files this repo's tasks change and read most, for the surveyor or the session to start from.
    const g = ctx.config.graph && ctx.config.graph.enabled !== false ? { enabled: true, hot: require('../../lib/graph').hot(ctx.runs, ctx.root, { limit: 10 }).map((h) => h.file) } : { enabled: false };
    out({ id, ...r, quick: q, graph: g });
    return r.ok ? 0 : 1;
  });

  cmd('task finish', 'Finish a verified task: task finish <ID> --session S [--json <receipt input>] [--commit --cwd <worktree>] [--keep-active] = receipt write, [task commit], task done, task state {"step":"done"}, task active --clear (only while it is this task; never with --keep-active, for a batch), task release; refuses a task whose last verification is not all PASS; stops at the first failure; safe to re-run', (args, flags) => {
    const id = args[0];
    if (!id || !flags.session || flags.session === true) { out({ error: 'usage: task finish <ID> --session S [--json <receipt input>] [--commit --cwd <worktree>]' }); return 2; }
    const ctx = work.context(cwdOf(flags));
    const t = work.load(ctx, id);
    const last = (work.getRunState(ctx, id) || {}).last_verification;
    // Criteria marked `- after: commit` are still to run until the task's commit: only `--commit` (sir task commit)
    // runs them, so without it the task cannot finish.
    const pending = t.parsed ? t.parsed.acceptance_criteria.filter((a) => a.after === 'commit' && !a.checked).map((a) => a.index) : [];
    if (!t.parsed || !last || last.all_pass !== true || (!t.parsed.verified_on && !(pending.length && flags.commit))) {
      const why = pending.length && !flags.commit && last && last.all_pass === true
        ? `AC${pending.join(', AC')} ${pending.length > 1 ? 'are' : 'is'} checked after the commit: finish with --commit --cwd <worktree>, whose sir task commit runs ${pending.length > 1 ? 'them' : 'it'} on the commit`
        : '`sir verify record` must report all_pass: true before the task is finished';
      out({ ok: false, id, reason: `${id} is not verified: ${why}`, ...(pending.length ? { after_commit: pending } : {}) });
      return 1;
    }
    const main = ctx.root;
    // The steps run in the main checkout: a receipt input file named relative to the caller is passed as an absolute path.
    let receiptIn = flags.json && flags.json !== true ? String(flags.json) : null;
    if (receiptIn && receiptIn !== '-' && !/^\s*[[{"]/.test(receiptIn)) receiptIn = path.resolve(cwdOf(flags), receiptIn);
    const steps = [['receipt', ['receipt', 'write', id, ...(receiptIn ? ['--json', receiptIn] : [])]]];
    if (flags.commit) steps.push(['commit', ['task', 'commit', id, ...(flags.cwd ? ['--cwd', cwdOf(flags)] : [])]]);
    steps.push(['done', ['task', 'done', id]], ['checkpoint', ['task', 'state', id, '--json', JSON.stringify({ step: 'done' })]]);
    // A batch keeps the active task on its first task until the whole batch ends: clear it only when it is this one.
    const active = work.getActive(ctx);
    if (!flags['keep-active'] && active && (active.id || active.task_id) === id) steps.push(['clear-active', ['task', 'active', '--clear']]);
    steps.push(['release', ['task', 'release', id, '--session', flags.session]]);
    const r = sequence(main, steps);
    out({ id, ...r });
    return r.ok ? 0 : 1;
  });
};
