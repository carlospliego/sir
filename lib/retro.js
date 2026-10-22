'use strict';
// Retro signals: deterministic evidence of recurring failure, classified with the playbook's
// failure-class → fix map. The skill proposes one fix per signal; a human approves each.
const fs = require('fs');
const path = require('path');
const work = require('./work');
const trace = require('./trace');
const verify = require('./verify');
const review = require('./review');

const FIX_FOR = {
  'missing-context': { fix: 'Broaden what the map points to: a CLAUDE.md pointer, a docs page, or a path-keyed lesson.', target: 'lesson | CLAUDE.md' },
  'wrong-tool': { fix: 'Rewrite the tool/skill description or routing so the right tool is chosen.', target: 'skill description' },
  'bad-output': { fix: 'Tighten the contract or add a deterministic check (enumerate gate, test, schema).', target: 'test | enumerate gate' },
  'repeated-loop': { fix: 'Cap the retries lower and add an escalation, or split the task.', target: 'config (verify.repair_cap) | task split' },
  'unsafe-action': { fix: 'Gate it behind a permission rule or protected path.', target: '.sir/policy.yaml (human edit)' },
  'lost-decision': { fix: 'Write the decision to durable state (contract Constraints, lessons).', target: 'contract | lesson' },
  unknown: { fix: 'Add tracing or a sensor where it failed.', target: 'hook | trace' },
};

function readJsonl(file) {
  if (!fs.existsSync(file)) return [];
  return fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
}

function since(ts, from) { return !from || (ts && ts >= from); }

function signals(cwd, { from = null } = {}) {
  const ctx = work.context(cwd);
  const out = [];
  const add = (s) => out.push({ ...s, ...FIX_FOR[s.class] });

  // 1. Policy: repeated denials/asks of the same rule = the agent keeps reaching for an unsafe action.
  const decisions = readJsonl(path.join(ctx.runs, 'policy-decisions.jsonl')).filter((d) => since(d.ts, from));
  const byRule = {};
  for (const d of decisions) {
    if (!d.rule || (d.decision === 'none' && d.would_decision === 'none')) continue;
    (byRule[d.rule] = byRule[d.rule] || []).push(d);
  }
  for (const [rule, ds] of Object.entries(byRule)) {
    if (ds.length < 2) continue;
    add({ id: `policy:${rule}`, class: 'unsafe-action', count: ds.length, evidence: `${rule} triggered ${ds.length}× (${[...new Set(ds.map((d) => d.decision === 'none' ? `would ${d.would_decision}` : d.decision))].join(', ')}); e.g. ${ds[ds.length - 1].input}`.slice(0, 300) });
  }

  // 2. Tool failures by tool: the agent misuses a tool or its description misleads.
  const spans = trace.read(ctx).filter((r) => since(r.ts, from));
  const fails = {};
  for (const r of spans.filter((x) => x.event === 'tool_failure')) fails[r.tool] = (fails[r.tool] || 0) + 1;
  for (const [tool, n] of Object.entries(fails)) if (n >= 3) add({ id: `tool-failures:${tool}`, class: 'wrong-tool', count: n, evidence: `${n} failed ${tool} calls` });

  // 3. Tasks: retries, blocked runs, repeated AC failures.
  const entries = (() => { try { return work.list(ctx); } catch { return []; } })();
  for (const e of entries) {
    const st = work.getRunState(ctx, e.id);
    const acs = verify.readAcs(ctx, e.id);
    const failRuns = acs.runs.filter((r) => r.results.some((x) => x.verdict !== 'PASS')).length;
    if (st && st.step === 'blocked') add({ id: `blocked:${e.id}`, class: 'repeated-loop', count: 1, task: e.id, evidence: `${e.id} blocked${st.note ? `: ${st.note}` : ''}` });
    else if (failRuns >= 2) {
      const last = acs.runs[acs.runs.length - 1];
      const resolved = last && last.results.every((x) => x.verdict === 'PASS');
      const failing = acs.runs.flatMap((r) => r.results).filter((x) => x.verdict === 'FAIL');
      const file = (failing.find((x) => x.file) || {}).file;
      const area = file ? `${path.posix.dirname(file) === '.' ? file : path.posix.dirname(file) + '/**'}` : 'general';
      const why = failing.map((x) => x.evidence).slice(-2).join(' / ');
      const fixWas = resolved ? last.results.map((x) => x.evidence).join(' / ') : null;
      // Failed, then passed: the insight that fixed it is context future tasks in this area need.
      // Still failing: the contract or checks need tightening.
      add({
        id: `ac-failures:${e.id}`, class: resolved ? 'missing-context' : 'bad-output', count: failRuns, task: e.id, area,
        evidence: `${e.id} failed verification ${failRuns}× (${why})${resolved ? `; passed once: ${fixWas}` : ''}`.slice(0, 500),
      });
    }
    const unclear = acs.runs.flatMap((r) => r.results).filter((x) => x.verdict === 'UNCLEAR').length;
    if (unclear) add({ id: `unclear:${e.id}`, class: 'missing-context', count: unclear, task: e.id, evidence: `${unclear} UNCLEAR verdict(s) on ${e.id}: ACs were not checkable as written` });
    if (st && st.estimate_tokens && st.last_verification) {
      const ts = trace.summary(ctx, { taskId: e.id });
      if (ts.tool_calls > 80) add({ id: `oversized:${e.id}`, class: 'repeated-loop', count: ts.tool_calls, task: e.id, evidence: `${e.id} took ${ts.tool_calls} tool calls (estimate ${st.estimate_tokens} tokens) — size tasks smaller` });
    }
  }

  // 4. Reviews: the same root issue recurring across runs means the lesson never made it back.
  for (const prof of review.runProfiles(ctx.runs)) {
    const runsDir = path.join(ctx.runs, 'review', prof);
    if (!fs.existsSync(runsDir)) continue;
    const counts = {};
    for (const id of fs.readdirSync(runsDir).filter((x) => /^\d{8}-\d{6}/.test(x))) {
      for (const f of readJsonl(path.join(runsDir, id, 'upheld.jsonl'))) counts[f.category] = (counts[f.category] || 0) + 1;
    }
    for (const [cat, n] of Object.entries(counts)) if (n >= 2) add({ id: `review:${prof}:${cat}`, class: 'bad-output', count: n, evidence: `${n} validated ${cat} findings across ${prof} reviews — add a test, lint rule, or lesson` });
  }
  out.sort((a, b) => b.count - a.count);
  return { signals: out, sources: { policy_decisions: decisions.length, spans: spans.length, tasks: entries.length } };
}

function record(cwd, { date, items }) {
  const ctx = work.context(cwd);
  const dir = path.join(ctx.runs, 'retro');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${date}.md`);
  const body = [`# Retro — ${date}`, '', '| Signal | Class | Decision | Change |', '|---|---|---|---|',
    ...items.map((i) => `| ${i.id} | ${i.class} | ${i.decision} | ${(i.change || '').replace(/\|/g, '/')} |`), ''].join('\n');
  fs.appendFileSync(file, body + '\n');
  return path.relative(ctx.root, file);
}

module.exports = { signals, record, FIX_FOR };
