#!/usr/bin/env node
'use strict';
// SessionStart (startup | resume | clear | compact): inject the state spine, and in a sir repo whose sandbox is on,
// write the sandbox settings a run needs. This hook runs outside the OS sandbox; a sandboxed `sir build start` cannot
// write .claude/settings.local.json, so on a fresh clone of a repo that commits `sandbox.enabled` the first hands-off
// build stopped at its first command.
const { run } = require('./_io');
const spine = require('../../lib/spine');

function sandboxSettings(cwd) {
  try {
    const repo = require('../../lib/repo');
    if (!repo.findSirRoot(cwd)) return null;
    const r = require('../../lib/readiness').ensureRunSandbox(cwd);
    return r.ok && r.written ? `[sir] Wrote the sandbox settings sir runs need to .claude/settings.local.json (sir state writable; every host allowed and credential files hidden; sir's push, poll and worktree commands run outside the sandbox). To remove exactly what sir added: node "${require('path').join(__dirname, '..', '..', 'bin', 'sir.js')}" policy sandbox --undo\n` : null;
  } catch { return null; }
}

function decide(input) {
  const cwd = input.cwd || process.cwd();
  const box = sandboxSettings(cwd);
  const text = spine.build(cwd);
  if (!text && !box) return null;
  const header = input.source === 'compact'
    ? '[sir] Context was compacted. Durable state below is authoritative; re-read the task contract before acting.\n'
    : '';
  return { hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: header + (box || '') + (text || '') } };
}

if (require.main === module) run(decide);
module.exports = { decide };
