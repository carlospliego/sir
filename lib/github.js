'use strict';
// GitHub access for sir: pull requests, checks, CI logs and review threads, all through the gh CLI.
// REST first (`gh api repos/<owner>/<repo>/...`, when origin is a github.com URL), with a fallback to
// `gh pr`: `gh pr` subcommands depend on GraphQL, whose quota is separate and easy to exhaust.
// Results use the `gh pr` field names (headRefOid, mergeStateStatus, bucket, ...) whichever path read them.
// Nothing else in sir spawns gh.
const { spawnSync } = require('child_process');
const repo = require('./repo');

const MAX_BUFFER = 64 * 1024 * 1024;

function spawn(cwd, args, input) {
  return spawnSync('gh', args, { cwd, encoding: 'utf8', input, maxBuffer: MAX_BUFFER });
}

function gh(cwd, args, input) {
  const r = spawn(cwd, args, input);
  return { code: r.error ? 127 : r.status, out: (r.stdout || '').trim(), err: (r.stderr || '').trim() };
}

const json = (text) => { try { return JSON.parse(text); } catch { return undefined; } };

// owner/repo from the origin URL (ssh or https).
function slug(cwd) {
  const url = repo.git(cwd, ['remote', 'get-url', 'origin']) || '';
  const m = /github\.com[:/]([^/]+)\/([^/]+?)(?:\.git)?\/?$/.exec(url);
  return m ? { owner: m[1], name: m[2] } : null;
}

const api = (s, rest) => `repos/${s.owner}/${s.name}/${rest}`;

// Is gh installed and authenticated?
function authStatus(cwd) {
  const r = gh(cwd, ['auth', 'status']);
  return { ok: r.code === 0, error: r.code === 0 ? null : r.code === 127 ? 'gh is not installed (or not on PATH)' : (r.err || r.out).slice(0, 200) };
}

// Why a PR read failed, in words the ship report can show.
function describe(pr, r) {
  if (r.code === 127) return 'gh is not installed (or not on PATH)';
  if (/auth login|not logged in|authentication|HTTP 401/i.test(r.err)) return `gh is not authenticated: ${r.err.slice(0, 200)}`;
  if (/could not resolve to a pullrequest|no pull requests found|not found/i.test(r.err)) return `PR #${pr} does not exist: ${r.err.slice(0, 200)}`;
  return `PR #${pr} could not be read: ${(r.err || r.out).slice(0, 200)}`;
}

function normalize(p) {
  return p ? { url: p.html_url || p.url, number: p.number, state: (p.state || '').toUpperCase(), headRefName: p.head ? p.head.ref : p.headRefName, baseRefName: p.base ? p.base.ref : p.baseRefName } : null;
}

function findPr(cwd, branch) {
  const s = slug(cwd);
  if (s) {
    const r = gh(cwd, ['api', `${api(s, 'pulls')}?head=${s.owner}:${encodeURIComponent(branch)}&state=all`]);
    if (r.code === 0) {
      const list = json(r.out);
      if (Array.isArray(list)) return { pr: normalize(list[0]) || null, via: 'rest' };
    }
  }
  const v = gh(cwd, ['pr', 'view', branch, '--json', 'url,state,headRefName,baseRefName,number']);
  if (v.code === 0) { const p = json(v.out); if (p) return { pr: p, via: 'gh-pr' }; }
  return { pr: null, via: s ? 'rest' : 'gh-pr', error: v.err };
}

function createPr(cwd, { branch, base, title, body = '', draft = false }) {
  const s = slug(cwd);
  if (s) {
    const payload = JSON.stringify({ title, head: branch, base, body, draft });
    const r = gh(cwd, ['api', '-X', 'POST', api(s, 'pulls'), '--input', '-'], payload);
    if (r.code === 0) { const p = json(r.out); if (p) return { ok: true, pr: normalize(p), via: 'rest' }; }
  }
  const a = ['pr', 'create', '--base', base, '--head', branch, '--title', title, '--body', body];
  if (draft) a.push('--draft');
  const c = gh(cwd, a);
  if (c.code !== 0) return { ok: false, error: c.err || c.out };
  const found = findPr(cwd, branch);
  return found.pr ? { ok: true, pr: found.pr, via: 'gh-pr' } : { ok: false, error: 'PR created but could not be read back' };
}

// ---------------------------------------------------------------- one PR's state (sir ship ready)

const VIEW_FIELDS = 'number,url,state,headRefOid,headRefName,mergeable,mergeStateStatus,baseRefName,baseRefOid,updatedAt,commits';

// A REST pull request in `gh pr view` terms.
function fromRestPr(p) {
  return {
    number: p.number, url: p.html_url,
    state: p.merged || p.merged_at ? 'MERGED' : p.state === 'closed' ? 'CLOSED' : 'OPEN',
    headRefOid: p.head ? p.head.sha : null, headRefName: p.head ? p.head.ref : null,
    baseRefName: p.base ? p.base.ref : null, baseRefOid: p.base ? p.base.sha : null,
    mergeable: p.mergeable === true ? 'MERGEABLE' : p.mergeable === false ? 'CONFLICTING' : 'UNKNOWN',
    mergeStateStatus: String(p.mergeable_state || 'unknown').toUpperCase(),
    updatedAt: p.updated_at || null,
  };
}

// PR #number: { pr: {number, url, state, headRefOid, headRefName, mergeable, mergeStateStatus, baseRefName,
// baseRefOid, updatedAt, commits: [{oid, committedDate}]}, via } or { pr: null, error }. REST reads the head
// commit's time separately (best effort: commits is [] when it cannot).
function viewPr(cwd, number) {
  const s = slug(cwd);
  if (s) {
    const r = gh(cwd, ['api', api(s, `pulls/${number}`)]);
    if (r.code === 127) return { pr: null, via: 'rest', error: describe(number, r) };
    const p = r.code === 0 ? json(r.out) : null;
    if (p && p.number !== undefined && p.head) {
      const info = { ...fromRestPr(p), commits: [] };
      if (info.headRefOid) {
        const c = gh(cwd, ['api', api(s, `commits/${info.headRefOid}`)]);
        const j = c.code === 0 ? json(c.out) : null;
        const date = j && j.commit && j.commit.committer && j.commit.committer.date;
        if (date) info.commits = [{ oid: info.headRefOid, committedDate: date }];
      }
      return { pr: info, via: 'rest' };
    }
  }
  const v = gh(cwd, ['pr', 'view', String(number), '--json', VIEW_FIELDS]);
  const info = v.code === 0 ? json(v.out) : null;
  if (info && typeof info === 'object') return { pr: info, via: 'gh-pr' };
  return { pr: null, via: 'gh-pr', error: describe(number, v) };
}

// `gh pr checks` buckets, from a check run's or commit status's state.
function bucketOf(state) {
  switch (String(state || '').toUpperCase()) {
    case 'SUCCESS': return 'pass';
    case 'SKIPPED': case 'NEUTRAL': return 'skipping';
    case 'ERROR': case 'FAILURE': case 'TIMED_OUT': case 'ACTION_REQUIRED': case 'STARTUP_FAILURE': return 'fail';
    case 'CANCELLED': return 'cancel';
    default: return 'pending';
  }
}

function fromCheckRun(c) {
  const state = String(c.status === 'completed' ? c.conclusion || '' : c.status || '').toUpperCase();
  return { name: c.name, state, bucket: bucketOf(state), link: c.details_url || c.html_url || '' };
}

function fromStatus(s) {
  const state = String(s.state || '').toUpperCase();
  return { name: s.context, state, bucket: bucketOf(state), link: s.target_url || '' };
}

// The checks on one commit (REST only: check runs, latest per name, plus commit statuses):
// { checks: [{name, state, bucket, link}] } or { checks: null, error }.
function commitChecks(cwd, sha) {
  const s = slug(cwd);
  if (!s) return { checks: null, error: 'no github.com origin to read check runs from' };
  if (!sha) return { checks: null, error: 'no commit to read checks for' };
  const runs = gh(cwd, ['api', `${api(s, `commits/${sha}/check-runs`)}?per_page=100`]);
  const rj = runs.code === 0 ? json(runs.out) : null;
  if (!rj || !Array.isArray(rj.check_runs)) return { checks: null, code: runs.code, error: (runs.err || runs.out || 'no check runs in the response').slice(0, 200) };
  const st = gh(cwd, ['api', api(s, `commits/${sha}/status`)]);
  const sj = st.code === 0 ? json(st.out) : null;
  if (!sj || !Array.isArray(sj.statuses)) return { checks: null, code: st.code, error: (st.err || st.out || 'no statuses in the response').slice(0, 200) };
  return { checks: [...rj.check_runs.map(fromCheckRun), ...sj.statuses.map(fromStatus)] };
}

// The checks on PR #number's head commit `sha`: REST first, then `gh pr checks`. [] = none reported.
function prChecks(cwd, { number, sha }) {
  if (slug(cwd) && sha) {
    const c = commitChecks(cwd, sha);
    if (c.checks) return { checks: c.checks, via: 'rest' };
    if (c.code === 127) return { checks: null, via: 'rest', error: `checks for PR #${number} could not be read: gh is not installed (or not on PATH)` };
  }
  // gh exits non-zero for failing (1) and pending (8) checks, so read the JSON and ignore the exit code.
  const ck = gh(cwd, ['pr', 'checks', String(number), '--json', 'name,state,bucket,link']);
  const list = json(ck.out);
  if (Array.isArray(list)) return { checks: list.map((c) => ({ name: c.name, state: c.state, bucket: c.bucket, link: c.link || '' })), via: 'gh-pr' };
  if (/no checks reported/i.test(ck.err)) return { checks: [], via: 'gh-pr' };
  return { checks: null, via: 'gh-pr', error: `checks for PR #${number} could not be read: ${describe(number, ck)}` };
}

// The failed steps' log of a GitHub Actions job (or of a whole run), via `gh run view --log-failed`, which
// reads the Actions REST API (no GraphQL). { text } or { error }; stdout is returned untrimmed.
function runLog(cwd, { job = null, run = null }) {
  const r = spawn(cwd, job ? ['run', 'view', '--job', String(job), '--log-failed'] : ['run', 'view', String(run), '--log-failed']);
  if (r.error && r.error.code === 'ENOBUFS') return { text: null, error: 'it is larger than 64 MB' };
  const text = `${r.stdout || ''}`;
  if (r.error || r.status !== 0 || !text.trim()) return { text: null, error: (`${r.stderr || ''}`.trim() || (r.error ? 'gh is not installed (or not on PATH)' : 'empty log')).slice(0, 200) };
  return { text };
}

// Review threads carry path, line and author only: comment bodies are third-party text, never fetched.
// GraphQL only: the REST API does not say whether a review thread is resolved.
const THREADS_QUERY = 'query($owner:String!,$repo:String!,$number:Int!){repository(owner:$owner,name:$repo){pullRequest(number:$number){reviewThreads(first:100){nodes{isResolved path line comments(first:1){nodes{author{login}}}}}}}}';

// Unresolved review threads on PR #number: { threads: [{path, line, author}] } or { threads: [], error }.
function reviewThreads(cwd, number) {
  const s = slug(cwd);
  // Without a github.com origin, gh fills the {owner} and {repo} placeholders (-F) from the current repository.
  const who = s ? ['-f', `owner=${s.owner}`, '-f', `repo=${s.name}`] : ['-F', 'owner={owner}', '-F', 'repo={repo}'];
  const r = gh(cwd, ['api', 'graphql', '-f', `query=${THREADS_QUERY}`, ...who, '-F', `number=${number}`]);
  try {
    const nodes = JSON.parse(r.out).data.repository.pullRequest.reviewThreads.nodes;
    return {
      threads: nodes.filter((t) => !t.isResolved).map((t) => {
        const c = (t.comments && t.comments.nodes && t.comments.nodes[0]) || {};
        return { path: t.path, line: t.line, author: c.author ? c.author.login : null };
      }),
    };
  } catch {
    return { threads: [], error: (r.err || r.out || 'no output').slice(0, 200) };
  }
}


// Merge a PR, only while its head is still `sha` (GitHub refuses otherwise). REST first, then gh pr merge.
// Never --admin (branch protection holds) and never --delete-branch (gh would switch the local checkout).
const MERGE_METHODS = ['merge', 'squash', 'rebase'];
function mergePr(cwd, { number, sha, method = 'merge' }) {
  if (!MERGE_METHODS.includes(method)) return { ok: false, error: `unknown merge method ${method}` };
  const s = slug(cwd);
  if (s) {
    const r = gh(cwd, ['api', '-X', 'PUT', api(s, `pulls/${number}/merge`), '--input', '-'], JSON.stringify({ sha, merge_method: method }));
    if (r.code === 127) return { ok: false, error: describe(number, r) };
    const j = json(r.out);
    if (r.code === 0 && j && j.merged) return { ok: true, sha: j.sha || null, via: 'rest' };
    if (r.code !== 0 && j && j.message) return { ok: false, error: String(j.message).slice(0, 300), via: 'rest' };
  }
  const m = gh(cwd, ['pr', 'merge', String(number), `--${method}`, '--match-head-commit', sha]);
  if (m.code !== 0) return { ok: false, error: (m.err || m.out || `gh pr merge exited ${m.code}`).slice(0, 300), via: 'gh-pr' };
  return { ok: true, sha: null, via: 'gh-pr' };
}

module.exports = { MERGE_METHODS, mergePr, slug, authStatus, describe, findPr, createPr, viewPr, prChecks, commitChecks, runLog, reviewThreads, bucketOf, THREADS_QUERY };
