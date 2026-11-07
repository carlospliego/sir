'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const CLI = path.join(ROOT, 'bin', 'sir.js');

function tmpdir(prefix = 'sir-test-') {
  return fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), prefix)));
}

// Create a git repo with the given files ({relpath: content}).
function mkRepo(files = {}, { name = 'demo-app', commit = true, branch = 'main' } = {}) {
  const dir = path.join(tmpdir(), name);
  fs.mkdirSync(dir, { recursive: true });
  for (const [rel, content] of Object.entries(files)) {
    const p = path.join(dir, rel);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, content);
  }
  const g = (...a) => execFileSync('git', a, { cwd: dir, stdio: 'pipe', env: gitEnv() });
  g('init', '-q', '-b', branch);
  if (commit) {
    fs.writeFileSync(path.join(dir, '.keep'), '');
    g('add', '-A');
    g('commit', '-q', '-m', 'init');
  }
  return dir;
}

function gitEnv() {
  return { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@example.com', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@example.com' };
}

function git(cwd, ...args) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: 'pipe', env: gitEnv() }).trim();
}

function cli(cwd, args, input, env) {
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd, input, encoding: 'utf8', env: { ...gitEnv(), ...(env || {}) } }); // CI runners have no git identity
  let json = null;
  try { json = JSON.parse(r.stdout); } catch { /* text output */ }
  return { code: r.status, stdout: r.stdout, stderr: r.stderr, json };
}

function hook(script, input, env = {}) {
  // sir-hook.js needs the event as argv; derive it from hook_event_name.
  const EV = { PreToolUse: 'pre-tool', PostToolUse: 'post-tool', PostToolUseFailure: 'post-tool-failure', Stop: 'stop', SubagentStop: 'subagent-stop', SessionStart: 'session-start', PreCompact: 'pre-compact' };
  const extra = script === 'sir-hook.js' ? [EV[input.hook_event_name]] : [];
  const r = spawnSync(process.execPath, [path.join(ROOT, 'hooks', 'bin', script), ...extra], {
    input: JSON.stringify(input), encoding: 'utf8', env: { ...process.env, ...env }, cwd: input.cwd || ROOT,
  });
  let json = null;
  try { json = r.stdout ? JSON.parse(r.stdout) : null; } catch { /* non-JSON */ }
  return { code: r.status, stdout: r.stdout, stderr: r.stderr, json };
}

function initRepo(files = {}, answers = { prefix: 'DEMO' }, opts) {
  const dir = mkRepo(files, opts);
  const r = cli(dir, ['init', 'apply', '--json', JSON.stringify(answers)]);
  if (r.code !== 0) throw new Error(`init failed: ${r.stdout}${r.stderr}`);
  return dir;
}

// The current release notes of CHANGELOG.md: [Unreleased] while it has content, otherwise the newest
// released version (a release moves [Unreleased] under its version heading).
function currentChangelog() {
  const text = fs.readFileSync(path.join(ROOT, 'CHANGELOG.md'), 'utf8');
  const sections = text.split(/\n(?=## \[)/).filter((s) => s.startsWith('## ['));
  const unreleased = sections.find((s) => s.startsWith('## [Unreleased]'));
  const body = (s) => s.slice(s.indexOf('\n') + 1);
  if (unreleased && body(unreleased).trim()) return body(unreleased);
  const released = sections.find((s) => !s.startsWith('## [Unreleased]'));
  return released ? body(released) : '';
}

module.exports = { ROOT, CLI, tmpdir, mkRepo, git, gitEnv, cli, hook, initRepo, currentChangelog };
