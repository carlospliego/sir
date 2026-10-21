#!/usr/bin/env node
'use strict';
// PreCompact: everything sir needs is already in files (it is written after every step), so this
// only records the moment — which task and step were in flight, and the kit's state lines — in
// .sir/runs/compactions.jsonl. After the compaction, SessionStart(compact) re-injects the spine.
const fs = require('fs');
const path = require('path');
const { run } = require('./_io');

function decide(input) {
  const cwd = input.cwd || process.cwd();
  let ctx;
  try { ctx = require('../../lib/work').context(cwd); } catch { return null; }
  const work = require('../../lib/work');
  const active = work.getActive(ctx);
  const state = active && active.task_id ? work.getRunState(ctx, active.task_id) : null;
  const rec = {
    ts: new Date().toISOString(), session: input.session_id || null, trigger: input.trigger || null,
    task: active ? active.task_id : null, step: state ? state.step || null : null, attempts: state ? state.attempts || null : null,
  };
  const sp = (ctx.kit && ctx.kit.spine) || {};
  if (sp.command) {
    const r = require('child_process').spawnSync('sh', ['-c', sp.command], { cwd: ctx.root, encoding: 'utf8', timeout: 3000 });
    if (r.status === 0) rec.kit_state = r.stdout.trim().split('\n').slice(0, 4);
  }
  try {
    fs.mkdirSync(ctx.runs, { recursive: true });
    fs.appendFileSync(path.join(ctx.runs, 'compactions.jsonl'), JSON.stringify(rec) + '\n');
  } catch { /* never block a compaction */ }
  require('../../lib/env').write(ctx.root);
  return null;
}

if (require.main === module) run(decide);
module.exports = { decide };
