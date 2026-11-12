'use strict';
// Tests an agent may not weaken. Agents pass impossible or hard tasks by editing the tests instead of the
// code (ImpossibleBench: Claude models in over 79% of cases), so inside a task's worktree a write to a test
// file that exists at the task's base commit is denied unless the contract lists it under "## Tests to
// change" or the session amended the list with `sir task allow-test` (which appends an acceptance criterion
// the verifier and refuter judge). New test files are never guarded. The gate (lib/policy.js) calls `check`
// for every write action; everything here reads only the repository and sir state, and never throws.
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const glob = require('./glob');
const task = require('./task');

// Test file layouts across the stacks sir detects; `paths.tests` in .sir/config.yaml replaces the list.
const DEFAULT_TEST_GLOBS = [
  'test/**', 'tests/**', 'spec/**', '**/test/**', '**/tests/**', '**/__tests__/**', '**/spec/**',
  '**/*.test.*', '**/*.spec.*', '**/test_*.py', '**/*_test.py', '**/*_test.go', '**/*_spec.rb', '**/*Test.java', '**/*Tests.cs',
];

function isTestPath(rel, globs = DEFAULT_TEST_GLOBS) {
  return !!rel && globs.some((g) => glob.match(g, rel));
}

const SIR_JS = path.join(__dirname, '..', 'bin', 'sir.js');
const WORKTREE_RE = /^\.claude\/worktrees\/([^/]+)\/(.+)$/;

// The task whose run state names this worktree, or null. Run state lives at .sir/runs/tasks/<ID>/state.json.
function taskForWorktree(mainRoot, name) {
  const dir = path.join(mainRoot, '.sir', 'runs', 'tasks');
  let ids = [];
  try { ids = fs.readdirSync(dir); } catch { return null; }
  for (const id of ids) {
    let st;
    try { st = JSON.parse(fs.readFileSync(path.join(dir, id, 'state.json'), 'utf8')); } catch { continue; }
    if (st && st.worktree && path.basename(String(st.worktree)) === name && st.base_commit) return { id, state: st };
  }
  return null;
}

function contractOf(mainRoot, workDir, id) {
  for (const d of ['tasks', 'done']) {
    const f = path.join(mainRoot, workDir, d, `${id}.md`);
    try { return task.parse(fs.readFileSync(f, 'utf8')); } catch { /* next */ }
  }
  return null;
}

function existsAt(cwd, commit, rel) {
  const r = spawnSync('git', ['-C', cwd, 'cat-file', '-e', `${commit}:${rel}`], { stdio: 'ignore' });
  return r.status === 0;
}

// The tests a task may change: the contract's list plus the session's recorded amendments.
function allowedTests(contract, state) {
  return new Set([...((contract && contract.tests_to_change) || []), ...((state && state.allowed_tests) || []).map((a) => a.path)]);
}

// For one write action ({rel} repo-relative to the main checkout): null, or {reason, detail}.
function check(rel, { mainRoot, workDir = 'work', testGlobs } = {}) {
  const m = WORKTREE_RE.exec(rel || '');
  if (!m || !mainRoot) return null;
  const [, name, inner] = m;
  if (!isTestPath(inner, testGlobs || DEFAULT_TEST_GLOBS)) return null;
  const t = taskForWorktree(mainRoot, name);
  if (!t) return null;
  const wt = path.join(mainRoot, '.claude', 'worktrees', name);
  if (!existsAt(fs.existsSync(wt) ? wt : mainRoot, t.state.base_commit, inner)) return null;
  const contract = contractOf(mainRoot, workDir, t.id);
  if (allowedTests(contract, t.state).has(inner)) return null;
  return {
    detail: inner,
    reason: `${inner} is an existing test (it is at ${t.id}'s base commit) that ${t.id}'s contract does not list under "## Tests to change", so it may not be edited, moved or deleted. Change the code, not the test. If this task truly needs the test changed, record why: node "${SIR_JS}" task allow-test ${t.id} ${inner} --reason "<why>" (the verifier and refuter then judge that change).`,
  };
}

// The acceptance criteria are pinned when a task starts implementing (run state ac_pin), so the session cannot
// make a task pass by rewording what it must do. allow-test criteria are appended after the pin and expected.
function pinOf(parsed) {
  return { texts: parsed.acceptance_criteria.map((a) => a.text), at: new Date().toISOString() };
}

function amendmentText(rel, reason) {
  const why = String(reason).replace(/\s+/g, ' ').trim().replace(/\.$/, '');
  return `The changes to existing test \`${rel}\` keep every behavior it checked at the base commit; they only change what this task's acceptance criteria require (reason given: ${why}).`;
}

// null, or the message for criteria that differ from the pin plus the allow-test criteria.
function pinIssue(id, state, parsed) {
  const pin = state && state.ac_pin;
  if (!pin || !Array.isArray(pin.texts)) return null;
  const extra = ((state.allowed_tests) || []).map((a) => a.ac_text).filter((t) => t && !pin.texts.includes(t));
  const want = [...pin.texts, ...extra];
  const have = parsed.acceptance_criteria.map((a) => a.text);
  const diff = [];
  for (let i = 0; i < Math.max(want.length, have.length); i++) if (want[i] !== have[i]) diff.push(`AC${i + 1}`);
  if (!diff.length) return null;
  return `the acceptance criteria changed since ${id} started implementing (pinned ${pin.at}): ${diff.join(', ')}. Restore them as they were; a criterion is the owner's, not the session's. If the owner changed them on purpose, they re-pin from their own terminal: sir task repin ${id}`;
}

module.exports = { DEFAULT_TEST_GLOBS, isTestPath, taskForWorktree, contractOf, existsAt, allowedTests, check, pinOf, amendmentText, pinIssue };
