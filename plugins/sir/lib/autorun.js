'use strict';
// `sir loop run`: drive a kit's long-running loop (kit.yaml `loop`) in headless Claude sessions until
// it is idle, so it carries on unattended through the account's usage limits. Each session runs the
// loop's command; when one ends:
//   - on the usage limit: wait until a few minutes past the reset it names, then resume the same session;
//   - with the loop still mid-run (a turn cap, a stop): /compact, then resume (bounded by maxResumes);
//   - with the loop idle (done, stopped, awaiting the author): report and exit;
//   - with no loop state at all: the loop never started (e.g. a precondition failed) — report, exit.
// Progress goes to .sir/runs/autorun.log and .sir/runs/autorun.json; each session's stream-json
// output to .sir/runs/autorun/<started>.jsonl.
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { results, usageLimited, resetAt } = require('./limits');

const UNATTENDED = 'Unattended run, driven by `sir loop run`: nobody is at the keyboard until the loop is idle. Do not ask questions; resume without asking; never end your turn mid-loop.';
const TOOLS = 'Read,Glob,Grep,Skill,Bash,Edit,Write,Task,Agent';

function sleep(ms) { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms); }

function readState(root, loop) {
  try { return JSON.parse(fs.readFileSync(path.join(root, loop.state_file), 'utf8')); } catch { return null; }
}

// guardSince (ISO): the run was started for a session that hit the limit (the StopFailure hook). Until
// one of its own sessions has run, it steps aside (`taken-over`) if the loop state was updated after
// that moment — the author, or Claude Code's own auto-continue, resumed the loop first.
function run({ root, kit, args = [], maxResumes = 40, maxWaits = 24, stepTimeoutMs = 3600e3, model = null, guardSince = null, now = () => Date.now() }) {
  const loop = kit && kit.loop;
  if (!loop || !loop.command) throw new Error(`the active kit (${kit ? kit.id : 'none'}) has no loop command to run`);
  const runs = path.join(root, '.sir', 'runs');
  const started = new Date(now()).toISOString();
  const traceDir = path.join(runs, 'autorun');
  fs.mkdirSync(traceDir, { recursive: true });
  const trace = path.join(traceDir, `${started.replace(/[:.]/g, '-')}.jsonl`);
  const logFile = path.join(runs, 'autorun.log');
  const log = (m) => fs.appendFileSync(logFile, `${new Date(now()).toISOString()}  ${m}\n`);
  const status = { pid: process.pid, started, command: [loop.command, ...args].join(' '), session: null, sessions: 0, waits: 0, resumes: 0, status: 'running', step: null, trace: path.relative(root, trace) };
  const save = () => fs.writeFileSync(path.join(runs, 'autorun.json'), JSON.stringify(status, null, 2) + '\n');
  const finish = (s, extra = {}) => { Object.assign(status, { status: s, finished: new Date(now()).toISOString() }, extra); save(); log(`${s}${status.step ? ` (loop step ${status.step})` : ''}${extra.next ? ` — ${extra.next}` : ''}`); return status; };
  const command = [loop.command, ...args].join(' ');
  const resumePrompt = `${command}\n\n${loop.resume ? `Resume: ${loop.resume}.` : 'Resume the loop where it stopped.'} ${UNATTENDED}`;
  let prompt = `${command}\n\n${UNATTENDED}`;
  let last = '';
  save();
  log(`start: ${command}`);
  const waitMs = process.env.SIR_LOOP_WAIT_MS ? +process.env.SIR_LOOP_WAIT_MS : null;
  // Driven sessions are marked, so the Stop hook still holds them to the loop (see done-gate).
  const driven = { ...process.env, SIR_AUTORUN: '1' };
  let ownProgress = false;
  for (;;) {
    if (guardSince && !ownProgress) {
      const cur = readState(root, loop);
      if (cur && cur.updated && Date.parse(cur.updated) > Date.parse(guardSince)) return finish('taken-over', { step: cur.step, next: 'the loop was resumed elsewhere after the limit; nothing to do' });
    }
    const argv = ['-p', prompt, ...(status.session ? ['--resume', status.session] : []), ...(model ? ['--model', model] : []),
      '--allowedTools', TOOLS, '--permission-mode', 'dontAsk', '--output-format', 'stream-json', '--verbose'];
    const r = spawnSync('claude', argv, { cwd: root, env: driven, encoding: 'utf8', timeout: stepTimeoutMs, killSignal: 'SIGINT', maxBuffer: 512 * 1024 * 1024, input: '' });
    status.sessions++;
    fs.appendFileSync(trace, r.stdout || '');
    const ids = [...(r.stdout || '').matchAll(/"session_id":"([0-9a-f-]{36})"/g)];
    if (ids.length) status.session = ids[ids.length - 1][1];
    const rs = results(r.stdout);
    last = String((rs.filter((x) => String(x.result || '').trim()).pop() || {}).result || r.stderr || '').trim() || last;
    const st = readState(root, loop);
    status.step = st && st.step;
    save();
    if (usageLimited(r.stdout, r.stderr)) {
      if (status.waits >= maxWaits) return finish('gave-up', { last_message: last, next: `waited ${maxWaits} times; run it again later` });
      status.waits++;
      const msg = rs.map((x) => String(x.result || '')).find((x) => /limit/i.test(x)) || r.stderr || '';
      const at = resetAt(msg, now());
      const ms = waitMs != null ? waitMs : at ? Math.max(60e3, at.getTime() - now() + 3 * 60e3) : 30 * 60e3;
      status.waiting_until = new Date(now() + ms).toISOString();
      save();
      log(`usage limit${at ? ` (resets ${at.toISOString()})` : ''}: waiting ${Math.round(ms / 60e3)} min, then resuming session ${status.session}`);
      sleep(ms);
      delete status.waiting_until;
      prompt = resumePrompt;
      continue;
    }
    ownProgress = true;
    if (!st) return finish('not-started', { last_message: last, next: 'the loop never started; fix what the last message says and run it again' });
    if ((loop.idle_steps || []).includes(st.step)) {
      const next = `open it with: claude --resume ${status.session}`;
      return finish(st.step, { last_message: last, next });
    }
    if (status.resumes >= maxResumes) return finish('gave-up', { last_message: last, next: `the loop is still at "${st.step}" after ${maxResumes} resumes` });
    status.resumes++;
    log(`session ended with the loop at "${st.step}": compact, then resume (${status.resumes}/${maxResumes})`);
    const c = spawnSync('claude', ['-p', '/compact', '--resume', status.session, '--output-format', 'stream-json', '--verbose'], { cwd: root, env: driven, encoding: 'utf8', timeout: 600e3, input: '' });
    status.sessions++;
    fs.appendFileSync(trace, c.stdout || '');
    // A compaction that hits the limit is fine: the resume below hits it too, and waits for the reset.
    prompt = resumePrompt;
  }
}

module.exports = { run, UNATTENDED };
