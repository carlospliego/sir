'use strict';
// /sir:yolo: start, status, merge, init, stop. Exit 0 ok, 1 refused, 2 usage error.
const fs = require('fs');
const yolo = require('../../lib/yolo');

module.exports = ({ cmd, out, cwdOf }) => {
  const done = (r) => { out(r); return r.ok ? 0 : 1; };
  const usage = (text) => { out({ error: `usage: ${text}` }); return 2; };
  const sess = (flags) => (typeof flags.session === 'string' ? flags.session : null);

  cmd('yolo start', 'Start or resume an unattended run of a whole initiative: yolo start <initiative> --session <id> (queues every roadmap feature in phase order with its brief; refuses a missing initiative or brief, a session sir\'s hooks never traced, a session whose transcript has no /sir:yolo <initiative> a person typed, another active run, gh not authenticated, or a main checkout off the default branch and this initiative\'s build branches; clears a stop and resumes a stopped build; writes the yolo marker the gate honours)', (args, flags) => {
    if (!args[0]) return usage('yolo start <initiative> --session <id>');
    return done(yolo.start(cwdOf(flags), args[0], { session: sess(flags) }));
  });

  cmd('yolo status', 'What an unattended run does next (read-only): yolo status <initiative> → {next: build|init|merge|stopped|done, detail, slug, brief, started, queue[{slug, phase, state, pr}], merged, total, init, stopped}', (args, flags) => {
    if (!args[0]) return usage('yolo status <initiative>');
    return done(yolo.status(cwdOf(flags), args[0]));
  });

  cmd('yolo merge', 'Merge the current feature\'s green PR and fast-forward the default branch: yolo merge <initiative> --session <id> (re-checks the PR is open, from build/<slug> into the default branch, its head the local branch, and green; merges with yolo.merge_method and the head pinned; never --admin; a refusal stops the run)', (args, flags) => {
    if (!args[0]) return usage('yolo merge <initiative> --session <id>');
    return done(yolo.merge(cwdOf(flags), args[0], { session: sess(flags) }));
  });

  cmd('yolo init', 'After the scaffold merges: yolo init <initiative> --session <id> [--message-file F] (starts the next feature\'s build, re-runs init with what it detects, applies the recommended model routing and settings baseline, verifies, and commits those files on the build branch)', (args, flags) => {
    if (!args[0]) return usage('yolo init <initiative> --session <id> [--message-file F]');
    let message = null;
    if (typeof flags['message-file'] === 'string') message = fs.readFileSync(flags['message-file'], 'utf8').trim();
    return done(yolo.initAfterScaffold(cwdOf(flags), args[0], { session: sess(flags), message }));
  });

  cmd('yolo stop', 'Stop an unattended run: yolo stop <initiative> --reason "<text>" (clears the yolo marker; /sir:yolo <initiative> resumes)', (args, flags) => {
    if (!args[0] || typeof flags.reason !== 'string' || !flags.reason.trim()) return usage('yolo stop <initiative> --reason "<text>"');
    return done(yolo.stop(cwdOf(flags), args[0], { reason: flags.reason }));
  });

  cmd('yolo run', 'Run an initiative unattended from your own terminal (the gate refuses it from Claude), each build stage in a fresh headless session: yolo run <initiative> [--max-steps N] (starts or resumes the run as yolo start does; runs claude -p "/sir:build <brief|slug> --once" per stage in auto mode with nobody answering prompts, handing the run to that session first; merges and re-runs init itself; stops on a stopped run, a failed session, a session sir\'s hooks did not trace, no progress, or N steps; logs each step to .sir/runs/yolo/<initiative>/run.jsonl) → {ok, next, detail, merged, total, reason, steps[{next, detail, slug, exit, usd, permission_denials, gate, seconds}], usd}', (args, flags) => {
    if (!args[0]) return usage('yolo run <initiative> [--max-steps N]');
    const runner = require('../../lib/yolo-run');
    const max = flags['max-steps'] !== undefined ? Number(flags['max-steps']) : runner.MAX_STEPS;
    if (!Number.isInteger(max) || max < 1) return usage('--max-steps takes a positive integer');
    return done(runner.run(cwdOf(flags), args[0], { maxSteps: max }));
  });

  cmd('yolo abandon', 'Undo a run, from your own terminal (the gate refuses it from Claude): yolo abandon <initiative> [--reset] deletes its build branches, task worktrees and state, review runs and their ledger rows, and the run state; --reset also puts the default branch back where the run started, only when nothing merged', (args, flags) => {
    if (!args[0]) return usage('yolo abandon <initiative> [--reset]');
    return done(yolo.abandon(cwdOf(flags), args[0], { reset: !!flags.reset }));
  });
};
