'use strict';
// GitHub pull-request operations over the REST API (via `gh api`), with a fallback to `gh pr`.
// REST first: `gh pr` subcommands depend on GraphQL, whose quota is separate and easy to exhaust.
const { spawnSync } = require('child_process');
const repo = require('./repo');

function gh(cwd, args, input) {
  const r = spawnSync('gh', args, { cwd, encoding: 'utf8', input });
  return { code: r.error ? 127 : r.status, out: (r.stdout || '').trim(), err: (r.stderr || '').trim() };
}

// owner/repo from the origin URL (ssh or https).
function slug(cwd) {
  const url = repo.git(cwd, ['remote', 'get-url', 'origin']) || '';
  const m = /github\.com[:/]([^/]+)\/([^/]+?)(?:\.git)?\/?$/.exec(url);
  return m ? { owner: m[1], name: m[2] } : null;
}

function normalize(p) {
  return p ? { url: p.html_url || p.url, number: p.number, state: (p.state || '').toUpperCase(), headRefName: p.head ? p.head.ref : p.headRefName, baseRefName: p.base ? p.base.ref : p.baseRefName } : null;
}

function findPr(cwd, branch) {
  const s = slug(cwd);
  if (s) {
    const r = gh(cwd, ['api', `repos/${s.owner}/${s.name}/pulls?head=${s.owner}:${encodeURIComponent(branch)}&state=all`]);
    if (r.code === 0) {
      try { const list = JSON.parse(r.out); if (Array.isArray(list)) return { pr: normalize(list[0]) || null, via: 'rest' }; } catch { /* fall back */ }
    }
  }
  const v = gh(cwd, ['pr', 'view', branch, '--json', 'url,state,headRefName,baseRefName,number']);
  if (v.code === 0) { try { return { pr: JSON.parse(v.out), via: 'gh-pr' }; } catch { /* none */ } }
  return { pr: null, via: s ? 'rest' : 'gh-pr', error: v.err };
}

function createPr(cwd, { branch, base, title, body = '', draft = false }) {
  const s = slug(cwd);
  if (s) {
    const payload = JSON.stringify({ title, head: branch, base, body, draft });
    const r = gh(cwd, ['api', '-X', 'POST', `repos/${s.owner}/${s.name}/pulls`, '--input', '-'], payload);
    if (r.code === 0) { try { return { ok: true, pr: normalize(JSON.parse(r.out)), via: 'rest' }; } catch { /* fall back */ } }
  }
  const a = ['pr', 'create', '--base', base, '--head', branch, '--title', title, '--body', body];
  if (draft) a.push('--draft');
  const c = gh(cwd, a);
  if (c.code !== 0) return { ok: false, error: c.err || c.out };
  const found = findPr(cwd, branch);
  return found.pr ? { ok: true, pr: found.pr, via: 'gh-pr' } : { ok: false, error: 'PR created but could not be read back' };
}

module.exports = { slug, findPr, createPr };
