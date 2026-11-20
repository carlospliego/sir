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

  cmd('yolo status', 'What an unattended run does next (read-only): yolo status <initiative> → {next: build|init|merge|stopped|done, detail, slug, brief, started, recover, queue[{slug, phase, state, pr}], merged, total, parked, blocked, guard_denials, init, stopped}', (args, flags) => {
    if (!args[0]) return usage('yolo status <initiative>');
    return done(yolo.status(cwdOf(flags), args[0]));
  });

  cmd('yolo merge', 'Merge the current feature\'s green PR and fast-forward the default branch: yolo merge <initiative> --session <id> (re-checks the PR is open, from build/<slug> into the default branch, its head the local branch, and green; merges with yolo.merge_method and the head pinned; never --admin; a PR that cannot merge as built parks the feature; checks still running refuse with pending; only GitHub refusing the merge, or a main checkout sir cannot put on the default branch, stops the run)', (args, flags) => {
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

  cmd('yolo park', 'Set a feature aside and go on with the rest: yolo park <initiative> [<slug>] --session <id> --reason "<text>" (the current feature when no slug; every feature that depends on it is skipped; the final report lists both; /sir:yolo <initiative> typed again unparks them)', (args, flags) => {
    if (!args[0] || typeof flags.reason !== 'string' || !flags.reason.trim()) return usage('yolo park <initiative> [<slug>] --session <id> --reason "<text>"');
    return done(yolo.park(cwdOf(flags), args[0], args[1] || null, { reason: flags.reason, session: sess(flags) }));
  });

  cmd('yolo stage', 'One build stage of the run in a fresh headless session: yolo stage <initiative> --session <conductor> (only the session that owns the run, when status says build; hands the run to a new session, runs claude -p "/sir:build <brief|slug> --once" in auto mode with nobody answering prompts, hands it back; a stopped build is resumed once per stop, then parked; a failed session is tried once more, then parked; only a session sir\'s hooks did not trace stops the run; logs to .sir/runs/yolo/<initiative>/stages.jsonl) → {ok, slug, stage, session, exit, usd, seconds, permission_denials, gate, deps, retried, failed, parked, blocked, reason, stopped}', (args, flags) => {
    if (!args[0]) return usage('yolo stage <initiative> --session <id>');
    return done(require('../../lib/yolo-stage').stage(cwdOf(flags), args[0], { session: sess(flags) }));
  });

  cmd('yolo abandon', 'Undo a run, from your own terminal (the gate refuses it from Claude): yolo abandon <initiative> [--reset] deletes its build branches, task worktrees and state, review runs and their ledger rows, and the run state; --reset also puts the default branch back where the run started, only when nothing merged', (args, flags) => {
    if (!args[0]) return usage('yolo abandon <initiative> [--reset]');
    return done(yolo.abandon(cwdOf(flags), args[0], { reset: !!flags.reset }));
  });
};
