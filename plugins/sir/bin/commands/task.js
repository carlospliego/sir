'use strict';
const fs = require('fs');
const path = require('path');
const work = require('../../lib/work');
const todo = require('../../lib/todo');
const task = require('../../lib/task');
const lease = require('../../lib/lease');
const journal = require('../../lib/journal');

module.exports = ({ cmd, readInput, out, cwdOf, today }) => {
  const ctxOf = (flags) => work.context(cwdOf(flags));
  const lockDir = (ctx) => path.join(ctx.runs, 'locks', 'todo.lock');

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
        prefix: ctx.config.project.prefix, digits: ctx.config.project.id_digits, title: inp.title, lockDir: lockDir(ctx), withFile: hasContract,
      });
      let file = null;
      let lint = null;
      if (hasContract) {
        file = path.join(ctx.workDir, link);
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, task.render({ ...inp, id }));
        lint = task.lint(task.parse(fs.readFileSync(file, 'utf8')), { expectId: id });
      }
      return { ok: true, id, todo: path.relative(ctx.root, ctx.paths.todo), file: file && path.relative(ctx.root, file), lint };
    };
    // With --idempotency-key, a retried call (e.g. after a timeout) replays the first result.
    if (!flags['idempotency-key']) { out(add()); return 0; }
    const r = journal.once(ctx.runs, `task-add:${flags['idempotency-key']}`, 'task-add', add);
    out({ ...r.result, replayed: r.replayed });
    return 0;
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
    if (!entry.link) todo.setLink(ctx.workDir, id, `tasks/${id}.md`);
    out({ ok: true, id, file: path.relative(ctx.root, file), lint });
  });

  cmd('task validate', 'Lint a contract (errors block /sir:do; warnings ask)', (args, flags) => {
    const ctx = ctxOf(flags);
    const t = work.load(ctx, args[0]);
    out({ id: args[0], file: t.file && path.relative(ctx.root, t.file), errors: t.lint.errors, warnings: t.lint.warnings });
    return t.lint.errors.length ? 1 : 0;
  });

  cmd('task show', 'Parsed contract + run state as JSON', (args, flags) => {
    const ctx = ctxOf(flags);
    const t = work.load(ctx, args[0]);
    out({ ...t, file: t.file && path.relative(ctx.root, t.file), run_state: work.getRunState(ctx, args[0]) });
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
    if (!work.list(ctx).some((e) => e.id === args[0])) throw new Error(`${args[0]} is not in todo.md`);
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

  cmd('task state', 'Get/set run checkpoint: task state <ID> [--json {step, worktree, branch, base_commit, attempts}]', (args, flags) => {
    const ctx = ctxOf(flags);
    const patch = readInput(flags);
    out(patch ? work.setRunState(ctx, args[0], patch) : work.getRunState(ctx, args[0]));
  });
};
