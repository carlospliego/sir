#!/usr/bin/env node
'use strict';
// Optional sir statusline. Prints "sir · <task> · <branch> · ctx N% left" and writes the
// bridge file the context monitor prefers. Enable via /sir:init (it proposes the settings diff).
const fs = require('fs');
const ctxmod = require('../lib/context');

let buf = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (d) => { buf += d; });
process.stdin.on('end', () => {
  let data = {};
  try { data = JSON.parse(buf || '{}'); } catch { /* render defaults */ }
  const cw = data.context_window || {};
  let remaining = typeof cw.remaining_percentage === 'number' ? cw.remaining_percentage
    : typeof cw.used_percentage === 'number' ? 100 - cw.used_percentage : null;
  if (remaining != null && data.session_id) {
    remaining = Math.round(remaining);
    try { fs.writeFileSync(ctxmod.bridgePath(data.session_id), JSON.stringify({ remaining_pct: remaining, ts: Date.now() })); } catch { /* ignore */ }
  }
  const dir = (data.workspace && data.workspace.current_dir) || process.cwd();
  let task = null;
  let branch = null;
  try {
    const work = require('../lib/work');
    const repo = require('../lib/repo');
    branch = repo.currentBranch(dir);
    const a = work.getActive(work.context(dir));
    task = a && a.task_id;
  } catch { /* not a sir repo */ }
  const parts = ['sir', task, branch, remaining != null ? `ctx ${remaining}% left` : null].filter(Boolean);
  process.stdout.write(parts.join(' · '));
});
