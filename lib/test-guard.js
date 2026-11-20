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

// What can weaken a test (5.11.1). Replaying project A's 145 task commits, 88 changed an existing test file, but
// only 10 removed or changed an assertion or a test and 4 more changed fakes or fixtures; the rest added tests,
// rewrote imports or reworked helpers. So an Edit, MultiEdit or Write of an existing test is judged by what it
// takes away: a line with an assertion or a test definition removed or changed, or a skip added. A change to a
// fake, fixture or conftest, and any write the gate cannot read (Bash, a move, a delete), is denied outright.
// An import names an assertion library; it asserts nothing.
const IMPORT = /^\s*(import\b|from\s+\S+\s+import\b|(const|let|var)\s+[\w{}\s,:]+=\s*require\s*\(|using\s+[\w.]+;|#include\b)/;
const { TEST_ASSERTION: ASSERTION, TEST_DEF, TEST_SKIP: SKIP } = require('./stack');
const DOUBLES = /(^|\/)(fakes?|fixtures?|mocks?|stubs?|doubles)\/|(^|\/)conftest\.py$/;

function lines(s) { return String(s == null ? '' : s).split('\n'); }
// Lines of `before` missing from `after` (as a multiset), and lines of `after` missing from `before`.
function lineDiff(before, after) {
  const count = new Map();
  for (const l of lines(after)) count.set(l, (count.get(l) || 0) + 1);
  const removed = [];
  for (const l of lines(before)) { const n = count.get(l) || 0; if (n) count.set(l, n - 1); else removed.push(l); }
  const left = new Map();
  for (const l of lines(before)) left.set(l, (left.get(l) || 0) + 1);
  const added = [];
  for (const l of lines(after)) { const n = left.get(l) || 0; if (n) left.set(l, n - 1); else added.push(l); }
  return { removed, added };
}

// The (before, after) pairs a tool call makes to a file, or null when the gate cannot read the change.
function changesOf(change, absFile) {
  if (!change || !change.toolInput) return null;
  const ti = change.toolInput;
  if (change.via === 'Edit') return [[ti.old_string, ti.new_string]];
  if (change.via === 'MultiEdit') return Array.isArray(ti.edits) ? ti.edits.map((e) => [e.old_string, e.new_string]) : null;
  if (change.via === 'Write') { let cur = null; try { cur = fs.readFileSync(absFile, 'utf8'); } catch { return null; } return [[cur, ti.content]]; }
  return null;
}

// null when the change cannot weaken the test, or the lines that make it one.
function weakening(inner, change, absFile) {
  if (DOUBLES.test(inner)) return { why: 'it changes a test double or fixture, which the code under test is judged against' };
  const pairs = changesOf(change, absFile);
  if (!pairs) return { why: 'the gate cannot read what this write changes (a shell write, a move or a delete)' };
  const hit = [];
  for (const [b, a] of pairs) {
    const { removed, added } = lineDiff(b, a);
    for (const l of removed) if (l.trim() && ((ASSERTION.test(l) && !IMPORT.test(l)) || TEST_DEF.test(l))) hit.push(l.trim());
    for (const l of added) if (SKIP.test(l)) hit.push(`adds ${l.trim()}`);
  }
  return hit.length ? { why: `it removes or changes: ${hit.slice(0, 3).join(' | ').slice(0, 200)}` } : null;
}

// For one write action ({rel} repo-relative to the main checkout): null, or {reason, detail}. `change` is
// {via, toolInput} for an Edit/MultiEdit/Write, absent for a shell write, move or delete.
function check(rel, { mainRoot, workDir = 'work', testGlobs, change } = {}) {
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
  const weak = weakening(inner, change, path.join(wt, inner));
  if (!weak) return null;
  return {
    detail: inner,
    reason: `${inner} is an existing test (it is at ${t.id}'s base commit) that ${t.id}'s contract does not list under "## Tests to change", and this change could weaken it: ${weak.why}. Adding tests and reworking other lines is fine; change the code, not what the test checks. If this task truly needs the test changed, record why: node "${SIR_JS}" task allow-test ${t.id} ${inner} --reason "<why>" (the verifier and refuter then judge that change).`,
  };
}

// The acceptance criteria are pinned when a task starts implementing (run state ac_pin), so the session cannot
// make a task pass by rewording what it must do. allow-test criteria are appended after the pin and expected.
// The gates are pinned too (5.25.0): an `enumerate:` or `after: commit` line added under a criterion after the pin
// would take it from its verifier and judge it by a command the session chose.
const gateOf = (a) => ({ enumerate: a.enumerate || null, after: a.after || null });
function pinOf(parsed) {
  return { texts: parsed.acceptance_criteria.map((a) => a.text), gates: parsed.acceptance_criteria.map(gateOf), at: new Date().toISOString() };
}

function amendmentText(rel, reason) {
  const why = String(reason).replace(/\s+/g, ' ').trim().replace(/\.$/, '');
  return `The changes to existing test \`${rel}\` keep every behavior it checked at the base commit; they only change what this task's acceptance criteria require (reason given: ${why}).`;
}

// On `sir task repin`: each allow-test entry takes, as its criterion, the one pinned criterion that names its test
// (`existing test \`<path>\``), in case the owner reworded it. No such criterion, or two, is an error: an allowed
// test change must stay judged by exactly one criterion.
function repinAllowed(allowed, texts) {
  let changed = false;
  const out = [];
  for (const a of allowed) {
    const hits = texts.filter((t) => t.includes(`existing test \`${a.path}\``));
    if (hits.length !== 1) {
      return { error: `${a.path} was allowed to change (sir task allow-test) but ${hits.length ? `${hits.length} acceptance criteria name it` : 'no acceptance criterion judges that change any more'}: keep exactly one criterion that says "The changes to existing test \`${a.path}\` keep every behavior it checked at the base commit…", then repin` };
    }
    if (hits[0] === a.ac_text) { out.push(a); continue; }
    changed = true;
    out.push({ ...a, ac_text: hits[0], repinned: { from: a.ac_text, at: new Date().toISOString() } });
  }
  return { changed, allowed: out };
}

// `sir task amend` (5.14.0): under /sir:yolo nobody is there to repin, so the session corrects a criterion that is
// wrong (a fact the spec contradicts, an impossible value) itself, and the PR lists it as an assumption. It may not
// make a task pass by rewording what it must do, so an amendment is refused for a criterion a verifier or refuter
// has judged (it is a correction of the contract, never of a verdict), for an allow-test criterion (sir writes those),
// and past AMEND_MAX per task. Outside /sir:yolo (5.25.0) the same checks gate a proposal the owner accepts with
// `sir task repin <ID> --accept`; pending proposals count toward AMEND_MAX. null, or why it is refused.
const AMEND_MAX = 2;
// `file` (repo-relative contract path) only sharpens the messages.
function amendIssue({ id, index, text, state, judged = [], file = null }) {
  const where = file ? ` in ${file}` : '';
  const pin = state && state.ac_pin;
  if (!pin || !Array.isArray(pin.texts)) return `${id}'s criteria are not pinned yet: before it starts implementing, correct the contract with sir task write ${id} --replace`;
  if (!Number.isInteger(index) || index < 1 || index > pin.texts.length) return `${id} has no pinned AC${index} (it has ${pin.texts.length})`;
  const now = String(text || '').replace(/\s+/g, ' ').trim();
  if (!now) return 'the new criterion text is empty';
  if (now === pin.texts[index - 1]) return `AC${index} already reads that`;
  if (((state.allowed_tests) || []).some((a) => a.ac_text === pin.texts[index - 1])) return `AC${index} is the criterion sir task allow-test wrote for a test change; it is not the session's to reword`;
  if (judged.includes(index)) return `AC${index} has been judged by a verifier or refuter; a judged criterion is never reworded by a session: fix the code. If AC${index} itself is wrong, that is the owner's call: outside /sir:yolo, ask them to edit AC${index}${where} and type \`${repinCommand(id)}\` in Claude Code; under /sir:yolo, stop the build (contract wrong)`;
  if (((state.ac_amendments) || []).length >= AMEND_MAX) return `${id} already has ${AMEND_MAX} amended criteria, counting pending proposals; a contract this wrong is the owner's to rewrite: outside /sir:yolo, ask them to edit its criteria${where} and type \`${repinCommand(id)}\` in Claude Code (pending proposals: \`${repinCommand(id, { accept: true })}\`); under /sir:yolo, stop the build (contract wrong)`;
  return null;
}

// The command the owner types in Claude Code to re-pin (`!` runs it in the session, outside the model's tool calls,
// so the gate, which denies repin to every Claude session, never sees it). `accept` applies pending amend proposals.
function repinCommand(id, { accept = false, cwd = null } = {}) {
  return `! node "${SIR_JS}" task repin ${id}${accept ? ' --accept' : ''}${cwd ? ` --cwd "${cwd}"` : ''}`;
}

// null, or the message for criteria that differ from the pin plus the allow-test criteria.
function pinIssue(id, state, parsed) {
  const pin = state && state.ac_pin;
  if (!pin || !Array.isArray(pin.texts)) return null;
  const extra = ((state.allowed_tests) || []).map((a) => a.ac_text).filter((t) => t && !pin.texts.includes(t));
  const want = [...pin.texts, ...extra];
  const have = parsed.acceptance_criteria.map((a) => a.text);
  const diff = [];
  for (let i = 0; i < Math.max(want.length, have.length); i++) {
    if (want[i] !== have[i]) diff.push(`AC${i + 1}`);
    // A pin from before 5.25.0 has no gates; an allow-test criterion past the pin has none to compare.
    else if (Array.isArray(pin.gates) && i < pin.gates.length) {
      const was = pin.gates[i] || {};
      const now = gateOf(parsed.acceptance_criteria[i]);
      if ((was.enumerate || null) !== now.enumerate || (was.after || null) !== now.after) diff.push(`AC${i + 1} (its enumerate or after line)`);
    }
  }
  if (!diff.length) return null;
  return `the acceptance criteria changed since ${id} started implementing (pinned ${pin.at}): ${diff.join(', ')}. Restore them as they were; a criterion is the owner's, not the session's. If one is wrong, restore it and propose the correction: write {index, text, reason} to a file and run sir task amend ${id} --session \${CLAUDE_SESSION_ID} --propose --json <file>; the owner accepts it by typing \`${repinCommand(id, { accept: true })}\` in Claude Code. If the owner changed them on purpose, they re-pin by typing \`${repinCommand(id)}\``;
}

module.exports = { gateOf, ASSERTION, TEST_DEF, SKIP, DOUBLES, lineDiff, weakening, DEFAULT_TEST_GLOBS, isTestPath, taskForWorktree, contractOf, existsAt, allowedTests, check, pinOf, amendmentText, pinIssue, repinAllowed, amendIssue, AMEND_MAX, repinCommand };
