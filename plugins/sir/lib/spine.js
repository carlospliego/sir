'use strict';
// The state spine: a short, durable summary injected at session start and after compaction,
// so the agent never depends on the transcript to know where work stands.
const fs = require('fs');
const path = require('path');
const work = require('./work');
const repo = require('./repo');
const lessons = require('./lessons');
const yaml = require('./yaml');

const MAX_LINES = 30;

function policyMode(root) {
  try {
    const p = yaml.parse(fs.readFileSync(path.join(root, '.sir', 'policy.yaml'), 'utf8')) || {};
    return p.mode || 'warn';
  } catch { return 'warn'; }
}

function build(cwd) {
  let ctx;
  try { ctx = work.context(cwd); } catch (e) {
    if (e instanceof work.NotInitialized) return null;
    return `[sir] configuration error: ${e.message.split('\n')[0]} — fix .sir/config.yaml (see /sir:init).`;
  }
  const c = ctx.config;
  const branch = repo.currentBranch(cwd) || '(no git)';
  const wt = repo.worktreeRoot(cwd);
  const inWorktree = wt && repo.mainRoot(cwd) && path.resolve(wt) !== path.resolve(repo.mainRoot(cwd));
  const out = [];
  out.push(`[sir] ${c.project.name} · prefix ${c.project.prefix} · branch ${branch}${inWorktree ? ' (worktree)' : ''} · policy ${policyMode(ctx.root)}${ctx.kit && ctx.kit.id !== 'software' ? ` · kit ${ctx.kit.id}` : ''}`);
  if (branch === c.project.default_branch) out.push(`On the default branch: commits here are blocked; /sir:do works in isolation and /sir:ship opens a PR.`);

  const active = work.getActive(ctx);
  let activeText = '';
  if (active && active.task_id) {
    const t = work.load(ctx, active.task_id);
    const state = work.getRunState(ctx, active.task_id);
    if (t.parsed) {
      const acs = t.parsed.acceptance_criteria;
      const checked = acs.filter((a) => a.checked).length;
      out.push(`Active task: ${t.id} — ${t.parsed.title} (${checked}/${acs.length} ACs verified${state && state.step ? `, last step: ${state.step}` : ''})`);
      if (state && state.worktree) out.push(`  worktree: ${state.worktree}`);
      acs.slice(0, 6).forEach((a) => out.push(`  ${a.checked ? '[x]' : '[ ]'} AC${a.index}: ${a.text.length > 110 ? a.text.slice(0, 107) + '...' : a.text}`));
      if (acs.length > 6) out.push(`  … ${acs.length - 6} more in ${path.relative(ctx.root, t.file)}`);
      out.push(`  Contract: ${path.relative(ctx.root, t.file)} — re-read it before continuing.`);
      activeText = fs.readFileSync(t.file, 'utf8');
    } else {
      out.push(`Active task ${active.task_id} has no contract file; run /sir:task show ${active.task_id}.`);
    }
  }

  try {
    const n = work.next(ctx, 3);
    const open = n.ready.length + n.needs_plan.length + n.blocked.length;
    if (open) out.push(`Open tasks: ${open} (ready ${n.ready.length}, needs plan ${n.needs_plan.length}, blocked ${n.blocked.length})${n.pick.length ? ` · next: ${n.pick.join(', ')}` : ''}`);
  } catch { /* todo.md missing: init will report */ }

  const ls = lessons.relevant(path.join(ctx.root, '.sir', 'lessons.md'), activeText, { limit: 6 });
  if (ls.length) {
    out.push('Lessons:');
    ls.forEach((l) => out.push(`  - ${l}`));
  }
  try {
    const rd = require('./readiness').readiness(cwd);
    if (rd.ready) out.push(`Policy: ready for enforce (${rd.calls} calls over ${rd.sessions} sessions, only expected asks). A human can set "mode: enforce" in .sir/policy.yaml.`);
  } catch { /* no log yet */ }
  const sp = (ctx.kit && ctx.kit.spine) || {};
  if (sp.command) {
    // The kit's own state lines (e.g. book progress), run from the repo root; at most 4 lines, 3s.
    const r = require('child_process').spawnSync('sh', ['-c', sp.command], { cwd: ctx.root, encoding: 'utf8', timeout: 3000 });
    if (r.status === 0 && r.stdout.trim()) r.stdout.trim().split('\n').slice(0, 4).forEach((l) => out.push(l.length > 200 ? l.slice(0, 197) + '...' : l));
  }
  out.push(sp.commands || 'Commands: /sir:task · /sir:plan · /sir:do <ID> · /sir:verify <ID> · /sir:review · /sir:ship · /sir:retro');
  return out.slice(0, MAX_LINES).join('\n');
}

module.exports = { build, MAX_LINES };
