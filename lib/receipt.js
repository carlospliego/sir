'use strict';
// Change receipt: evidence that travels with the output.
const fs = require('fs');
const path = require('path');
const work = require('./work');
const verify = require('./verify');
const gitinfo = require('./gitinfo');
const schema = require('./schema');
const checks = require('./checks');

// Configured tiers plus the models subagents actually ran with (from traced Agent calls).
function modelRoute(ctx, id) {
  const used = {};
  for (const s of require('./trace').read(ctx).filter((x) => x.task_id === id && x.subagent_type)) {
    const k = s.subagent_type;
    used[k] = [...new Set([...(used[k] || []), s.model || 'inherit'])];
  }
  return { configured: require('./models').route(ctx.config).tiers, used };
}

function build(ctx, id, extra = {}) {
  const state = work.getRunState(ctx, id) || {};
  const trace = require('./trace');
  const ts = trace.summary(ctx, { taskId: id });
  // The task's own cost: its window (first checkpoint to now) of each session that worked it, plus its subagents.
  // trace.summary's tokens_total is every such session's whole lifetime, so it is no longer used here (GAPS.md G3).
  const started = (state.history || []).map((h) => Date.parse(h.at)).filter(Number.isFinite)[0];
  const tc = trace.taskCost(ctx, id, { from: started });
  const acs = verify.readAcs(ctx, id);
  const last = acs.runs.length ? acs.runs[acs.runs.length - 1] : null;
  const where = state.worktree || ctx.root;
  const verdicts = last ? last.results.map((r) => ({ index: r.index, verdict: r.verdict, method: r.method || 'verifier' })) : [];
  const allPass = verdicts.length > 0 && verdicts.every((v) => v.verdict === 'PASS');
  let policyVersion = null;
  try { policyVersion = require('crypto').createHash('sha256').update(fs.readFileSync(path.join(ctx.root, '.sir', 'policy.yaml'))).digest('hex').slice(0, 12); } catch { /* none */ }
  const receipt = {
    task_id: id,
    created: new Date().toISOString(),
    status: extra.status || (allPass ? 'verified' : state.step === 'blocked' ? 'blocked' : verdicts.length ? 'failed' : 'partial'),
    context_sources: extra.context_sources || [],
    policy_version: policyVersion || 'none',
    model_route: modelRoute(ctx, id),
    tools_used: extra.tools_used || Object.keys(ts.by_tool || {}).sort(),
    checks: (state.checks || []).map((c) => checks.record(c, { root: ctx.root })),
    ac_verdicts: verdicts,
    human_corrections: extra.human_corrections || [],
    decisions: extra.decisions || [],
    retries: state.attempts || 0,
    cost: { estimate_tokens: state.estimate_tokens || null, actual_tokens: extra.actual_tokens || (tc ? tc.tokens : null), usd: tc ? tc.usd : null, tool_calls: extra.tool_calls || ts.tool_calls || null },
    files_changed: gitinfo.changedFiles(where, state.base_commit, { work: ctx.config.paths.work }),
    rollback_point: { base_commit: state.base_commit || 'unknown', branch: state.branch || null, worktree: state.worktree || null },
  };
  const errs = schema.check('receipt', receipt);
  if (errs.length) throw new Error(`receipt invalid: ${errs.join('; ')}`);
  return receipt;
}

function write(ctx, id, extra) {
  const r = build(ctx, id, extra);
  const dir = path.join(ctx.runs, 'receipts');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${id}.json`);
  fs.writeFileSync(file, JSON.stringify(r, null, 2) + '\n');
  return { file, receipt: r };
}

function read(ctx, id) {
  try { return JSON.parse(fs.readFileSync(path.join(ctx.runs, 'receipts', `${id}.json`), 'utf8')); } catch { return null; }
}

// Markdown evidence block for PR bodies.
function evidenceBlock(r) {
  const v = r.ac_verdicts.map((a) => `- AC${a.index}: **${a.verdict}** (${a.method})`).join('\n');
  const c = r.checks.map((x) => `- ${x.name}: ${x.result}`).join('\n') || '- none recorded';
  return [
    `#### Evidence — ${r.task_id} (${r.status})`,
    '', '**Acceptance criteria**', v || '- none recorded',
    '', '**Checks**', c,
    '', `**Files changed:** ${r.files_changed.length} · **Retries:** ${r.retries} · **Rollback:** \`${r.rollback_point.base_commit.slice(0, 12)}\``,
    r.cost && (r.cost.actual_tokens || r.cost.tool_calls) ? `**Cost:** ${r.cost.tool_calls || '?'} tool calls · ${r.cost.actual_tokens ? `${Math.round(r.cost.actual_tokens / 1000)}K tokens` : 'tokens n/a'}${Number.isFinite(r.cost.usd) ? ` · $${r.cost.usd.toFixed(2)}` : ''}${r.cost.estimate_tokens ? ` (estimated ${Math.round(r.cost.estimate_tokens / 1000)}K)` : ''}` : '',
    r.decisions.length ? `\n**Decisions**\n${r.decisions.map((d) => `- ${d}`).join('\n')}` : '',
  ].join('\n').trim();
}

module.exports = { build, write, read, evidenceBlock };
