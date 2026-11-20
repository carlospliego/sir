'use strict';
// /sir:build: start, status, assume, mark, stop, resume, budget, integrate. Exit 0 ok, 1 refused or not ok,
// 2 usage error.
const build = require('../../lib/build');

module.exports = ({ cmd, readInput, out, cwdOf }) => {
  // One result: a usage error exits 2, a refusal 1, anything else 0.
  const done = (r) => {
    out(r);
    if (r.usage) return 2;
    return r.ok ? 0 : 1;
  };
  const usage = (text) => { out({ error: `usage: ${text}` }); return 2; };
  const has = (v) => typeof v === 'string' && v.trim() !== '';

  cmd('build start', 'Start or resume a build: build start <slug> --brief <path> | build start <slug> --feature <feature-slug> [--tasks APP-115..APP-119 | A,B] (a planned feature\'s tasks, all or the listed ones: refuses an unplanned feature, an id not its task, or a listed task whose dependency outside the list is not on HEAD; the plan stage counts done; no brief needed) (cuts build/<slug> from the main checkout HEAD and switches to it; refuses a non-kebab-case slug, a missing brief, tracked changes outside sir state, the branch checked out in another worktree, or, with --session <id>, a session the sir SessionStart hook never traced (its hooks are not loaded); with existing state, switches back and returns resumed: true, --brief not needed)', (args, flags) => {
    if (!args[0]) return usage('build start <slug> --brief <path> | --feature <feature-slug> [--tasks <ids>]');
    if (flags.feature === true) return usage('build start <slug> --feature <feature-slug> [--tasks <ids>]');
    return done(build.start(cwdOf(flags), args[0], { brief: flags.brief || null, session: typeof flags.session === 'string' ? flags.session : null, feature: typeof flags.feature === 'string' ? flags.feature : null, tasks: flags.tasks || null }));
  });

  cmd('build status', `Next stage of a build (read-only): build status <slug> → {next: ${build.NEXT.join('|')}, detail, plan, parallel, batch[{id, files, depends_on}] (next: do; up to build.parallel ready tasks with no shared files; detail is its first), tasks[{id, step, commit, integrated, depends_on, files}], review, budget, stopped, assumptions, fixed, shipped}`, (args, flags) => {
    if (!args[0]) return usage('build status <slug>');
    return done(build.status(cwdOf(flags), args[0]));
  });

  cmd('build assume', 'Record an assumption (a question the build answered itself with its recommendation): build assume <slug> --json <file> {stage, question, answer, why} → appends to work/specs/<slug>/assumptions.md, returns {count}', (args, flags) => {
    if (!args[0] || flags.json === undefined) return usage('build assume <slug> --json <file>');
    return done(build.assume(cwdOf(flags), args[0], readInput(flags)));
  });

  cmd('build mark', 'Record a finished stage: build mark <slug> fixed --json <file> {review_run, fixed[], filed[]} | build mark <slug> shipped --json <file> {pr, url}', (args, flags) => {
    if (!args[0] || !['fixed', 'shipped'].includes(args[1]) || flags.json === undefined) return usage('build mark <slug> fixed|shipped --json <file>');
    return done(build.mark(cwdOf(flags), args[0], args[1], readInput(flags)));
  });

  cmd('build stop', 'Stop a build at a stage boundary: build stop <slug> --reason "<text>" [--stage S] (status then reports next: stopped)', (args, flags) => {
    if (!args[0] || !has(flags.reason)) return usage('build stop <slug> --reason "<text>" [--stage S]');
    return done(build.stop(cwdOf(flags), args[0], { reason: flags.reason, stage: flags.stage || null }));
  });

  cmd('build resume', 'Clear a stopped build once the cause is addressed: build resume <slug> (idempotent)', (args, flags) => {
    if (!args[0]) return usage('build resume <slug>');
    return done(build.resume(cwdOf(flags), args[0]));
  });

  cmd('build budget', 'Budget used since the build started: build budget <slug> → {used: {tool_calls, tokens, subagent_tokens}, limits: {max_tool_calls, max_tokens}, exceeded, over[]}; counts .sir/runs/traces.jsonl (tool calls; per session the last Stop token total; per subagent the last SubagentStop total, subagent transcripts included)', (args, flags) => {
    if (!args[0]) return usage('build budget <slug>');
    const r = build.budget(cwdOf(flags), args[0]);
    out(r);
    return r.ok === false ? 1 : 0; // exceeded is reported, not an error
  });

  cmd('build sync', 'Carry the default branch, as origin has it now, into the build branch: build sync <slug> [--push] [--continue] (nothing when it already holds it; else a merge commit, conflicts in sir state resolved by sir (records kept from both sides, init files taken from the default branch and init re-run), then every check; clean and green: pushed with --push and the saved ship ready result dropped. A conflict in any other file or a failing check is left for a session: build status says next: sync; resolve the files or fix the code, then build sync <slug> --continue, after which the build is reviewed, fixed and shipped again)', (args, flags) => {
    if (!args[0]) { out({ error: 'usage: build sync <slug> [--push] [--continue]' }); return 2; }
    const r = build.sync(cwdOf(flags), args[0], { push: !!flags.push, cont: !!flags.continue });
    out(r);
    return r.ok ? 0 : 1;
  });

  cmd('build integrate', 'Put a committed task on the build branch: build integrate <slug> <ID> (main checkout on build/<slug>; the task run state has a commit from sir task commit; idempotent). Fast-forwards when it can, otherwise cherry-picks the whole change of the task since its branch met the build branch, as one commit, and runs the checks there (mode); a conflict where every conflicted file is an append-only hot file and both sides only appended keeps both blocks (appends_merged); a conflict or failing checks restore the branch and requeue the task (requeued: true, exit 1) to run again alone; a second failure stops the build. A clean pick returns reverify: true: the task is integrated only after sir build reverify, and nothing else integrates meanwhile', (args, flags) => {
    if (!args[0] || !args[1]) return usage('build integrate <slug> <ID>');
    return done(build.integrate(cwdOf(flags), args[0], args[1]));
  });

  cmd('build reverify', 'Integrate a cherry-picked task once its criteria pass again on the build branch: build reverify <slug> <ID> (every agent-judged AC needs a verifier return logged after the pick and recorded with sir verify record --from-log, verified with cwd = the main checkout; enumerate gates run here). All PASS → integrated; a non-PASS undoes the pick and requeues the task (requeued: true, exit 1); not yet verified, or the branch moved since the pick → refused', (args, flags) => {
    if (!args[0] || !args[1]) return usage('build reverify <slug> <ID>');
    return done(build.reverify(cwdOf(flags), args[0], args[1]));
  });

  cmd('build batch-check', 'After a batch\'s surveys: build batch-check <slug> <ID…> (batch order) → {keep[], defer[], why[]}: the tasks that still run together now that their survey files are known (no shared files, no hot files, none without known files); release the claims of the deferred ones', (args, flags) => {
    if (args.length < 2) return usage('build batch-check <slug> <ID…>');
    return done(build.batchCheck(cwdOf(flags), args[0], args.slice(1)));
  });

  cmd('build parallel-stats', 'How well task file predictions hold (read-only): build parallel-stats → {tasks, no_prediction, missed, miss_rate, pairs: {predicted_disjoint, actually_overlapped, rate}, hot[], hot_append[] (hot files mostly appended to, each with a suggestion), unsafe} over every task with a commit (predicted: contract Inputs plus survey files; actual: the commit)', (args, flags) => done(build.parallelStats(cwdOf(flags))));

  cmd('build parallel-reset', 'Clear the parallel-unsafe mark (a check failed beside another checkout\'s checks and passed alone on the same tree): build parallel-reset, once the checks no longer share state between checkouts', (args, flags) => done(build.parallelReset(cwdOf(flags))));
};
