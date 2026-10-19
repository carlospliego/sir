'use strict';
const fs = require('fs');
const path = require('path');
const work = require('../../lib/work');
const autorun = require('../../lib/autorun');

function alive(pid) { try { process.kill(pid, 0); return true; } catch { return false; } }

module.exports = ({ cmd, out, cwdOf }) => {
  cmd('loop run', "Drive the kit's loop headlessly until it is idle, through usage limits (waits for the reset, resumes): loop run [--detach] [--guard-since ISO] [--max-resumes 40] [--max-waits 24] [--model M] [-- <command args>]", (args, flags) => {
    const ctx = work.context(cwdOf(flags));
    if (!ctx.kit || !ctx.kit.loop || !ctx.kit.loop.command) throw new Error(`the active kit (${ctx.kit ? ctx.kit.id : 'none'}) has no loop command to run`);
    const statusFile = path.join(ctx.root, '.sir', 'runs', 'autorun.json');
    let prev = null;
    try { prev = JSON.parse(fs.readFileSync(statusFile, 'utf8')); } catch { /* first run */ }
    if (prev && prev.status === 'running' && prev.pid !== process.pid && alive(prev.pid)) throw new Error(`a loop run is already going (pid ${prev.pid}); see sir loop status`);
    // The driven sessions run the loop themselves: never hand them --unattended (they would start a driver).
    const passArgs = (flags['--'] || []).filter((a) => a !== '--unattended');
    if (flags.detach) {
      // Detached: survives the terminal or Claude Code session that started it.
      const { spawn } = require('child_process');
      const logFile = path.join(ctx.root, '.sir', 'runs', 'autorun.log');
      fs.mkdirSync(path.dirname(logFile), { recursive: true });
      const fd = fs.openSync(logFile, 'a');
      const own = process.argv.slice(2).filter((a) => a !== '--detach');
      const ch = spawn(process.execPath, [path.join(__dirname, '..', 'sir.js'), ...own], { cwd: ctx.root, detached: true, stdio: ['ignore', fd, fd] });
      ch.unref();
      out({ ok: true, detached: true, pid: ch.pid, log: path.relative(ctx.root, logFile), status: 'sir loop status' });
      return 0;
    }
    const int = (k, d) => (flags[k] ? parseInt(flags[k], 10) : d);
    const s = autorun.run({ root: ctx.root, kit: ctx.kit, args: passArgs, maxResumes: int('max-resumes', 40), maxWaits: int('max-waits', 24), model: flags.model || null, guardSince: typeof flags['guard-since'] === 'string' ? flags['guard-since'] : null });
    out(s);
    return ['gave-up', 'not-started'].includes(s.status) ? 1 : 0;
  });

  cmd('loop stop', 'End a running `sir loop run` (e.g. the author resumes the loop in their own session): loop stop [--reason "…"]', (args, flags) => {
    const ctx = work.context(cwdOf(flags));
    const file = path.join(ctx.root, '.sir', 'runs', 'autorun.json');
    let s = null;
    try { s = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { /* none */ }
    if (!s || s.status !== 'running' || !alive(s.pid)) { out({ ok: true, stopped: null }); return 0; }
    process.kill(s.pid, 'SIGTERM');
    fs.writeFileSync(file, JSON.stringify({ ...s, status: 'cancelled', reason: typeof flags.reason === 'string' ? flags.reason : 'stopped', finished: new Date().toISOString() }, null, 2) + '\n');
    fs.appendFileSync(path.join(ctx.root, '.sir', 'runs', 'autorun.log'), `${new Date().toISOString()}  cancelled (pid ${s.pid})${typeof flags.reason === 'string' ? `: ${flags.reason}` : ''}\n`);
    out({ ok: true, stopped: s.pid });
    return 0;
  });

  cmd('loop status', 'State of the last `sir loop run`: running / waiting for a usage-limit reset / finished, with the loop step', (args, flags) => {
    const ctx = work.context(cwdOf(flags));
    let s = null;
    try { s = JSON.parse(fs.readFileSync(path.join(ctx.root, '.sir', 'runs', 'autorun.json'), 'utf8')); } catch { /* none */ }
    if (!s) { out({ status: 'none', driven_here: !!process.env.SIR_AUTORUN }); return 0; }
    if (s.status === 'running' && !alive(s.pid)) s.status = 'died';
    // driven_here: this process runs inside one of the driver's own sessions (it is the background run).
    out({ ...s, driven_here: !!process.env.SIR_AUTORUN });
    return 0;
  });
};
