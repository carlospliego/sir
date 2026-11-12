'use strict';
// sir loop: run a build unattended, one fresh headless Claude Code session per stage. Exit 0 done, 1 stopped.
const loop = require('../../lib/loop');

module.exports = ({ cmd, out, cwdOf }) => {
  cmd('loop', `Run a build unattended, each stage in a fresh headless session: loop <slug> [--max-stages N] (runs \`claude -p "/sir:build <slug> --once"\` in auto mode, nobody answering prompts, until sir build status says done; stops on a stopped build, the plan stage (it asks questions: run /sir:build <slug> --once interactively first), a failed session, the same stage twice, or ${loop.MAX_STAGES} stages; logs each stage to .sir/runs/build/<slug>/loop.jsonl) → {ok, next, detail, reason, stages[{next, detail, exit, usd, permission_denials (Claude Code's), gate[{rule, enforced, count, command, reason}] (sir's gate: denied, or would deny in warn mode), seconds}], usd}`, (args, flags) => {
    if (!args[0]) { out({ error: 'usage: loop <slug> [--max-stages N]' }); return 2; }
    const max = flags['max-stages'] !== undefined ? Number(flags['max-stages']) : loop.MAX_STAGES;
    if (!Number.isInteger(max) || max < 1) { out({ error: 'usage: --max-stages takes a positive integer' }); return 2; }
    const r = loop.run(cwdOf(flags), args[0], { maxStages: max });
    out(r);
    return r.ok ? 0 : 1;
  });
};
