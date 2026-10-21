'use strict';
const fs = require('fs');
const path = require('path');
const policy = require('../../lib/policy');
const repo = require('../../lib/repo');
const config = require('../../lib/config');

function parseCall(args, flags) {
  if (flags.tool) {
    const tool = flags.tool;
    const v = args.join(' ');
    if (tool === 'Bash') return { toolName: 'Bash', toolInput: { command: v } };
    if (tool.startsWith('mcp__')) return { toolName: tool, toolInput: {} };
    if (tool === 'Grep' || tool === 'Glob') return { toolName: tool, toolInput: { pattern: '*', path: v } };
    return { toolName: tool, toolInput: { file_path: v } };
  }
  return { toolName: 'Bash', toolInput: { command: args.join(' ') } };
}

function defaultBranch(cwd) {
  try { return config.load(cwd, { strict: false }).config.project.default_branch; } catch { return repo.detectDefaultBranch(cwd); }
}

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

const { readiness, sandboxProposal } = require('../../lib/readiness');

module.exports = ({ cmd, out, cwdOf }) => {
  cmd('policy readiness', 'Is this repo ready to move warn → enforce? (from the decision log)', (args, flags) => {
    out(readiness(cwdOf(flags)));
  });

  cmd('policy mcp-audit', 'MCP tools seen in this repo and how the policy classifies them', (args, flags) => {
    const cwd = cwdOf(flags);
    const root = repo.mainRoot(cwd) || cwd;
    const f = path.join(root, '.sir', 'runs', 'policy-decisions.jsonl');
    const seen = new Set();
    if (fs.existsSync(f)) for (const l of fs.readFileSync(f, 'utf8').split('\n')) { try { const r = JSON.parse(l); if (r.tool && r.tool.startsWith('mcp__')) seen.add(r.tool); } catch { /* skip */ } }
    for (const t of args) seen.add(t);
    out([...seen].sort().map((t) => { const r = policy.evaluate({ toolName: t, toolInput: {}, cwd }); return { tool: t, class: r.class, rule: r.rule, source: r.rule && r.rule.startsWith('mcp:') ? 'registry' : r.rule === 'mcp-write' ? 'heuristic' : 'heuristic(read)' }; }));
  });

  cmd('policy explain', 'Classify a call: policy explain "<shell cmd>" | --tool Edit <path> | --tool mcp__x__y  [--agent sir:ac-verifier] [--session S]', (args, flags) => {
    const cwd = cwdOf(flags);
    const r = policy.evaluate({ ...parseCall(args, flags), cwd, sessionId: flags.session, agentType: flags.agent });
    out({ decision: r.decision, would_decision_in_enforce: r.would_decision, class: r.class, rule: r.rule, reason: r.reason, mode: r.mode, findings: r.findings, repo_policy_error: r.repo_policy_error });
  });

  cmd('policy show', 'Print the merged policy (plugin default + .sir/policy.yaml)', (args, flags) => {
    const cwd = cwdOf(flags);
    const root = repo.findSirRoot(repo.mainRoot(cwd) || cwd);
    const p = policy.load(root);
    out({ sources: p.sources, mode: p.mode, version: p.version, allow_loosen: !!p.allow_loosen, repo_policy_error: p.repo_error, decisions: p.decisions, protected_paths: p.protected_paths, rules: p.rules.map((r) => ({ id: r.id, class: r.class, source: r.source || 'plugin', reason: r.reason })) });
  });

  cmd('policy log', 'Recent gate decisions: policy log [--tail N] [--decision deny|ask|none]', (args, flags) => {
    const cwd = cwdOf(flags);
    const root = repo.mainRoot(cwd) || cwd;
    const f = path.join(root, '.sir', 'runs', 'policy-decisions.jsonl');
    if (!fs.existsSync(f)) { out([]); return; }
    let rows = fs.readFileSync(f, 'utf8').trim().split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
    if (flags.decision) rows = rows.filter((r) => r.decision === flags.decision || r.would_decision === flags.decision);
    out(rows.slice(-(parseInt(flags.tail || '20', 10))));
  });

  cmd('policy suggest-settings', 'Native permission baseline for .claude/settings.json: shows the merge; --write applies it', (args, flags) => {
    const cwd = cwdOf(flags);
    const root = repo.mainRoot(cwd) || cwd;
    const file = path.join(root, '.claude', 'settings.json');
    let existing = {};
    try { existing = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { /* none or invalid */ }
    const base = nativeBaseline(defaultBranch(cwd));
    const perms = existing.permissions || {};
    const added = {};
    const merged = { ...existing, permissions: { ...perms } };
    if (!flags['no-sandbox']) {
      const prop = sandboxProposal(cwd);
      const cur = existing.sandbox || null;
      const domains = [...new Set([...((cur && cur.network && cur.network.allowedDomains) || []), ...prop.network.allowedDomains])];
      merged.sandbox = { ...(cur || {}), enabled: cur && cur.enabled === false ? false : true, network: { ...((cur && cur.network) || {}), allowedDomains: domains } };
      added.sandbox = cur ? { allowedDomains: domains.filter((d) => !((cur.network && cur.network.allowedDomains) || []).includes(d)) } : merged.sandbox;
    }
    for (const k of ['deny', 'ask']) {
      const have = new Set(perms[k] || []);
      added[k] = base[k].filter((r) => !have.has(r));
      merged.permissions[k] = [...(perms[k] || []), ...added[k]];
    }
    if (flags.write) {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, JSON.stringify(merged, null, 2) + '\n');
    }
    out({ file: path.relative(root, file), written: !!flags.write, added, note: 'git push is intentionally not an ask rule: outside /sir:ship the sir gate asks (enforce mode); during ship it is allowed for the shipped branch. The sandbox is Claude Code\'s OS-level Bash sandbox (writes confined to the project and temp dirs; network limited to allowedDomains); an existing sandbox.enabled: false is kept. Use --no-sandbox to skip it.' });
  });

  cmd('ship marker', 'Ship-session marker: ship marker set --branch B --session S [--ttl SEC] | ship marker clear | ship marker show', (args, flags) => {
    const cwd = cwdOf(flags);
    const root = repo.mainRoot(cwd) || cwd;
    const f = path.join(root, '.sir', 'runs', 'active-skill.json');
    const sub = args[0] || 'show';
    if (sub === 'clear') { try { fs.unlinkSync(f); } catch { /* none */ } out({ cleared: true }); return; }
    if (sub === 'set') {
      if (!flags.branch) throw new Error('--branch required');
      if (flags.branch === defaultBranch(cwd)) throw new Error('refusing: the ship branch cannot be the default branch');
      const ttl = Math.min(parseInt(flags.ttl || '3600', 10), 4 * 3600);
      const rec = { skill: 'ship', branch: flags.branch, session_id: flags.session || null, set_at: new Date().toISOString(), expires: new Date(Date.now() + ttl * 1000).toISOString() };
      fs.mkdirSync(path.dirname(f), { recursive: true });
      fs.writeFileSync(f, JSON.stringify(rec, null, 2) + '\n');
      out(rec);
      return;
    }
    try { out(JSON.parse(fs.readFileSync(f, 'utf8'))); } catch { out(null); }
  });
};

