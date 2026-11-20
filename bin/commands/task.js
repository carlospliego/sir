'use strict';
const fs = require('fs');
const path = require('path');
const work = require('../../lib/work');
const todo = require('../../lib/todo');
const task = require('../../lib/task');
const lease = require('../../lib/lease');
const journal = require('../../lib/journal');
const guard = require('../../lib/test-guard');

module.exports = ({ cmd, readInput, out, cwdOf, today }) => {
  const ctxOf = (flags) => work.context(cwdOf(flags));
  const lockDir = (ctx) => path.join(ctx.runs, 'locks', 'todo.lock');
  // Pending `task amend` proposals (outside /sir:yolo), which the owner applies with `task repin <ID> --accept`.
  const proposalPath = (ctx, id) => path.join(ctx.runs, 'tasks', id, 'amend-proposal.json');
  const readProposals = (ctx, id) => { try { const p = JSON.parse(fs.readFileSync(proposalPath(ctx, id), 'utf8')).proposals; return Array.isArray(p) ? p : []; } catch { return []; } };

  cmd('task next-id', 'Show the next free task id (does not reserve it)', (args, flags) => {
    const ctx = ctxOf(flags);
    const { prefix, id_digits: d } = ctx.config.project;
    out({ id: todo.formatId(prefix, todo.maxNumber(ctx.workDir, prefix) + 1, d) });
  });

  cmd('task add', 'Add a task: --json {title, goal, inputs?, constraints?, plan?, acceptance_criteria[], depends_on[]} (or --title for entry-only)', (args, flags) => {
    const ctx = ctxOf(flags);
    const inp = readInput(flags) || { title: flags.title };
    if (!inp.title) throw new Error('title is required');
    const hasContract = !!(inp.goal || (inp.acceptance_criteria || []).length);
    if (hasContract) {
      // Validate the contract before reserving an id, so a bad contract never leaves a dangling entry.
      const probe = task.parse(task.render({ ...inp, id: `${ctx.config.project.prefix}-${'9'.repeat(ctx.config.project.id_digits)}` }));
      const pre = task.lint(probe);
      if (pre.errors.length && !flags.force) {
        out({ ok: false, errors: pre.errors, warnings: pre.warnings, hint: 'fix the contract (or pass --force to save it as a draft)' });
        return 1;
      }
    }
    const add = () => {
      const { id, link } = todo.addEntry(ctx.workDir, {
        prefix: ctx.config.project.prefix, digits: ctx.config.project.id_digits, title: inp.title, lockDir: lockDir(ctx), withFile: hasContract, shared: require('../../lib/checks').sharedRuns(ctx.runs),
      });
      let file = null;
      let lint = null;
      if (hasContract) {
        file = path.join(ctx.workDir, link);
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, task.render({ ...inp, id }));
        lint = task.lint(task.parse(fs.readFileSync(file, 'utf8')), { expectId: id });
      }
      // An entry with no contract is never ready: `task next` lists it under needs_plan until it gets one.
      const needsPlan = !hasContract || !!(lint && lint.errors.length);
      return {
        ok: true, id, todo: path.relative(ctx.root, ctx.paths.todo), file: file && path.relative(ctx.root, file), lint, needs_plan: needsPlan,
        ...(hasContract ? {} : { hint: `${id} has no contract yet, so /sir:do next will not pick it: run /sir:do ${id} to plan it, or file it with --json {title, goal, acceptance_criteria}` }),
      };
    };
    // With --idempotency-key, a retried call (e.g. after a timeout) replays the first result.
    if (!flags['idempotency-key']) { out(add()); return 0; }
    const r = journal.once(ctx.runs, `task-add:${flags['idempotency-key']}`, 'task-add', add);
    out({ ...r.result, replayed: r.replayed });
    return 0;
  });

  cmd('task import', 'Create many contracts in order: task import --json {"tasks": [{key, title, goal, inputs?, constraints?, plan?, acceptance_criteria[], depends_on[] (keys or ids)}]} → {key: id}', (args, flags) => {
    const ctx = ctxOf(flags);
    const inp = readInput(flags) || {};
    const list = Array.isArray(inp) ? inp : inp.tasks;
    if (!Array.isArray(list) || !list.length) throw new Error('--json needs {"tasks": [...]}');
    const keys = new Set();
    for (const t of list) {
      if (!t.key || !t.title) throw new Error('every task needs a key and a title');
      if (keys.has(t.key)) throw new Error(`duplicate key ${t.key}`);
      keys.add(t.key);
    }
    // Validate every contract before creating any (an import is all-or-nothing up front).
    const probeId = `${ctx.config.project.prefix}-${'9'.repeat(ctx.config.project.id_digits)}`;
    const bad = [];
    for (const t of list) {
      const l = task.lint(task.parse(task.render({ ...t, depends_on: [], id: probeId })));
      if (l.errors.length) bad.push({ key: t.key, errors: l.errors });
    }
    if (bad.length && !flags.force) { out({ ok: false, invalid: bad }); return 1; }
    const open = new Map(work.list(ctx).filter((e) => !e.done).map((e) => [e.title.toLowerCase(), e.id]));
    const map = {};
    const created = [];
    const existing = [];
    for (const t of list) {
      const deps = (t.depends_on || []).map((d) => map[d] || d);
      const unknown = deps.filter((d) => !/^[A-Z][A-Z0-9]{1,9}-\d{2,6}$/.test(d));
      if (unknown.length) throw new Error(`${t.key}: depends on unknown key(s) ${unknown.join(', ')} (dependencies must come first)`);
      const already = open.get(t.title.trim().toLowerCase());
      if (already) { map[t.key] = already; existing.push(already); continue; }
      const { id, link } = todo.addEntry(ctx.workDir, { prefix: ctx.config.project.prefix, digits: ctx.config.project.id_digits, title: t.title, lockDir: lockDir(ctx), withFile: true, shared: require('../../lib/checks').sharedRuns(ctx.runs) });
      const file = path.join(ctx.workDir, link);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      const { key, ...contract } = t;
      fs.writeFileSync(file, task.render({ ...contract, depends_on: deps, id }));
      map[key] = id;
      created.push(id);
    }
    out({ ok: true, map, created, existing });
  });

  cmd('task write', 'Write/replace the contract for an existing id: task write <ID> --json {...}', (args, flags) => {
    const ctx = ctxOf(flags);
    const id = args[0];
    if (!id) throw new Error('usage: task write <ID> --json {...}');
    const entry = work.list(ctx).find((e) => e.id === id);
    if (!entry) throw new Error(`${id} is not in todo.md`);
    const inp = readInput(flags) || {};
    const existing = work.taskFile(ctx, id);
    if (existing && !flags.replace) throw new Error(`${path.relative(ctx.root, existing)} exists; pass --replace to overwrite`);
    const rendered = task.render({ title: entry.title, ...inp, id });
    const lint = task.lint(task.parse(rendered), { expectId: id });
    if (lint.errors.length && !flags.force) { out({ ok: false, ...lint }); return 1; }
    const file = path.join(ctx.paths.tasks, `${id}.md`);
    fs.mkdirSync(ctx.paths.tasks, { recursive: true });
    fs.writeFileSync(file, rendered);
    // The contract's title is the task's title: the todo entry follows it (an entry added as a placeholder is renamed).
    const title = task.parse(rendered).title;
    if (!entry.link || (title && title !== entry.title)) todo.withLock(lockDir(ctx), () => todo.setLink(ctx.workDir, id, `tasks/${id}.md`, title));
    out({ ok: true, id, file: path.relative(ctx.root, file), lint });
  });

  cmd('task validate', 'Lint a contract (errors block /sir:do; warnings ask)', (args, flags) => {
    const ctx = ctxOf(flags);
    const t = work.load(ctx, args[0]);
    out({ id: args[0], file: t.file && path.relative(ctx.root, t.file), errors: t.lint.errors, warnings: t.lint.warnings });
    return t.lint.errors.length ? 1 : 0;
  });

  cmd('task show', 'Parsed contract + run state as JSON; with --session S also the context that session holds and whether a fresh session is advised (context.fresh_session_tokens)', (args, flags) => {
    const ctx = ctxOf(flags);
    const t = work.load(ctx, args[0]);
    const res = { ...t, file: t.file && path.relative(ctx.root, t.file), run_state: work.getRunState(ctx, args[0]) };
    if (flags.session && flags.session !== true) {
      // Every turn of a task re-reads the whole session context, so a task started late in a long session costs
      // several times what it costs in a fresh one (GAPS.md G6).
      const threshold = ctx.config.context.fresh_session_tokens;
      const used = require('../../lib/trace').contextTokens(ctx, String(flags.session));
      res.session = { context_tokens: used, fresh_advised: !!(threshold && used !== null && used > threshold), threshold };
    }
    out(res);
  });

  cmd('task list', 'List todo entries (--open for open only)', (args, flags) => {
    const ctx = ctxOf(flags);
    const all = work.list(ctx);
    out(flags.open ? all.filter((e) => !e.done) : all);
  });

  cmd('task next', 'Rank open tasks: ready > needs_plan > blocked; tasks leased by other sessions are listed under leased (task next [N] [--session S])', (args, flags) => {
    const ctx = ctxOf(flags);
    const n = work.next(ctx, 1000);
    const held = lease.heldByOthers(ctx.runs, flags.session || null);
    const isFree = (r) => !held[r.id];
    const k = parseInt(args[0] || '1', 10);
    const ready = n.ready.filter(isFree);
    out({ pick: ready.slice(0, k).map((r) => r.id), ready, needs_plan: n.needs_plan, blocked: n.blocked, leased: Object.values(held).map((l) => ({ id: l.task_id, session: l.session, expires: l.expires })) });
  });

  cmd('task claim', 'Lease a task for this session: task claim <ID> --session S [--ttl SEC] (fails if another live session holds it)', (args, flags) => {
    const ctx = ctxOf(flags);
    const entries = work.list(ctx);
    if (!entries.some((e) => e.id === args[0])) throw new Error(`${args[0]} is not in todo.md`);
    // A task cannot start before its dependencies are done (e.g. an API task before the schema task it builds on).
    const t = work.load(ctx, args[0]);
    const done = new Set(entries.filter((e) => e.done).map((e) => e.id));
    const unmet = t.parsed ? t.parsed.depends_on.filter((d) => !done.has(d)) : [];
    if (unmet.length && !flags['ignore-deps']) { out({ ok: false, blocked_by: unmet, reason: `${args[0]} depends on ${unmet.join(', ')}, which ${unmet.length > 1 ? 'are' : 'is'} not done` }); return 1; }
    const r = lease.claim(ctx.runs, args[0], { session: flags.session, ttlSec: flags.ttl ? parseInt(flags.ttl, 10) : undefined });
    out(r);
    return r.ok ? 0 : 1;
  });

  cmd('task release', 'Release a task lease: task release <ID> --session S [--force]', (args, flags) => {
    const ctx = ctxOf(flags);
    const r = lease.release(ctx.runs, args[0], { session: flags.session, force: !!flags.force });
    out(r);
    return r.ok ? 0 : 1;
  });

  cmd('task check-ac', 'Set AC checkbox: task check-ac <ID> <index> [--uncheck]', (args, flags) => {
    const ctx = ctxOf(flags);
    const file = work.taskFile(ctx, args[0]);
    if (!file) throw new Error(`no task file for ${args[0]}`);
    fs.writeFileSync(file, task.setAcChecked(fs.readFileSync(file, 'utf8'), parseInt(args[1], 10), !flags.uncheck));
    out({ ok: true });
  });

  cmd('task stamp', 'Write "All criteria verified <today>." (or --clear)', (args, flags) => {
    const ctx = ctxOf(flags);
    const file = work.taskFile(ctx, args[0]);
    if (!file) throw new Error(`no task file for ${args[0]}`);
    fs.writeFileSync(file, task.setVerified(fs.readFileSync(file, 'utf8'), flags.clear ? null : today()));
    out({ ok: true, date: flags.clear ? null : today() });
  });

  cmd('task done', 'Mark a todo entry [x] (in the main checkout); --undo to reopen', (args, flags) => {
    const ctx = ctxOf(flags);
    todo.withLock(lockDir(ctx), () => todo.markDone(ctx.workDir, args[0], !flags.undo));
    out({ ok: true, id: args[0], done: !flags.undo });
  });

  cmd('task drop', 'Remove a task that was never started (mistaken or duplicate): task drop <ID> --reason "…" (recorded in work/dropped.jsonl)', (args, flags) => {
    const ctx = ctxOf(flags);
    const id = args[0];
    if (!id || !flags.reason || flags.reason === true) throw new Error('usage: task drop <ID> --reason "<why>"');
    const st = work.getRunState(ctx, id);
    if (st && st.step) throw new Error(`${id} has started (step ${st.step}); finish it or leave it for the author`);
    const removed = todo.withLock(lockDir(ctx), () => todo.drop(ctx.workDir, id, flags.reason));
    out({ ok: true, id, removed });
  });

  cmd('task archive', 'Move a done task to done/ and rewrite its todo link', (args, flags) => {
    const ctx = ctxOf(flags);
    const moved = todo.withLock(lockDir(ctx), () => todo.archive(ctx.workDir, args[0]));
    out({ ok: true, id: args[0], moved });
  });

  cmd('task active', 'Get/set the active task: task active [<ID>|--clear]', (args, flags) => {
    const ctx = ctxOf(flags);
    if (flags.clear) { work.setActive(ctx, null); out({ active: null }); return; }
    if (args[0]) {
      if (!work.list(ctx).some((e) => e.id === args[0])) throw new Error(`${args[0]} is not in todo.md`);
      out({ active: work.setActive(ctx, args[0], flags.session ? { session_id: flags.session } : {}) });
      return;
    }
    out({ active: work.getActive(ctx) });
  });

  cmd('task commit', 'Commit a verified task in its worktree (build mode): task commit <ID> [--cwd <worktree>] (default: the worktree in run state); stages every change except sir state (work/, .sir/, .claude/worktrees/), commits "<ID>: <title>", records commit in run state; never on the default branch; idempotent', (args, flags) => {
    if (!args[0]) { out({ error: 'usage: task commit <ID> [--cwd <worktree>]' }); return 2; }
    const r = require('../../lib/build').commitTask(cwdOf(flags), args[0], { where: flags.cwd ? cwdOf(flags) : null });
    out(r);
    return r.ok ? 0 : 1;
  });

  cmd('task state','Get/set run checkpoint: task state <ID> [--json {step, worktree, branch, base_commit, attempts}] (the first step "implementing" pins the acceptance criteria: ac_pin; --json never sets ac_pin or allowed_tests)', (args, flags) => {
    const ctx = ctxOf(flags);
    const patch = readInput(flags);
    if (!patch) { out(work.getRunState(ctx, args[0])); return 0; }
    for (const k of ['ac_pin', 'allowed_tests', 'ac_amendments']) if (Object.prototype.hasOwnProperty.call(patch, k)) throw new Error(`task state does not take ${k}: it is set by task state step "implementing", task allow-test, task amend (under /sir:yolo) and (the owner) task repin. To correct a pinned criterion outside /sir:yolo, propose it: task amend ${args[0]} --session \${CLAUDE_SESSION_ID} --propose --json <file> {index, text, reason}, then give the owner the command it prints`);
    const prev = work.getRunState(ctx, args[0]) || {};
    if (patch.step === 'implementing' && !prev.ac_pin) {
      const t = work.load(ctx, args[0]);
      if (t.parsed && t.parsed.acceptance_criteria.length) patch.ac_pin = guard.pinOf(t.parsed);
    }
    out(work.setRunState(ctx, args[0], patch));
    return 0;
  });

  cmd('task allow-test', 'Let this task change an existing test its contract does not list: task allow-test <ID> <test path> --reason "<why>" (the path is repo-relative and must be a test file at the base commit; appends an acceptance criterion the verifier and refuter judge, and records the amendment in run state; idempotent per file)', (args, flags) => {
    const ctx = ctxOf(flags);
    const [id, raw] = args;
    if (!id || !raw) throw new Error('usage: task allow-test <ID> <test path> --reason "<why>"');
    const reason = typeof flags.reason === 'string' ? flags.reason.trim() : '';
    if (!reason) throw new Error('--reason is required: say why this task must change the test (the refuter judges it)');
    const rel = raw.replace(/^\.\//, '');
    const st = work.getRunState(ctx, id) || {};
    if (!st.base_commit) throw new Error(`${id} has no base_commit in run state: start the task first`);
    const globs = (ctx.config.paths && Array.isArray(ctx.config.paths.tests) && ctx.config.paths.tests.length) ? ctx.config.paths.tests : undefined;
    if (!guard.isTestPath(rel, globs)) throw new Error(`${rel} is not a test file (paths.tests); only existing tests are guarded`);
    if (!guard.existsAt(st.worktree && fs.existsSync(st.worktree) ? st.worktree : ctx.root, st.base_commit, rel)) throw new Error(`${rel} does not exist at the base commit ${st.base_commit.slice(0, 12)}: a new test needs no allowance`);
    const t = work.load(ctx, id);
    if (!t.parsed) throw new Error(`no contract for ${id}`);
    if ((t.parsed.tests_to_change || []).includes(rel)) { out({ ok: true, id, path: rel, already_listed: true }); return 0; }
    const prevA = (st.allowed_tests || []).find((a) => a.path === rel);
    if (prevA) { out({ ok: true, id, path: rel, ac_index: t.parsed.acceptance_criteria.findIndex((a) => a.text === prevA.ac_text) + 1, replayed: true }); return 0; }
    const acText = guard.amendmentText(rel, reason);
    fs.writeFileSync(t.file, task.appendAc(fs.readFileSync(t.file, 'utf8'), acText));
    const allowed = [...(st.allowed_tests || []), { path: rel, reason, ac_text: acText, at: new Date().toISOString() }];
    work.setRunState(ctx, id, { allowed_tests: allowed });
    const after = task.parse(fs.readFileSync(t.file, 'utf8'));
    out({ ok: true, id, path: rel, ac_index: after.acceptance_criteria.length, hint: 'verify the new criterion like the others: the refuter judges whether the change weakens the test' });
    return 0;
  });

  // Outside /sir:yolo (5.25.0) amend proposes: the same checks, then a pending entry in amend-proposal.json that
  // changes neither the contract nor the pin; the owner applies it with one command typed in Claude Code
  // (`! node <sir.js> task repin <ID> --accept`). --propose proposes even when a /sir:yolo run is active for the
  // session named, so the gate can let a main thread propose without letting it apply.
  cmd('task amend', 'Correct one pinned acceptance criterion the session found wrong: task amend <ID> --session <id> [--propose] --json <file> {index, text, reason}. Under /sir:yolo (no --propose) it rewrites the criterion in the contract and the pin, records the amendment in run state and as a build assumption the PR lists. Otherwise, or with --propose, it only proposes: it writes .sir/runs/tasks/<ID>/amend-proposal.json and prints the one command the owner types to accept (task repin <ID> --accept). Refused for a criterion a verifier or refuter judged, an allow-test criterion, or past 2 per task (amended or proposed)', (args, flags) => {
    const ctx = ctxOf(flags);
    const id = args[0];
    const inp = readInput(flags) || {};
    if (!id || !flags.session) throw new Error('usage: task amend <ID> --session <id> [--propose] --json <file> {index, text, reason}');
    const reason = String(inp.reason || '').replace(/\s+/g, ' ').trim();
    if (!reason) throw new Error('reason is required: say what the criterion gets wrong, citing the spec, plan or code');
    const run = flags.propose ? null : require('../../lib/yolo').activeFor(ctx.root, String(flags.session));
    const applying = !!(run && run.slug);
    const t = work.load(ctx, id);
    if (!t.parsed) throw new Error(`no contract for ${id}`);
    const rel = path.relative(ctx.root, t.file);
    const st = work.getRunState(ctx, id) || {};
    const index = Number(inp.index);
    const pending = applying ? [] : readProposals(ctx, id).filter((p) => p.index !== index);
    const judged = new Set(require('../../lib/verdicts').read(ctx.runs, id).map((r) => r.ac_index));
    for (const r of require('../../lib/verify').readAcs(ctx, id).runs || []) for (const x of r.results || []) judged.add(x.index);
    // A pending proposal counts toward the cap like an amendment: the owner accepting them all must stay within it.
    const capState = { ...st, ac_amendments: [...(st.ac_amendments || []), ...pending] };
    const issue = guard.amendIssue({ id, index, text: inp.text, state: capState, judged: [...judged], file: rel });
    if (issue) throw new Error(issue);
    const text = String(inp.text).replace(/\s+/g, ' ').trim();
    const crit = task.criterionIssue(text);
    if (crit && crit.level === 'error') throw new Error(`the new AC${index} is ${crit.message}`);
    const from = st.ac_pin.texts[index - 1];
    const cur = t.parsed.acceptance_criteria[index - 1];
    if (!cur || cur.text !== from) throw new Error(`AC${index} in ${rel} no longer matches the pin: it reads "${cur ? cur.text : '(missing)'}", pinned "${from}". Restore it in ${rel} to the pinned text, then amend. If the owner changed it on purpose, they re-pin by typing \`${guard.repinCommand(id, { cwd: ctx.root })}\` in Claude Code`);
    const at = new Date().toISOString();
    if (!applying) {
      const proposals = [...pending, { index, from, to: text, reason, at, session: String(flags.session) }];
      const file = proposalPath(ctx, id);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, JSON.stringify({ id, proposals }, null, 2) + '\n');
      const ownerCommand = guard.repinCommand(id, { accept: true, cwd: ctx.root });
      const changes = proposals.map((p) => `AC${p.index}: "${p.from}" -> "${p.to}" (${p.reason})`);
      out({
        ok: true, proposed: true, id, index, from, to: text, proposal: path.relative(ctx.root, file), proposals: proposals.length,
        owner_command: ownerCommand, changes,
        tell_owner: `${id}'s acceptance criteria need the owner's OK to change (they are pinned). To accept, type this in Claude Code (the ! prefix runs it outside my tool calls): ${ownerCommand}\nIt will change ${rel}:\n${changes.map((c) => `- ${c}`).join('\n')}\nTo decline, do nothing; to change something else, edit ${rel} and type ${guard.repinCommand(id, { cwd: ctx.root })}.`,
        hint: 'tell the owner tell_owner word for word, checkpoint awaiting-user and wait; never run task repin yourself (the gate denies it)',
      });
      return 0;
    }
    fs.writeFileSync(t.file, task.replaceAc(fs.readFileSync(t.file, 'utf8'), index, text));
    const texts = st.ac_pin.texts.map((x, i) => (i === index - 1 ? text : x));
    const amendments = [...(st.ac_amendments || []), { index, from, to: text, reason, at, initiative: run.initiative }];
    work.setRunState(ctx, id, { ac_pin: { ...st.ac_pin, texts }, ac_amendments: amendments });
    const a = require('../../lib/build').assume(ctx.root, run.slug, { stage: 'do', question: `${id} AC${index} was wrong: "${from}"`, answer: `amended to: "${text}"`, why: reason });
    out({ ok: true, id, index, from, to: text, amendments: amendments.length, assumption: a.ok ? a.count : null, hint: 'verify the amended criterion like the others' });
    return 0;
  });

  cmd('task repin',"Owner only (the gate denies it to every Claude session; type it in Claude Code with the ! prefix): re-pin a task's acceptance criteria to the contract as it is now, after the owner changed them on purpose: task repin <ID> (each allow-test allowance takes the criterion that names its test as it reads now; refused when no criterion, or more than one, names an allowed test). task repin <ID> --accept instead applies the pending amend proposals (amend-proposal.json): it rewrites each proposed criterion in the contract and the pin, records it in ac_amendments and deletes the proposal; a proposal whose criterion no longer reads what it proposed to change is refused and named", (args, flags) => {
    const ctx = ctxOf(flags);
    const id = args[0];
    const t = work.load(ctx, id);
    if (!t.parsed) throw new Error(`no contract for ${id}`);
    const st = work.getRunState(ctx, id) || {};
    if (flags.accept) {
      const rel = path.relative(ctx.root, t.file);
      const proposals = readProposals(ctx, id);
      if (!proposals.length) throw new Error(`no amendment proposal for ${id} (${path.relative(ctx.root, proposalPath(ctx, id))}): nothing to accept. To change a criterion yourself, edit ${rel} and run task repin ${id} without --accept`);
      if (!st.ac_pin || !Array.isArray(st.ac_pin.texts)) throw new Error(`${id}'s criteria are not pinned, so there is nothing to amend: edit ${rel} directly`);
      let body = fs.readFileSync(t.file, 'utf8');
      const texts = [...st.ac_pin.texts];
      const applied = [];
      const refused = [];
      const at = new Date().toISOString();
      for (const p of proposals) {
        const now = task.parse(body).acceptance_criteria[p.index - 1];
        const pinned = texts[p.index - 1];
        if (!now || now.text !== p.from || pinned !== p.from) {
          const reads = now ? now.text : '(no such criterion)';
          refused.push({ index: p.index, from: p.from, to: p.to, why: `AC${p.index} in ${rel} now reads "${reads}", not "${p.from}" as the proposal expected${pinned !== p.from ? ` (pinned "${pinned}")` : ''}: the proposal is stale and was dropped. If the criterion is still wrong, the session proposes again with sir task amend ${id} --session <id> --propose --json <file>` });
          continue;
        }
        body = task.replaceAc(body, p.index, p.to);
        texts[p.index - 1] = p.to;
        applied.push({ index: p.index, from: p.from, to: p.to, reason: p.reason, at: p.at, proposed_by: p.session, accepted_at: at, accepted_by: 'owner' });
      }
      if (applied.length) {
        fs.writeFileSync(t.file, body);
        work.setRunState(ctx, id, { ac_pin: { ...st.ac_pin, texts, at }, ac_amendments: [...(st.ac_amendments || []), ...applied] });
      }
      fs.rmSync(proposalPath(ctx, id), { force: true });
      out({ ok: !refused.length, id, applied, refused, ac_pin: work.getRunState(ctx, id).ac_pin });
      return refused.length ? 1 : 0;
    }
    const pin = guard.pinOf(t.parsed);
    // Each allowed test change keeps a criterion the verifier and refuter judge: the one that names the test now
    // (the owner may have reworded it). Without one the repin is refused, never a test change left unjudged.
    const r = guard.repinAllowed(st.allowed_tests || [], pin.texts);
    if (r.error) throw new Error(r.error);
    work.setRunState(ctx, id, { ac_pin: pin, ...(r.changed ? { allowed_tests: r.allowed } : {}) });
    out({ ok: true, id, ac_pin: pin, ...(r.changed ? { allowed_tests: r.allowed } : {}) });
    return 0;
  });
};
