#!/usr/bin/env node
'use strict';
// GAPS.md G17: the catch suite runs every week by itself, so model drift and changes to its shared code are caught
// without anyone remembering to run it, and the live cases with it. macOS only (a launchd agent of the owner's account); the run uses the owner's
// Claude login, so it costs tokens each week. The result goes to the run's log and the catch history, and a failing
// gate also raises a notification.
//
//   node scripts/schedule-weekly.js install [--weekday 1-7] [--hour 0-23]   (default Sunday 03:00; a missed run starts at wake)
//   node scripts/schedule-weekly.js uninstall | status | run
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const LABEL = 'dev.sir.catch-weekly';
const PLIST = path.join(os.homedir(), 'Library', 'LaunchAgents', `${LABEL}.plist`);
const LOG = path.join(os.homedir(), 'Library', 'Logs', 'sir-catch-weekly.log');

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// The launchd agent: this script's `run`, from the main checkout, with the PATH the owner has now (claude, node, git).
function plist({ weekday = 7, hour = 3, root = ROOT, node = process.execPath, pathEnv = process.env.PATH } = {}) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>${LABEL}</string>
  <key>ProgramArguments</key><array><string>${esc(node)}</string><string>${esc(path.join(root, 'scripts', 'schedule-weekly.js'))}</string><string>run</string></array>
  <key>WorkingDirectory</key><string>${esc(root)}</string>
  <key>EnvironmentVariables</key><dict><key>PATH</key><string>${esc(pathEnv)}</string></dict>
  <key>StartCalendarInterval</key><dict><key>Weekday</key><integer>${weekday % 7}</integer><key>Hour</key><integer>${hour}</integer><key>Minute</key><integer>0</integer></dict>
  <key>StandardOutPath</key><string>${esc(LOG)}</string>
  <key>StandardErrorPath</key><string>${esc(LOG)}</string>
</dict>
</plist>
`;
}

function run() {
  const started = new Date().toISOString();
  console.log(`\n=== sir catch weekly ${started}`);
  const r = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'catch-suite.js'), 'weekly'], { cwd: ROOT, stdio: 'inherit' });
  // The live cases too (about $5): they test what Claude does with sir's prose, which drifts with the model.
  const live = spawnSync(process.execPath, require('./pr-check').liveArgs(), { cwd: ROOT, stdio: 'inherit' });
  const ok = r.status === 0 && live.status === 0;
  console.log(`=== ${ok ? 'pass' : `FAIL (catch suite exit ${r.status}, live cases exit ${live.status})`} ${new Date().toISOString()}`);
  if (!ok && process.platform === 'darwin') {
    spawnSync('osascript', ['-e', `display notification "The weekly catch suite failed: see ${LOG}" with title "sir"`]);
  }
  return ok ? 0 : 1;
}

function main(argv) {
  const [cmd] = argv;
  const flag = (k, d) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? Number(argv[i + 1]) : d; };
  if (cmd === 'run') return run();
  if (cmd === 'status') {
    const on = fs.existsSync(PLIST);
    const last = fs.existsSync(LOG) ? (fs.readFileSync(LOG, 'utf8').match(/=== (pass|FAIL[^\n]*) [^\n]*/g) || []).pop() : null;
    console.log(JSON.stringify({ installed: on, plist: on ? PLIST : null, log: LOG, last: last || null }, null, 2));
    return 0;
  }
  if (process.platform !== 'darwin') { console.error('schedule-weekly: macOS only (launchd); run `npm run catch:weekly` from cron elsewhere'); return 2; }
  if (cmd === 'install') {
    const weekday = flag('weekday', 7);
    const hour = flag('hour', 3);
    if (!(weekday >= 1 && weekday <= 7) || !(hour >= 0 && hour <= 23)) { console.error('--weekday 1-7 (7 = Sunday), --hour 0-23'); return 2; }
    fs.mkdirSync(path.dirname(PLIST), { recursive: true });
    fs.mkdirSync(path.dirname(LOG), { recursive: true });
    spawnSync('launchctl', ['unload', PLIST], { stdio: 'ignore' });
    fs.writeFileSync(PLIST, plist({ weekday, hour }));
    const l = spawnSync('launchctl', ['load', PLIST], { encoding: 'utf8' });
    if (l.status !== 0) { console.error(`launchctl load failed: ${l.stderr}`); return 1; }
    console.log(JSON.stringify({ installed: true, plist: PLIST, log: LOG, when: { weekday, hour } }, null, 2));
    return 0;
  }
  if (cmd === 'uninstall') {
    spawnSync('launchctl', ['unload', PLIST], { stdio: 'ignore' });
    fs.rmSync(PLIST, { force: true });
    console.log(JSON.stringify({ installed: false }, null, 2));
    return 0;
  }
  console.error('usage: schedule-weekly.js install [--weekday 1-7] [--hour 0-23] | uninstall | status | run');
  return 2;
}

if (require.main === module) process.exit(main(process.argv.slice(2)));
module.exports = { plist, LABEL };
