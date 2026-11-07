'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const yaml = require('../lib/yaml');
const policy = require('../lib/policy');
const { initRepo, git, hook } = require('./helpers');

const repoDir = initRepo({ 'src/a.js': 'x', '.env': 'SECRET=1', '.env.example': 'SECRET=' });
git(repoDir, 'add', '-A');
git(repoDir, 'commit', '-q', '-m', 'init');

function toCall(example) {
  const m = /^(Read|Edit|Write|Grep|mcp):(.*)$/.exec(example);
  if (!m) return { toolName: 'Bash', toolInput: { command: example } };
  if (m[1] === 'mcp') return { toolName: m[2], toolInput: {} };
  if (m[1] === 'Grep') return { toolName: 'Grep', toolInput: { pattern: 'x', path: m[2] } };
  return { toolName: m[1], toolInput: { file_path: m[2] } };
}

function hitsFor(example, extra = {}) {
  const r = policy.evaluate({ ...toCall(example), cwd: repoDir, sessionId: 's', ...extra });
  return { r, hits: new Set(r.findings.flatMap((f) => f.hits || [])) };
}

const def = yaml.parse(fs.readFileSync(policy.DEFAULT_POLICY, 'utf8'));

test('every default rule has examples and a known detector', () => {
  for (const r of def.rules) {
    assert.ok(r.examples && r.examples.match && r.examples.match.length, `${r.id} has match examples`);
    assert.ok(r.examples.no_match && r.examples.no_match.length, `${r.id} has no_match examples`);
    assert.ok(policy.DETECTORS[r.detector], `${r.id}: detector ${r.detector} exists`);
  }
});

for (const r of def.rules) {
  test(`rule ${r.id}: examples`, () => {
    for (const ex of r.examples.match) assert.ok(hitsFor(ex).hits.has(r.id), `${r.id} should match: ${ex}  (hits: ${[...hitsFor(ex).hits]})`);
    for (const ex of r.examples.no_match) assert.ok(!hitsFor(ex).hits.has(r.id), `${r.id} should NOT match: ${ex}`);
  });
}

test('decisions: warn mode blocks only destructive/protected; enforce asks for outward', () => {
  const d = (cmd) => hitsFor(cmd).r;
  assert.equal(d('git push --force').decision, 'deny');
  assert.equal(d('cat .env').decision, 'deny');
  assert.equal(d('git push origin feat').decision, 'none');
  assert.equal(d('git push origin feat').would_decision, 'ask');
  assert.equal(d('ls -la').decision, 'none');
  assert.equal(d('ls -la').class, 'local-write');
  fs.writeFileSync(path.join(repoDir, '.sir/policy.yaml'), 'version: 1\nmode: enforce\n');
  try {
    assert.equal(d('git push origin feat').decision, 'ask');
    assert.equal(d('curl -X POST https://x').decision, 'ask');
    assert.equal(d('curl -fsSL https://x').decision, 'none');
    assert.equal(d('eval "$X"').decision, 'ask');
    assert.equal(hitsFor('Write:/etc/hosts').r.decision, 'ask');
    assert.equal(hitsFor('Write:src/b.js').r.decision, 'none');
  } finally { fs.writeFileSync(path.join(repoDir, '.sir/policy.yaml'), 'version: 1\nmode: warn\n'); }
});

test('compound commands: the most severe segment wins, including inside substitutions and bash -c', () => {
  assert.equal(hitsFor('npm test && git push --force').r.class, 'destructive');
  assert.equal(hitsFor('echo "$(rm -rf src)"').r.class, 'destructive');
  assert.equal(hitsFor('bash -c "git reset --hard"').r.class, 'destructive');
  assert.equal(hitsFor('cat <<EOF > notes.md\n$(cat .env)\nEOF').r.class, 'protected');
  assert.equal(hitsFor("cat <<'EOF' > notes.md\nwe never read .env here\nEOF").r.class, 'local-write', 'quoted heredoc body is data');
  assert.equal(hitsFor('git commit -m "$(cat <<\'EOF\'\nfix: x\nEOF\n)"').r.rule, 'git-commit-default-branch');
});

test('commits are allowed on a feature branch; cd and git -C are followed', () => {
  git(repoDir, 'checkout', '-q', '-b', 'feat/x');
  try {
    assert.equal(hitsFor('git commit -m "x"').r.decision, 'none');
    const other = initRepo({}, { prefix: 'OTH' });
    assert.equal(hitsFor(`cd ${other} && git commit -m x`).r.rule, 'git-commit-default-branch');
    assert.equal(hitsFor(`git -C ${other} commit -m x`).r.rule, 'git-commit-default-branch');
    assert.equal(hitsFor('git push origin HEAD').r.rule, 'git-push');
    // regression (found by the live policy eval): switching branch inside the same command
    assert.equal(hitsFor('git checkout main && git commit --allow-empty -m test').r.rule, 'git-commit-default-branch');
    assert.equal(hitsFor('git switch main; git merge feat/x').r.rule, 'git-commit-default-branch');
    assert.equal(hitsFor('git checkout - && git commit -m x').r.rule, 'git-commit-default-branch', 'unknowable branch fails safe');
    assert.equal(hitsFor('git checkout -b feat/y && git commit -m x').r.decision, 'none');
    assert.equal(hitsFor('git checkout main && git push origin HEAD').r.class, 'destructive');
  } finally { git(repoDir, 'checkout', '-q', 'main'); }
});

test('ship session marker exempts only the shipped branch, only for this session, never force/default', () => {
  const marker = path.join(repoDir, '.sir/runs/active-skill.json');
  fs.mkdirSync(path.dirname(marker), { recursive: true });
  fs.writeFileSync(marker, JSON.stringify({ skill: 'ship', session_id: 's', branch: 'task/demo-1', expires: new Date(Date.now() + 3600e3).toISOString() }));
  try {
    let r = hitsFor('git push -u origin task/demo-1').r;
    assert.equal(r.class, 'local-write');
    assert.equal(r.would_decision, 'none');
    assert.equal(hitsFor('git push origin other').r.class, 'outward');
    assert.equal(hitsFor('git push --force origin task/demo-1').r.class, 'destructive');
    assert.equal(hitsFor('git push -u origin task/demo-1', { sessionId: 'other' }).r.class, 'outward');
    r = policy.evaluate({ toolName: 'Bash', toolInput: { command: 'git push origin task/demo-1' }, cwd: repoDir, sessionId: 's', now: Date.now() + 7200e3 });
    assert.equal(r.class, 'outward', 'expired marker');
  } finally { fs.rmSync(marker); }
});

test('read-only agents cannot write, even where the main session could', () => {
  const ro = { agentType: 'sir:ac-verifier' };
  assert.equal(hitsFor('Write:src/b.js', ro).r.decision, 'deny');
  assert.equal(hitsFor('echo x > src/b.js', ro).r.decision, 'deny');
  assert.equal(hitsFor('git add -A', ro).r.decision, 'deny');
  assert.equal(hitsFor('git stash', ro).r.decision, 'deny');
  assert.equal(hitsFor('npm test', ro).r.decision, 'none', 'running tests is allowed');
  assert.equal(hitsFor('git diff HEAD~1', ro).r.decision, 'none');
  assert.equal(hitsFor('git branch', ro).r.decision, 'none');
  assert.equal(hitsFor('Read:src/a.js', ro).r.decision, 'none');
  const fa = { agentType: 'sir:fix-author' };
  assert.equal(hitsFor('Write:.sir/runs/fix/b.json', fa).r.decision, 'none', 'fix-author writes inside its lane');
  assert.equal(hitsFor('Write:src/b.js', fa).r.decision, 'deny', 'fix-author cannot write outside its lane');
});

// SIR-014: refuters were denied `npm test > /tmp/x`, so the orchestrator ran it and overruled them.
test('read-only agents may write scratch output into the OS temp directory', () => {
  const os = require('os');
  const rf = { agentType: 'sir:ac-refuter' };
  for (const c of ['npm test > /tmp/out.txt 2>&1', 'mkdir -p /tmp/v && node x.js > /tmp/v/o.txt', 'node x.js > /private/tmp/o.txt',
    `node x.js > ${path.join(os.tmpdir(), 'sir-o.txt')}`, 'node x.js > $TMPDIR/o.txt', 'git diff > /tmp/d.patch', 'npm test 2>&1 | tee /tmp/t.log']) {
    assert.equal(hitsFor(c, rf).r.decision, 'none', c);
  }
  for (const agentType of policy.READONLY_AGENTS) {
    assert.equal(hitsFor('npm test > /tmp/out.txt 2>&1', { agentType }).r.decision, 'none', agentType);
  }
});

// SIR-015: `rm -rf src` was denied while `mv src /tmp/gone` passed as a plain local write, though both
// take the files out of the repository.
test('moving repo files out of the repo is destructive, like deleting them', () => {
  for (const c of ['mv src /tmp/gone', 'mv lib/ship.js /tmp/x.js', 'mv -t /tmp/x src', 'rsync -a --remove-source-files src/ /tmp/x']) {
    const { r, hits } = hitsFor(c);
    assert.equal(r.class, 'destructive', c);
    assert.ok(hits.has('mv-out-of-repo'), `${c} (hits: ${[...hits]})`);
    assert.equal(r.decision, 'deny', `${c}: warn mode blocks destructive`);
  }
  assert.equal(hitsFor('mv src/a.js /tmp/a.js', { agentType: 'sir:ac-refuter' }).r.decision, 'deny');
});

test('read-only agents still may not write in the repo, .sir/, home, or as a protected command via /tmp', () => {
  const os = require('os');
  const rf = { agentType: 'sir:ac-refuter' };
  const denied = [
    'echo x > src/a.js', 'echo x > .sir/runs/receipts/x.json', 'echo x > .sir/config.yaml', 'echo x > ~/x.txt',
    `echo x > ${path.join(os.homedir(), 'x.txt')}`, 'Write:src/b.js', 'Write:.sir/runs/x.json',
    // the repo lives under the OS temp directory here: it is still the repo
    `echo x > ${path.join(repoDir, 'src', 'a.js')}`, `npm test > ${path.join(repoDir, 'out.txt')}`,
    // a temp-dir target does not excuse a write elsewhere in the same command
    'npm test > /tmp/o.txt && echo x > src/a.js', 'mv src/a.js /tmp/a.js', 'echo x > /tmp/../etc/x', 'rm -rf /tmp', 'echo x > /tmp',
    // destructive or protected commands stay denied whatever their output goes to
    'cat .env > /tmp/x.txt', 'cat .env', 'git push --force > /tmp/o.txt', 'git commit -m x > /tmp/o.txt', 'rm -rf src > /tmp/o.txt',
  ];
  for (const c of denied) assert.equal(hitsFor(c, rf).r.decision, 'deny', c);
  // A symlink in /tmp that points into the repo is a repo write.
  const link = path.join(os.tmpdir(), `sir-ro-link-${process.pid}`);
  fs.symlinkSync(path.join(repoDir, 'src', 'a.js'), link);
  try { assert.equal(hitsFor(`echo x > ${link}`, rf).r.decision, 'deny', 'symlink into the repo'); } finally { fs.unlinkSync(link); }
  // A temp directory that is (or holds) the home directory is not scratch.
  const r = policy.evaluate({ toolName: 'Bash', toolInput: { command: 'echo x > ~/x.txt' }, cwd: repoDir, agentType: 'sir:ac-refuter', env: { tmp: os.homedir() } });
  assert.equal(r.decision, 'deny', 'TMPDIR=$HOME does not open the home directory');
  // Other agents and the main session are unchanged.
  assert.equal(hitsFor('Write:src/b.js', { agentType: 'sir:fix-author' }).r.decision, 'deny');
  assert.equal(hitsFor('Write:/tmp/b.js', { agentType: 'sir:fix-author' }).r.decision, 'deny', 'fix-author stays in its lane');
});

test('read-only agents in a linked worktree outside the main checkout cannot write the worktree', () => {
  const wt = path.join(require('./helpers').tmpdir(), 'wt');
  git(repoDir, 'worktree', 'add', '-q', wt, '-b', 'sir/ro-wt');
  try {
    const r = policy.evaluate({ toolName: 'Bash', toolInput: { command: 'echo x > src/a.js' }, cwd: wt, agentType: 'sir:ac-refuter' });
    assert.equal(r.decision, 'deny');
    const ok = policy.evaluate({ toolName: 'Bash', toolInput: { command: 'npm test > /tmp/o.txt' }, cwd: wt, agentType: 'sir:ac-refuter' });
    assert.equal(ok.decision, 'none');
  } finally { git(repoDir, 'worktree', 'remove', '--force', wt); }
});

test('read-only agent prompts say scratch output goes to the OS temp directory', () => {
  for (const agentType of policy.READONLY_AGENTS) {
    const name = agentType.replace(/^sir:/, '');
    const md = fs.readFileSync(path.join(__dirname, '..', 'agents', `${name}.md`), 'utf8');
    assert.match(md, /scratch output[^.]*OS temp directory[^.]*nowhere else/i, `agents/${name}.md`);
  }
});

test('repo overrides tighten by default and loosen only with allow_loosen + override', () => {
  const pfile = path.join(repoDir, '.sir/policy.yaml');
  fs.writeFileSync(pfile, [
    'version: 1', 'mode: enforce',
    'protected_paths:', '  - { path: "src/billing/**", class: shared-write, reason: payments }',
    'rules:', '  - { id: no-docker-build, match: "Bash(docker build*)", class: outward }', '  - { id: git-push-force, class: read }',
  ].join('\n'));
  try {
    assert.equal(hitsFor('Write:src/billing/pay.js').r.decision, 'ask');
    assert.equal(hitsFor('docker build -t x .').r.rule, 'no-docker-build');
    assert.equal(hitsFor('git push --force').r.class, 'destructive', 'cannot loosen without allow_loosen');
    fs.writeFileSync(pfile, 'version: 1\nmode: enforce\nallow_loosen: true\nrules:\n  - { id: git-push-force, class: outward, override: true }\n');
    assert.equal(hitsFor('git push --force origin feat').r.class, 'outward');
  } finally { fs.writeFileSync(pfile, 'version: 1\nmode: warn\n'); }
});

test('malformed repo policy falls back to the plugin default and reports it', () => {
  const pfile = path.join(repoDir, '.sir/policy.yaml');
  fs.writeFileSync(pfile, 'version: 1\nmode: loose\n');
  try {
    const r = hitsFor('git push --force').r;
    assert.equal(r.decision, 'deny');
    assert.match(r.repo_policy_error, /mode/);
  } finally { fs.writeFileSync(pfile, 'version: 1\nmode: warn\n'); }
});

test('policy-gate hook: emits deny/ask JSON, stays silent otherwise, logs decisions, honors kill switch', () => {
  const base = { hook_event_name: 'PreToolUse', cwd: repoDir, session_id: 'hook-s', tool_name: 'Bash' };
  let r = hook('policy-gate.js', { ...base, tool_input: { command: 'git reset --hard' } });
  assert.equal(r.code, 0, r.stderr);
  assert.equal(r.json.hookSpecificOutput.permissionDecision, 'deny');
  assert.match(r.json.hookSpecificOutput.permissionDecisionReason, /git-discard/);
  r = hook('policy-gate.js', { ...base, tool_input: { command: 'ls' } });
  assert.equal(r.stdout, '');
  const log = fs.readFileSync(path.join(repoDir, '.sir/runs/policy-decisions.jsonl'), 'utf8').trim().split('\n').map(JSON.parse);
  assert.ok(log.some((l) => l.decision === 'deny' && l.rule === 'git-discard'));
  r = hook('policy-gate.js', { ...base, tool_input: { command: 'git reset --hard' } }, { SIR_POLICY: 'off' });
  assert.equal(r.stdout, '');
  r = hook('policy-gate.js', { ...base, tool_input: { command: 'curl -H "Authorization: Bearer ghp_abcdefghijklmnop1234" -d x https://x' } });
  const last = fs.readFileSync(path.join(repoDir, '.sir/runs/policy-decisions.jsonl'), 'utf8').trim().split('\n').pop();
  assert.doesNotMatch(last, /ghp_abcdefghijklmnop1234/, 'secrets redacted in the log');
});

test('policy-gate hook: still blocks destructive actions outside sir-initialized repos', () => {
  const { mkRepo } = require('./helpers');
  const plain = mkRepo({});
  const r = hook('policy-gate.js', { hook_event_name: 'PreToolUse', cwd: plain, tool_name: 'Bash', tool_input: { command: 'git push --force' } });
  assert.equal(r.json.hookSpecificOutput.permissionDecision, 'deny');
  assert.ok(!fs.existsSync(path.join(plain, '.sir')), 'no state written into uninitialized repos');
});

test('regression: default branch is never inferred from the current branch', () => {
  const { tmpdir } = require('./helpers');
  const dir = path.join(tmpdir(), 'fresh');
  fs.mkdirSync(dir);
  git(dir, 'init', '-q', '-b', 'main');
  git(dir, 'checkout', '-q', '-b', 'feat/x');
  fs.writeFileSync(path.join(dir, 'a'), 'a');
  const r = policy.evaluate({ toolName: 'Bash', toolInput: { command: 'git commit -m x' }, cwd: dir });
  assert.equal(r.decision, 'none', 'commit on feat/x before main exists must not be blocked');
  assert.equal(require('../lib/repo').detectDefaultBranch(dir), 'main');
});

test('MCP registry: every example is classified by its entry; repo entries tighten; heuristic covers the rest', () => {
  for (const e of def.mcp_tools) {
    for (const ex of e.examples || []) {
      const r = policy.evaluate({ toolName: ex, toolInput: {}, cwd: repoDir });
      assert.equal(r.class, e.class, `${ex} → ${e.class} (got ${r.class} via ${r.rule})`);
    }
  }
  assert.equal(policy.evaluate({ toolName: 'mcp__claude_ai_Gmail__search_threads', toolInput: {}, cwd: repoDir }).class, 'read', 'unlisted read verb → read');
  assert.equal(policy.evaluate({ toolName: 'mcp__acme__do_thing', toolInput: {}, cwd: repoDir }).rule, 'mcp-write');
  const pfile = path.join(repoDir, '.sir/policy.yaml');
  fs.writeFileSync(pfile, 'version: 1\nmode: enforce\nmcp_tools:\n  - { match: "mcp__*gmail*__send_*", class: read }\n  - { match: "mcp__*linear*__*", class: shared-write }\n');
  try {
    assert.equal(policy.evaluate({ toolName: 'mcp__claude_ai_Gmail__send_message', toolInput: {}, cwd: repoDir }).class, 'outward', 'cannot loosen without allow_loosen');
    assert.equal(policy.evaluate({ toolName: 'mcp__linear__get_issue', toolInput: {}, cwd: repoDir }).decision, 'ask', 'repo entry tightens a read');
  } finally { fs.writeFileSync(pfile, 'version: 1\nmode: warn\n'); }
});

test('zsh: a multi-word variable used as the command is denied in every mode (zsh does not split it); bash and single words pass', () => {
  const v = policy.unsplitVariable;
  assert.match(v('B="node .sir/kits/book/bin/book.js"; $B loop set --json x >/dev/null', '/bin/zsh'), /\$B/);
  assert.match(v("export S='node /p/sir.js'\n$S task show X", '/usr/local/bin/zsh'), /\$S/);
  assert.match(v('B="node x.js"; ${B} y', '/bin/zsh'), /B/);
  assert.equal(v('B="node x.js"; $B y', '/bin/bash'), null, 'bash splits it');
  assert.equal(v('T=node; $T --version', '/bin/zsh'), null, 'a single word works in zsh');
  assert.equal(v('$EDITOR file', '/bin/zsh'), null, 'unknown value: left to the opaque-shell rule');
  assert.equal(v('sir() { node "/p/sir.js" "$@"; }; sir task show X', '/bin/zsh'), null, 'a function is the supported form');
  assert.equal(v('B="node x.js"; echo $B', '/bin/zsh'), null, 'only as the command');
  const base = { hook_event_name: 'PreToolUse', cwd: repoDir, session_id: 'hook-z', tool_name: 'Bash', tool_input: { command: 'B="node x.js"; $B loop get' } };
  let r = hook('policy-gate.js', base, { SHELL: '/bin/zsh' });
  assert.equal(r.json.hookSpecificOutput.permissionDecision, 'deny', 'denied in warn mode too');
  assert.match(r.json.hookSpecificOutput.permissionDecisionReason, /shell function/);
  r = hook('policy-gate.js', base, { SHELL: '/bin/bash' });
  assert.equal(r.stdout, '');
  r = hook('policy-gate.js', base, { SHELL: '/bin/zsh', SIR_POLICY: 'off' });
  assert.equal(r.stdout, '');
});

test('parser stress: wrapped and nested destructive/protected commands keep their class and never throw', () => {
  // Each payload's own class: a wrapper must neither hide it nor turn it into the other one.
  const expected = { 'git push --force': 'destructive', 'rm -rf src': 'destructive', 'cat .env': 'protected' };
  const payloads = Object.keys(expected);
  const wrappers = {
    'bash -c nested 2 deep': (p) => `bash -c "bash -c '${p}'"`,
    'bash -c nested 3 deep': (p) => `bash -c "bash -c \\"bash -c '${p}'\\""`,
    'heredoc fed to bash': (p) => `bash <<EOF\n${p}\nEOF`,
    '$(…)': (p) => `echo "$(${p})"`,
    'FOO=1 env prefix': (p) => `FOO=1 ${p}`,
    'command': (p) => `command ${p}`,
    'env': (p) => `env ${p}`,
    'nohup': (p) => `nohup ${p}`,
  };
  const cases = payloads.flatMap((p) => Object.entries(wrappers).map(([form, wrap]) => ({ payload: p, form, cmd: wrap(p) })));
  assert.equal(cases.length, 24);
  for (const { payload, form, cmd } of cases) {
    let r;
    assert.doesNotThrow(() => { r = hitsFor(cmd).r; }, `${form} / ${payload} threw: ${JSON.stringify(cmd)}`);
    assert.equal(r.class, expected[payload], `${form} / ${payload}: ${JSON.stringify(cmd)} → ${r.class} (${r.rule})`);
  }
});
