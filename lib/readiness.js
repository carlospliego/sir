'use strict';
// Safety posture helpers: warn → enforce readiness from the decision log, and the OS sandbox proposal.
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const repo = require('./repo');
const policy = require('./policy');

// Package registries per detected stack, for the sandbox network allow list.
const REGISTRIES = {
  node: ['registry.npmjs.org', 'registry.yarnpkg.com'], python: ['pypi.org', 'files.pythonhosted.org'],
  rust: ['crates.io', 'index.crates.io', 'static.crates.io'], go: ['proxy.golang.org', 'sum.golang.org'],
  java: ['repo.maven.apache.org', 'repo1.maven.org'], jvm: ['plugins.gradle.org', 'services.gradle.org', 'repo.maven.apache.org'],
  ruby: ['rubygems.org', 'index.rubygems.org'], '.net': ['api.nuget.org'], elixir: ['hex.pm', 'repo.hex.pm'], php: ['packagist.org', 'repo.packagist.org'],
};

function sandboxProposal(cwd) {
  const det = require('./detect').detect(repo.worktreeRoot(cwd) || cwd);
  const domains = new Set(['github.com', '*.github.com', '*.githubusercontent.com']);
  for (const s of det.stacks) for (const [k, v] of Object.entries(REGISTRIES)) if (s.startsWith(k)) v.forEach((d) => domains.add(d));
  return { enabled: true, network: { allowedDomains: [...domains] } };
}

// Whether Claude Code's OS sandbox is on for this repo: the most specific settings file that says
// (local, then project, then user) wins. Managed (enterprise) settings are not read. GAPS.md G10.
function sandboxStatus(root, { home = require('os').homedir() } = {}) {
  const layers = [
    ['local', path.join(root, '.claude', 'settings.local.json')],
    ['project', path.join(root, '.claude', 'settings.json')],
    ['user', path.join(home, '.claude', 'settings.json')],
  ];
  for (const [source, file] of layers) {
    let s;
    try { s = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { continue; }
    if (s && s.sandbox && typeof s.sandbox.enabled === 'boolean') return { enabled: s.sandbox.enabled, source };
  }
  return { enabled: false, source: null };
}

// A task worktree's session may write only that worktree, so with the sandbox on sir's own commands failed and the
// session re-ran them with the sandbox off, then everything else too (a real /sir:yolo run: 64% of the main session's
// commands, the project's tests among them). These settings let a run stay inside it. sir's state in the main checkout
// is writable; what cannot work sandboxed runs outside it by name: the network tools, git worktree (its .git/worktrees
// is never writable), and the sir commands that push, poll or move the main checkout. A sandboxed checkout that changes
// .claude/skills exits 0 and leaves the old file behind. `sir checks` and `sir ship verify` run project code: never listed.
const SIR_OUTSIDE = ['build start', 'build integrate', 'build reverify', 'ship prepare', 'ship commit', 'ship pr', 'ship shipped', 'ship ready', 'ship repair', 'ship cleanup', 'yolo'];
const SANDBOX_EXCLUDED = [
  'gh *', 'git push *', 'git fetch *', 'git pull *', 'git worktree add *', 'git worktree remove *', 'git worktree prune *', 'git worktree prune',
  // A pattern ending in ` *` did not cover the command with no arguments: a bare `sir ship cleanup` stayed sandboxed.
  ...SIR_OUTSIDE.flatMap((c) => [`node */bin/sir.js ${c}`, `node */bin/sir.js ${c} *`, `node "*/bin/sir.js" ${c}`, `node "*/bin/sir.js" ${c} *`]),
];

// The machine-specific half of the sandbox settings, merged into the main checkout's .claude/settings.local.json
// (worktree sessions read that file from there). Existing entries are kept. Returns {error} when it cannot be written:
// the sandbox protects settings files, so a repo whose sandbox is already on needs this once from the owner's terminal.
function sandboxLocal(cwd, { write = false, platform = process.platform } = {}) {
  const root = fs.realpathSync(repo.mainRoot(cwd) || cwd);
  const file = path.join(root, '.claude', 'settings.local.json');
  let cfg = {};
  try { cfg = require('./config').load(root, { strict: false }).config; } catch { /* defaults */ }
  let existing = {};
  if (fs.existsSync(file)) {
    try { existing = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return { error: `.claude/settings.local.json is not valid JSON: ${e.message}` }; }
  }
  const needs = require('./stack').sandboxNeeds(root, { platform, checks: cfg.checks });
  const workDir = (cfg.paths && cfg.paths.work) || 'work';
  const add = (have, want) => [...new Set([...(have || []), ...want])];
  const box = existing.sandbox || {};
  const fsCfg = box.filesystem || {};
  const net = box.network || {};
  const sandbox = {
    ...box,
    filesystem: { ...fsCfg, allowWrite: add(fsCfg.allowWrite, [path.join(root, '.sir', 'runs'), path.join(root, workDir), ...needs.allowWrite]) },
    excludedCommands: add(box.excludedCommands, SANDBOX_EXCLUDED),
    ...(needs.allowMachLookup.length || net.allowMachLookup ? { network: { ...net, allowMachLookup: add(net.allowMachLookup, needs.allowMachLookup) } } : {}),
  };
  const merged = { ...existing, sandbox };
  const changed = JSON.stringify(merged) !== JSON.stringify(existing);
  const rel = '.claude/settings.local.json';
  if (!write || !changed) return { file: rel, changed, written: false, sandbox };
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(merged, null, 2) + '\n');
  } catch (e) {
    return { error: `sir could not write ${rel} (${e.code || e.message}): the sandbox protects it. Run this once in your own terminal, then try again: node "${path.join(__dirname, '..', 'bin', 'sir.js')}" policy sandbox --write --cwd "${root}"` };
  }
  try {
    const ignored = spawnSync('git', ['-C', root, 'check-ignore', '-q', rel]).status === 0;
    const common = spawnSync('git', ['-C', root, 'rev-parse', '--git-common-dir'], { encoding: 'utf8' }).stdout.trim();
    if (!ignored && common) fs.appendFileSync(path.join(path.resolve(root, common), 'info', 'exclude'), `\n${rel}\n`);
  } catch { /* the file only shows as untracked */ }
  return { file: rel, changed, written: true, sandbox };
}

// Is this process inside the OS sandbox? It never allows a write under a .git/hooks directory, even in a writable path.
function insideSandbox(root, { write = fs.writeFileSync } = {}) {
  const dir = path.join(root, '.sir', 'runs', 'sandbox-probe', '.git', 'hooks');
  try {
    fs.mkdirSync(dir, { recursive: true });
    write(path.join(dir, 'probe'), '');
    return false;
  } catch (e) {
    return e.code === 'EPERM' || e.code === 'EROFS';
  } finally {
    try { fs.rmSync(path.join(root, '.sir', 'runs', 'sandbox-probe'), { recursive: true, force: true }); } catch { /* the sandbox may refuse */ }
  }
}

// A compound command stays sandboxed even when each part is exempt (`a; sir yolo merge`), and these commands cannot
// work there. null, or the refusal: nothing has happened yet, so the same command alone can simply run again.
function needsOwnCall(root, name) {
  try {
    if (!sandboxStatus(root).enabled || !module.exports.insideSandbox(root)) return null;
  } catch { return null; }
  return { ok: false, sandboxed: true, reason: `${name} cannot run inside the OS sandbox, and a compound command stays inside it. Run it again alone in its own Bash call: no ;, &&, | or cd.` };
}

// Before a build or a /sir:yolo run: with the sandbox on, its run settings are in place, or the run does not start.
function ensureRunSandbox(cwd, opts = {}) {
  const root = repo.mainRoot(cwd) || cwd;
  if (!sandboxStatus(root, opts).enabled) return { ok: true, enabled: false };
  const r = sandboxLocal(root, { write: true });
  return r.error ? { ok: false, reason: r.error } : { ok: true, enabled: true, written: r.written };
}

function readiness(cwd, { minSessions = 3, minCalls = 25 } = {}) {
  const root = repo.mainRoot(cwd) || cwd;
  const f = path.join(root, '.sir', 'runs', 'policy-decisions.jsonl');
  const rows = fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean) : [];
  const p = policy.load(repo.findSirRoot(root));
  const EXPECTED = new Set(['git-push', 'forge-write', 'publish', 'network-upload']);
  const sessions = new Set(rows.map((r) => r.session).filter(Boolean));
  const unexpected = {};
  for (const r of rows) {
    if (r.would_decision === 'ask' && r.decision === 'none' && !EXPECTED.has(r.rule)) {
      const k = r.rule || r.class;
      unexpected[k] = unexpected[k] || { count: 0, example: r.input };
      unexpected[k].count++;
    }
  }
  const reasons = [];
  if (p.mode === 'enforce') reasons.push('already in enforce mode');
  if (sessions.size < minSessions) reasons.push(`${sessions.size}/${minSessions} sessions logged`);
  if (rows.length < minCalls) reasons.push(`${rows.length}/${minCalls} calls logged`);
  if (Object.keys(unexpected).length) reasons.push(`unexpected asks: ${Object.entries(unexpected).map(([k, v]) => `${k}×${v.count}`).join(', ')}`);
  const ready = p.mode !== 'enforce' && reasons.length === 0;
  return { mode: p.mode, ready, sessions: sessions.size, calls: rows.length, unexpected, reasons, advice: ready ? 'Set "mode: enforce" in .sir/policy.yaml (a human edit).' : null };
}

// Claude Code's native deny and ask rules: the hard blocks hold even with the sir hook disabled.
function nativeBaseline(def) {
  const secrets = ['**/.env', '**/.env.local', '**/.env.*.local', '**/.env.production', '**/*.pem', '**/*.key', '**/id_rsa*', '**/id_ed25519*'];
  return {
    deny: [
      'Bash(git push --force*)', 'Bash(git push -f*)', 'Bash(git push --force-with-lease*)', 'Bash(git push --mirror*)',
      `Bash(git push origin ${def})`, `Bash(git push origin ${def}:*)`, `Bash(git push origin HEAD:${def}*)`,
      'Bash(git reset --hard*)', 'Bash(rm -rf /*)', 'Bash(rm -rf ~*)',
      ...secrets.map((s) => `Read(${s})`), ...secrets.map((s) => `Edit(${s})`),
      'Edit(.sir/policy.yaml)',
    ],
    ask: ['Bash(gh pr merge*)', 'Bash(gh release*)', 'Bash(gh repo delete*)'],
  };
}

function defaultBranchOf(cwd) {
  try { return require('./config').load(cwd, { strict: false }).config.project.default_branch; } catch { return repo.detectDefaultBranch(cwd); }
}

// The native permission baseline and the OS sandbox merged into .claude/settings.json (sir policy
// suggest-settings; /sir:init's extra; sir yolo init). Existing rules and an existing sandbox.enabled: false are kept.
function suggestSettings(cwd, { write = false, sandbox = true } = {}) {
  const root = repo.mainRoot(cwd) || cwd;
  const file = path.join(root, '.claude', 'settings.json');
  let existing = {};
  try { existing = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { /* none or invalid */ }
  const base = nativeBaseline(defaultBranchOf(cwd));
  const perms = existing.permissions || {};
  const added = {};
  const merged = { ...existing, permissions: { ...perms } };
  if (sandbox) {
    const prop = sandboxProposal(cwd);
    const cur = existing.sandbox || null;
    const domains = [...new Set([...((cur && cur.network && cur.network.allowedDomains) || []), ...prop.network.allowedDomains])];
    merged.sandbox = { ...(cur || {}), enabled: cur && cur.enabled === false ? false : true, network: { ...((cur && cur.network) || {}), allowedDomains: domains } };
    added.sandbox = cur ? { allowedDomains: domains.filter((d) => !((cur.network && cur.network.allowedDomains) || []).includes(d)) } : merged.sandbox;
  }
  for (const k of ['deny', 'ask']) {
    const have = new Set(perms[k] || []);
    added[k] = base[k].filter((x) => !have.has(x));
    merged.permissions[k] = [...(perms[k] || []), ...added[k]];
  }
  const changed = JSON.stringify(merged) !== JSON.stringify(existing);
  if (write && changed) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(merged, null, 2) + '\n');
  }
  return { file: path.relative(root, file).split(path.sep).join('/'), written: !!(write && changed), changed, added };
}

module.exports = { readiness, sandboxProposal, sandboxStatus, sandboxLocal, ensureRunSandbox, insideSandbox, needsOwnCall, SANDBOX_EXCLUDED, suggestSettings, nativeBaseline, REGISTRIES };
