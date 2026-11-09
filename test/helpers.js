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

// The body of one CHANGELOG.md section: changelogSection('5.0.0') or changelogSection('Unreleased').
// Tests that pin what a release says name that release, so later entries never move them.
function changelogSection(name) {
  const text = fs.readFileSync(path.join(ROOT, 'CHANGELOG.md'), 'utf8');
  const s = text.split(/\n(?=## \[)/).find((x) => x.startsWith(`## [${name}]`));
  if (!s) throw new Error(`CHANGELOG.md has no ## [${name}] section`);
  return s.slice(s.indexOf('\n') + 1);
}

// What the stop hook logs when sir's verifier and refuter agents return: one verifier return per agent-method
// verdict, plus a refuter return where a refuter outcome is recorded. Tests that record verdicts directly call
// this first, because `sir verify record` refuses a verdict no logged return backs (GAPS.md G1).
function logReturns(dir, id, results) {
  const runs = path.join(dir, '.sir', 'runs');
  const verdicts = require('../lib/verdicts');
  for (const r of results) {
    if (r.method === 'enumerate' || r.malformed) continue;
    verdicts.append(runs, { session: 'test', agent_type: 'sir:ac-verifier', ret: { task_id: id, ac_index: r.index, verdict: r.refuter === 'refuted' ? 'PASS' : r.verdict, // a refuted FAIL was a verifier PASS the refuter overturned
      evidence: r.evidence || 'x' } });
    if (['confirmed', 'refuted', 'rejected'].includes(r.refuter)) verdicts.append(runs, { session: 'test', agent_type: 'sir:ac-refuter', ret: { task_id: id, ac_index: r.index, result: r.refuter === 'confirmed' ? 'CONFIRMED' : 'REFUTED', evidence: r.evidence || 'x' } });
  }
}

module.exports = { logReturns, ROOT, CLI, tmpdir, mkRepo, git, gitEnv, cli, hook, initRepo, changelogSection };
