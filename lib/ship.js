'use strict';
// /sir:ship mechanics: plan, prepare (branch, merge task worktrees, archive, changelog, version),
// commit with an approved message, independent verification, and post-push "shipped" predicates.
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const repo = require('./repo');
const work = require('./work');
const todo = require('./todo');
const gitinfo = require('./gitinfo');
const receipt = require('./receipt');
const github = require('./github');

function git(cwd, args) {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8' });
  return { code: r.status, out: `${r.stdout || ''}`.trim(), err: `${r.stderr || ''}`.trim() };
}

function today() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// ---------------------------------------------------------------- versions

// A Claude Code marketplace.json has no top-level version: it is on each plugin entry.
function versionedPlugins(obj) {
  return Array.isArray(obj && obj.plugins) ? obj.plugins.filter((e) => e && typeof e.version === 'string') : [];
}
function jsonVersion(obj) {
  if (obj && obj.version) return obj.version;
  const e = versionedPlugins(obj);
  return e.length ? e[0].version : null;
}

function readVersion(root, file) {
  const p = path.join(root, file);
  if (!fs.existsSync(p)) return { file, error: 'missing' };
  const text = fs.readFileSync(p, 'utf8');
  if (file.endsWith('.json')) {
    try { const v = jsonVersion(JSON.parse(text)); return v ? { file, version: v } : { file, error: 'no "version" key' }; } catch (e) { return { file, error: e.message }; }
  }
  if (/\.(toml)$/.test(file)) {
    const m = /^\s*version\s*=\s*"([^"]+)"/m.exec(text);
    return m ? { file, version: m[1] } : { file, error: 'no version = "..." line' };
  }
  const m = /\b(\d+\.\d+\.\d+(?:[-+][\w.]+)?)\b/.exec(text);
  return m ? { file, version: m[1], heuristic: true } : { file, error: 'no version found' };
}

function writeVersion(root, file, version) {
  const p = path.join(root, file);
  const text = fs.readFileSync(p, 'utf8');
  if (file.endsWith('.json')) {
    const indent = (/\n([ \t]+)"/.exec(text) || [, '  '])[1];
    const obj = JSON.parse(text);
    const entries = versionedPlugins(obj);
    if (obj.version === undefined && entries.length) entries.forEach((e) => { e.version = version; });
    else obj.version = version;
    fs.writeFileSync(p, JSON.stringify(obj, null, indent) + (text.endsWith('\n') ? '\n' : ''));
    return true;
  }
  if (file.endsWith('.toml')) {
    fs.writeFileSync(p, text.replace(/^(\s*version\s*=\s*")[^"]+(")/m, (_, a, b) => `${a}${version}${b}`));
    return true;
  }
  return false;
}

function bump(current, scheme, kind = 'patch') {
  if (scheme === 'calver') {
    const d = today().replace(/-/g, '.');
    const m = new RegExp(`^${d.replace(/\./g, '\\.')}(?:\\.(\\d+))?$`).exec(current || '');
    return m ? `${d}.${(parseInt(m[1] || '0', 10) + 1)}` : d;
  }
  if (scheme !== 'semver') return null;
  const m = /^(\d+)\.(\d+)\.(\d+)/.exec(current || '0.0.0');
  let [maj, min, pat] = m ? m.slice(1).map(Number) : [0, 0, 0];
  if (kind === 'major') { maj++; min = 0; pat = 0; } else if (kind === 'minor') { min++; pat = 0; } else pat++;
  return `${maj}.${min}.${pat}`;
}

// ---------------------------------------------------------------- changelog

const SHIPPED = '### Shipped tasks';

// A `## ` section body as blocks: the text before the first `### ` heading (heading null), then one block
// per `### ` heading.
function blocksOf(text) {
  const blocks = [{ heading: null, lines: [] }];
  for (const l of text.split('\n')) {
    if (/^### /.test(l)) blocks.push({ heading: l.trim(), lines: [] });
    else blocks[blocks.length - 1].lines.push(l);
  }
  return blocks;
}

function trimBlank(lines) {
  let a = 0;
  let b = lines.length;
  while (a < b && !lines[a].trim()) a++;
  while (b > a && !lines[b - 1].trim()) b--;
  return lines.slice(a, b);
}

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// The task id an entry ("SIR-001 — title") or a list line ("- SIR-001 — title") names.
const entryId = (e) => String(e).replace(/^\s*[-*]\s+/, '').split(/\s+—\s+|\s+/)[0];
const lists = (line, id) => new RegExp(`^\\s*[-*]\\s+${escapeRe(id)}(?![\\w-])`).test(line);

// Merge `source` (a section body) into `target`: lines under a heading both have are appended to the
// target's block (an identical line is not repeated), other blocks are added before `### Shipped tasks`.
// The result has one `### Shipped tasks` block, with each task id listed once, and `entries` appended.
function mergeSection(target, source, entries) {
  const blocks = blocksOf(target).map((b) => ({ ...b, lines: trimBlank(b.lines) }));
  for (const s of blocksOf(source)) {
    const lines = trimBlank(s.lines);
    if (!lines.length && !s.heading) continue;
    const t = blocks.find((b) => b.heading === s.heading);
    if (t) t.lines.push(...lines.filter((l) => !l.trim() || !t.lines.includes(l)));
    else {
      const at = blocks.findIndex((b) => b.heading === SHIPPED);
      blocks.splice(at >= 0 ? at : blocks.length, 0, { heading: s.heading, lines });
    }
  }
  const shipped = blocks.filter((b) => b.heading === SHIPPED);
  let list = shipped[0] || null;
  for (const extra of shipped.slice(1)) {
    list.lines.push(...trimBlank(extra.lines));
    blocks.splice(blocks.indexOf(extra), 1);
  }
  if (!list && entries.length) blocks.push(list = { heading: SHIPPED, lines: [] });
  if (list) {
    const seen = new Set();
    list.lines = list.lines.filter((l) => {
      if (!/^\s*[-*]\s+/.test(l)) return true;
      const id = entryId(l);
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    });
    for (const e of entries) if (!list.lines.some((l) => lists(l, entryId(e)))) list.lines.push(`- ${e}`);
  }
  return blocks.map((b) => (b.heading ? [b.heading, ...trimBlank(b.lines)] : trimBlank(b.lines)).join('\n')).filter((s) => s.trim()).join('\n\n');
}

function sectionEnd(lines, start) {
  let end = start + 1;
  while (end < lines.length && !/^## /.test(lines[end])) end++;
  return end;
}

// Unreleased notes plus a `### Shipped tasks` list. With a version, they move into `## [version]`; when
// that section is already there (prepare re-run on its ship branch), they are merged into it.
function updateChangelog(root, file, { version, date, entries }) {
  const p = path.join(root, file);
  let text = fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : '# Changelog\n\n## [Unreleased]\n';
  if (!/^## \[Unreleased\]/m.test(text)) text = text.replace(/^(# .*\n+)/, `$1## [Unreleased]\n\n`);
  const lines = text.split('\n');
  const u = lines.findIndex((l) => /^## \[Unreleased\]/.test(l));
  const end = sectionEnd(lines, u);
  const unreleased = lines.slice(u + 1, end).join('\n');
  if (version) {
    const vi = lines.findIndex((l, i) => i >= end && l.startsWith(`## [${version}]`));
    if (vi >= 0) {
      const vend = sectionEnd(lines, vi);
      lines.splice(vi, vend - vi, lines[vi], '', mergeSection(lines.slice(vi + 1, vend).join('\n'), unreleased, entries), '');
      lines.splice(u, end - u, '## [Unreleased]', '');
    } else {
      const body = mergeSection(unreleased, '', entries);
      lines.splice(u, end - u, '## [Unreleased]', '', `## [${version}] — ${date}`, '', body || '- Maintenance release.', '');
    }
  } else {
    lines.splice(u, end - u, '## [Unreleased]', '', mergeSection(unreleased, '', entries), '');
  }
  fs.writeFileSync(p, lines.join('\n').replace(/\n{3,}/g, '\n\n'));
}

// ---------------------------------------------------------------- plan

// A task branch whose change HEAD already carries: in HEAD's history, or every commit it has that HEAD lacks has a
// patch-equivalent commit on HEAD (`git cherry` marks it `-`): a build picked it, whatever its run state recorded.
function branchLanded(root, branch) {
  if (!branch) return false;
  if (git(root, ['merge-base', '--is-ancestor', branch, 'HEAD']).code === 0) return true;
  const ch = git(root, ['cherry', 'HEAD', branch]);
  if (ch.code !== 0) return false;
  const lines = ch.out.split('\n').filter(Boolean);
  return lines.length > 0 && lines.every((l) => l.startsWith('- '));
}

// A build integrates a task by picking its change onto the build branch as a new commit (integrated_as), or by
// fast-forwarding to its commit: either on HEAD means the verified change is already here, whatever the task branch's
// history says. A branch whose commits are all patch-equivalent to HEAD's counts too (5.26.2): later in project E's run two
// picked tasks had no recorded sha on HEAD, and ship verify failed them on ancestry after prepare had skipped them.
function integratedOn(root, st, branch) {
  const bySha = [st.integrated_as, st.commit].some((sha) => typeof sha === 'string' && /^[0-9a-f]{7,64}$/.test(sha)
    && git(root, ['merge-base', '--is-ancestor', sha, 'HEAD']).code === 0);
  return bySha || (!!branch && git(root, ['merge-base', '--is-ancestor', branch, 'HEAD']).code !== 0 && branchLanded(root, branch));
}

function branchExists(cwd, name) {
  return git(cwd, ['rev-parse', '--verify', '--quiet', `refs/heads/${name}`]).code === 0
    || git(cwd, ['rev-parse', '--verify', '--quiet', `refs/remotes/origin/${name}`]).code === 0;
}

// The plan an earlier `ship prepare` saved for this ship branch, while HEAD still builds on what it prepared
// and that work has not reached the default branch (a later branch of the same name is a new ship).
function priorPlan(ctx, root, branch) {
  const def = ctx.config.project.default_branch;
  if (!branch || branch === def) return null;
  const sp = savedPlan(ctx, branch);
  if (!sp || sp.branch !== branch || !sp.versioning || !Array.isArray(sp.tasks) || typeof sp.prepared_head !== 'string') return null;
  const ancestor = (ref) => git(root, ['merge-base', '--is-ancestor', sp.prepared_head, ref]).code === 0;
  if (!ancestor('HEAD')) return null;
  const refs = [def, `origin/${def}`].filter((ref) => git(root, ['rev-parse', '--verify', '--quiet', ref]).code === 0);
  return refs.some(ancestor) ? null : sp;
}

// noBump keeps the current version: no version file is rewritten and the changelog stays under [Unreleased].
// On a re-run (plan.reprepare), the saved version is kept whatever the bump options say.
function plan(cwd, { bumpKind = 'patch', branch = null, noBump = false } = {}) {
  const ctx = work.context(cwd);
  const root = repo.mainRoot(cwd) || ctx.root;
  const cfg = ctx.config;
  const def = cfg.project.default_branch;
  const current = repo.currentBranch(root);
  const entries = work.list(ctx);
  const done = entries.filter((e) => e.done && e.link && e.link.startsWith('tasks/'));
  const tasks = done.map((e) => {
    const st = work.getRunState(ctx, e.id) || {};
    const r = receipt.read(ctx, e.id);
    const wt = st.worktree && fs.existsSync(st.worktree) ? st.worktree : null;
    const wtBranch = wt ? repo.currentBranch(wt) : st.branch || null;
    // Integrated: the verified change is already here, and anything left in its worktree since is not part of it.
    const integrated = integratedOn(root, st, wtBranch);
    return {
      id: e.id, title: e.title, receipt: r ? r.status : null,
      worktree: wt, branch: wtBranch, integrated,
      worktree_dirty: wt ? (gitinfo.porcelain(wt) || []).length > 0 : false,
      branch_has_commits: wtBranch ? git(root, ['rev-list', '--count', `${def}..${wtBranch}`]).out !== '0' : false,
    };
  });
  const blockers = [];
  const warnings = [];
  for (const t of tasks) if (t.receipt !== 'verified') warnings.push(`${t.id} has no verified receipt (run /sir:verify ${t.id})`);
  if (fs.existsSync(path.join(root, '.git', 'rebase-merge')) || fs.existsSync(path.join(root, '.git', 'MERGE_HEAD'))) blockers.push('a rebase or merge is in progress');
  const remote = git(root, ['remote', 'get-url', 'origin']);
  if (remote.code !== 0) blockers.push('no "origin" remote');
  if (!github.authStatus(root).ok) blockers.push('gh is not installed or not authenticated (gh auth status)');
  const ids = tasks.map((t) => t.id.toLowerCase());
  let proposed = branch;
  if (!proposed) {
    if (current && current !== def) proposed = current;
    else proposed = ids.length && ids.length <= 3 ? `task/${ids.join('-')}` : `ship/${today()}`;
    let n = 2;
    const base = proposed;
    while (proposed !== current && branchExists(root, proposed)) proposed = `${base}-${n++}`;
  }
  if (proposed === def) blockers.push('the ship branch cannot be the default branch');
  // Re-run on its own ship branch: the saved plan's version is reused (never a second bump), and the
  // changelog and version files the earlier prepare edited are the ship's own changes, not a blocker.
  const prior = proposed === current ? priorPlan(ctx, root, proposed) : null;
  const owned = new Set(prior ? [prior.versioning.changelog, ...(prior.versioning.files || []).map((f) => f.file)].filter(Boolean) : []);
  const pre = gitinfo.preflight(root, { work: cfg.paths.work, fetch: false });
  const dirty = pre.dirty_outside_sir.filter((f) => !owned.has(f));
  if (dirty.length) blockers.push(`uncommitted changes outside sir state in the main checkout: ${dirty.slice(0, 5).join(', ')}`);
  // Untracked files are never staged by prepare: they stay where they are, uncommitted.
  if (pre.untracked_outside_sir.length) warnings.push(`untracked files outside sir state stay out of the ship (never staged): ${pre.untracked_outside_sir.slice(0, 5).join(', ')}${pre.untracked_outside_sir.length > 5 ? ` and ${pre.untracked_outside_sir.length - 5} more` : ''}`);
  const vfiles = cfg.versioning.files || [];
  const versions = vfiles.map((f) => readVersion(root, f));
  const known = versions.filter((v) => v.version);
  const distinct = [...new Set(known.map((v) => v.version))];
  if (!prior && distinct.length > 1) warnings.push(`version files disagree: ${known.map((v) => `${v.file}=${v.version}`).join(', ')}`);
  const nextVersion = noBump || cfg.versioning.scheme === 'none' ? null : bump(distinct[0], cfg.versioning.scheme, bumpKind);
  const versioning = prior
    ? { ...prior.versioning, next: prior.version || null, keep: !prior.version }
    : { scheme: cfg.versioning.scheme, files: versions, current: distinct[0] || null, next: nextVersion, keep: nextVersion === null, changelog: cfg.versioning.changelog };
  return {
    root, default_branch: def, current_branch: current, branch: proposed, tasks,
    ...(prior ? { reprepare: true, prepared_tasks: prior.tasks.map((t) => ({ id: t.id, title: t.title })) } : {}),
    versioning,
    sir_state_changes: (gitinfo.porcelain(root) || []).map((c) => c.path),
    remote: remote.code === 0 ? remote.out : null, blockers, warnings, ok: blockers.length === 0,
  };
}

// ---------------------------------------------------------------- prepare (no commit on the ship branch yet)

function prepare(cwd, { branch, version = null, bumpKind = 'patch', noBump = false }) {
  if (noBump && version) return { ok: false, reason: '--no-bump keeps the current version; it cannot be combined with --version' };
  const p = plan(cwd, { branch, bumpKind, noBump });
  if (!p.ok) return { ok: false, blockers: p.blockers };
  const root = p.root;
  const ctx = work.context(cwd);
  const prior = p.reprepare ? savedPlan(ctx, p.branch) : null;
  if (prior) {
    const was = prior.version || null;
    if (version && version !== was) return { ok: false, reason: `${p.branch} was prepared as ${was ? `version ${was}` : 'no new version'}; a re-run keeps it (--version ${version} refused)` };
    if (noBump && was) return { ok: false, reason: `${p.branch} was prepared as version ${was}; a re-run keeps it (--no-bump refused)` };
  }
  const steps = [];
  if (p.current_branch !== p.branch) {
    const r = git(root, ['checkout', '-q', '-b', p.branch]);
    if (r.code !== 0) return { ok: false, failed_at: 'branch', reason: r.err };
    steps.push(`created ${p.branch} from ${p.current_branch} (carrying sir state)`);
  }
  // git merges only with an index that matches HEAD: an earlier prepare's staged, uncommitted changes are
  // unstaged (the working tree keeps them) and staged again below.
  if (prior && p.tasks.some((t) => t.branch) && git(root, ['diff', '--cached', '--quiet']).code !== 0) {
    const r = git(root, ['reset', '-q']);
    if (r.code !== 0) return { ok: false, failed_at: 'unstage', reason: r.err, steps };
    steps.push('unstaged the earlier prepare\'s changes to merge (kept in the working tree; staged again below)');
  }
  const merged = [];
  for (const t of p.tasks) {
    if (!t.branch) continue;
    if (t.integrated) { steps.push(`${t.id} already integrated on this branch: ${t.branch} not merged again${t.worktree_dirty ? ' (its worktree\'s uncommitted leftovers are not part of the verified change and stay out)' : ''}`); continue; }
    if (t.worktree && t.worktree_dirty) {
      const add = git(t.worktree, ['add', '-A']);
      const c = git(t.worktree, ['commit', '-q', '-m', `${t.id}: ${t.title}`]);
      if (add.code !== 0 || c.code !== 0) return { ok: false, failed_at: `commit-worktree ${t.id}`, reason: c.err || add.err, steps };
      steps.push(`committed ${t.id} in its worktree (${t.branch})`);
    }
    if (git(root, ['merge-base', '--is-ancestor', t.branch, 'HEAD']).code === 0) { steps.push(`${t.branch} already merged`); continue; }
    const m = git(root, ['merge', '--no-ff', '-q', '-m', `Merge ${t.branch}: ${t.id} — ${t.title}`, t.branch]);
    if (m.code !== 0) {
      git(root, ['merge', '--abort']);
      return { ok: false, failed_at: `merge ${t.branch}`, reason: m.err || m.out, steps, hint: 'resolve the conflict in the worktree branch, then re-run /sir:ship' };
    }
    merged.push(t.branch);
    steps.push(`merged ${t.branch} (--no-ff)`);
  }
  for (const t of p.tasks) {
    todo.withLock(path.join(ctx.runs, 'locks', 'todo.lock'), () => todo.archive(ctx.workDir, t.id));
    steps.push(`archived ${t.id} → ${ctx.config.paths.work}/done/`);
  }
  const v = prior ? prior.version || null : noBump ? null : version || p.versioning.next;
  const allTasks = prior ? [...prior.tasks.filter((o) => !p.tasks.some((t) => t.id === o.id)), ...p.tasks] : p.tasks;
  const allMerged = [...new Set([...(prior && prior.merged) || [], ...merged])];
  const touched = [];
  if (v) {
    for (const f of p.versioning.files) {
      if (f.error) continue;
      const was = readVersion(root, f.file).version;
      if (writeVersion(root, f.file, v)) { touched.push(f.file); steps.push(was === v ? `${f.file}: already ${v}` : `${f.file}: ${was} → ${v}`); } else steps.push(`${f.file}: cannot rewrite automatically — update to ${v} by hand`);
    }
  }
  if (p.versioning.changelog) {
    updateChangelog(root, p.versioning.changelog, { version: v, date: today(), entries: allTasks.map((t) => `${t.id} — ${t.title}`) });
    touched.push(p.versioning.changelog);
    steps.push(`${p.versioning.changelog}: ${v ? `section ${v}` : 'Unreleased'} updated`);
  }
  // Stage by explicit path only: sir state, changelog, version files.
  const work_ = ctx.config.paths.work;
  const stage = [...new Set([...gitinfo.porcelain(root).map((c) => c.path).filter((f) => gitinfo.SIR_OWNED(f, work_) && !f.startsWith('.sir/runs/') && !f.startsWith('.claude/worktrees/')), ...touched])];
  if (stage.length) {
    const a = git(root, ['add', '--', ...stage]);
    if (a.code !== 0) return { ok: false, failed_at: 'stage', reason: a.err, steps };
  }
  const all = { ...p, tasks: allTasks };
  const body = prBody(ctx, all, v);
  const shipDir = shipDirOf(ctx, p.branch);
  fs.mkdirSync(shipDir, { recursive: true });
  fs.writeFileSync(path.join(shipDir, 'pr-body.md'), body);
  const held = v ? null : prior ? (prior.held_version !== undefined ? prior.held_version : prior.versioning.current) : p.versioning.current;
  fs.writeFileSync(path.join(shipDir, 'plan.json'), JSON.stringify({ ...all, version: v, held_version: held, merged: allMerged, prepared_head: repo.headCommit(root) }, null, 2) + '\n');
  const ids = allTasks.map((t) => t.id);
  return {
    ok: true, branch: p.branch, version: v, merged, staged: stage, steps, ...(prior ? { reprepare: true, tasks: ids } : {}),
    suggested_message: ids.length ? `${v ? `release ${v}: ` : ''}${ids.join(', ')} — ${allTasks.map((t) => t.title).join('; ')}`.slice(0, 72) : `chore: sir state${v ? ` (${v})` : ''}`,
    pr_title: ids.length ? `${ids.join(', ')}: ${allTasks.map((t) => t.title).join('; ')}`.slice(0, 120) : `Ship ${p.branch}`,
    pr_body_file: path.relative(root, path.join(shipDir, 'pr-body.md')),
  };
}

const byRunId = (a, b) => a.slice(0, 15).localeCompare(b.slice(0, 15)) || (parseInt(a.slice(16) || '1', 10) - parseInt(b.slice(16) || '1', 10));

// Per review profile, the newest finished run (it has a REVIEW-REPORT.md) whose recorded head commit is
// reachable from the ship branch HEAD (or `tip`) and not from the default branch: a review of this
// branch's work, not of an older PR. Runs that recorded no head are left out.
function branchReviews(ctx, root, def, tip = 'HEAD') {
  const refs = [def, `origin/${def}`].filter((ref) => git(root, ['rev-parse', '--verify', '--quiet', ref]).code === 0);
  const ancestor = (sha, ref) => git(root, ['merge-base', '--is-ancestor', sha, ref]).code === 0;
  const found = [];
  for (const profile of require('./review').runProfiles(ctx.runs)) {
    const d = path.join(ctx.runs, 'review', profile);
    const ids = fs.readdirSync(d).filter((x) => /^\d{8}-\d{6}(-\d+)?$/.test(x)).sort(byRunId).reverse();
    for (const id of ids) {
      const report = path.join(d, id, 'REVIEW-REPORT.md');
      if (!fs.existsSync(report)) continue;
      let meta;
      try { meta = JSON.parse(fs.readFileSync(path.join(d, id, 'run.json'), 'utf8')); } catch { continue; }
      if (!meta || typeof meta.head !== 'string' || !/^[0-9a-f]{7,64}$/.test(meta.head)) continue;
      if (!ancestor(meta.head, tip) || refs.some((ref) => ancestor(meta.head, ref))) continue;
      found.push({ profile, run_id: id, head: meta.head, report });
      break;
    }
  }
  return found;
}

function prBody(ctx, p, v) {
  const L = ['## Summary', ''];
  if (p.tasks.length) p.tasks.forEach((t) => L.push(`- **${t.id}** — ${t.title}`));
  else L.push('- sir state / maintenance');
  if (v) L.push('', `Version: \`${v}\``);
  // A /sir:build branch lists the questions the build answered itself (work/specs/<slug>/assumptions.md).
  const build = require('./build');
  const b = build.forBranch(ctx, p.branch);
  const asm = b ? build.assumptions(ctx, b.slug) : null;
  if (asm && asm.exists) L.push('', '## Assumptions', '', ...build.assumptionLines(asm));
  const par = b ? build.parallelLines(b) : [];
  if (par.length) L.push('', '## Parallel tasks', '', ...par);
  L.push('', '## Evidence', '');
  for (const t of p.tasks) {
    const r = receipt.read(ctx, t.id);
    L.push(r ? receipt.evidenceBlock(r) : `#### Evidence — ${t.id}\n_No receipt recorded._`, '');
  }
  for (const r of branchReviews(ctx, p.root, p.default_branch)) {
    const first = fs.readFileSync(r.report, 'utf8').split('\n').find((l) => l.startsWith('**Recommendation'));
    L.push(`- ${r.profile} review: ${first || 'see report'}`);
  }
  L.push('', '🤖 Generated with [Claude Code](https://claude.com/claude-code) using sir');
  return L.join('\n');
}

// A `paths` value commit() accepts: a non-empty array of non-empty strings.
function validPaths(paths) {
  return Array.isArray(paths) && paths.length > 0 && paths.every((p) => typeof p === 'string' && p.trim() !== '');
}

// With `paths`, stage and commit exactly those files (relative to the repo root); anything else that is
// staged stays out of the commit, and named files with no changes commit nothing (committed: false).
// Paths are literal: glob characters and leading-`:` pathspec magic are refused, and git gets
// --literal-pathspecs. Without `paths`, commit what is already staged.
function commit(cwd, { message, paths = null }) {
  const root = repo.mainRoot(cwd) || cwd;
  const ctx = work.context(cwd);
  if (repo.currentBranch(root) === ctx.config.project.default_branch) return { ok: false, reason: 'refusing to commit on the default branch' };
  if (!message || message.trim().length < 5) return { ok: false, reason: 'commit message required' };
  if (paths) {
    if (!validPaths(paths)) return { ok: false, reason: 'paths must be a non-empty list of non-empty strings' };
    const rel = [];
    for (const p of paths) {
      if (/[*?[]/.test(p) || p.startsWith(':')) return { ok: false, reason: `refusing ${p}: paths are literal; glob characters and leading-\`:\` pathspec magic are not allowed` };
      const r = path.relative(root, path.resolve(root, p)).split(path.sep).join('/');
      if (!r || r === '..' || r.startsWith('../') || path.isAbsolute(r)) return { ok: false, reason: `refusing ${p}: outside the repository` };
      const lower = r.toLowerCase(); // case-insensitive filesystems map .SIR/RUNS onto .sir/runs
      if (lower === '.sir/runs' || lower.startsWith('.sir/runs/')) return { ok: false, reason: `refusing ${p}: .sir/runs/ is machine state and is never committed` };
      rel.push(r);
    }
    const lit = (args) => git(root, ['--literal-pathspecs', ...args]);
    const a = lit(['add', '--', ...rel]);
    if (a.code !== 0) return { ok: false, reason: a.err || a.out };
    const d = lit(['diff', '--cached', '--name-only', '--', ...rel]);
    if (d.code !== 0) return { ok: false, reason: d.err || d.out };
    if (!d.out) return { ok: true, committed: false, reason: 'the named paths have no changes', head: repo.headCommit(root) };
    const c = lit(['commit', '-q', '-m', message, '--', ...rel]);
    if (c.code !== 0) return { ok: false, reason: c.err || c.out };
    const files = git(root, ['diff-tree', '--no-commit-id', '--name-only', '-r', 'HEAD']).out.split('\n').filter(Boolean);
    return { ok: true, committed: true, head: repo.headCommit(root), files };
  }
  const staged = git(root, ['diff', '--cached', '--name-only']).out.split('\n').filter(Boolean);
  if (!staged.length) return { ok: true, committed: false, reason: 'nothing staged (merges already committed)', head: repo.headCommit(root) };
  const c = git(root, ['commit', '-q', '-m', message]);
  if (c.code !== 0) return { ok: false, reason: c.err || c.out };
  return { ok: true, committed: true, head: repo.headCommit(root), files: staged };
}

const shipDirOf = (ctx, branch) => path.join(ctx.runs, 'ship', branch.replace(/\//g, '__'));

// The plan.json `ship prepare` saved for a branch, or null.
function savedPlan(ctx, branch) {
  const f = path.join(shipDirOf(ctx, branch), 'plan.json');
  try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; }
}

// Independent pre-PR checks, from disk only.
function verify(cwd, { branch }) {
  const root = repo.mainRoot(cwd) || cwd;
  const ctx = work.context(cwd);
  const sp = savedPlan(ctx, branch);
  const checks = [];
  const add = (name, ok, detail) => checks.push({ name, ok: !!ok, ...(detail ? { detail } : {}) });
  add('on the ship branch', repo.currentBranch(root) === branch, repo.currentBranch(root));
  add('not the default branch', branch !== ctx.config.project.default_branch);
  // Untracked files were never staged, so they are not part of the ship: named, never a failure.
  const changes = (gitinfo.porcelain(root) || []).filter((c) => !c.path.startsWith('.sir/runs/') && !c.path.startsWith('.claude/worktrees/'));
  const dirty = changes.filter((c) => c.status !== '??').map((c) => c.path);
  const untracked = changes.filter((c) => c.status === '??').map((c) => c.path);
  const listed = (files) => `${files.slice(0, 5).join(', ')}${files.length > 5 ? ` and ${files.length - 5} more` : ''}`;
  add('working tree clean (except sir runs and untracked files)', dirty.length === 0, [dirty.length ? listed(dirty) : '', untracked.length ? `untracked, left out: ${listed(untracked)}` : ''].filter(Boolean).join('; '));
  if (sp) {
    for (const t of sp.tasks) {
      add(`${t.id} archived`, fs.existsSync(path.join(ctx.paths.done, `${t.id}.md`)) && !fs.existsSync(path.join(ctx.paths.tasks, `${t.id}.md`)));
      // A task the build integrated (prepare skipped it) is on HEAD by its picked commit, not by its branch's
      // history: checked again here from its run state and git, never from the saved plan's word.
      if (t.branch) {
        const anc = git(root, ['merge-base', '--is-ancestor', t.branch, 'HEAD']).code === 0;
        const landed = anc || integratedOn(root, work.getRunState(ctx, t.id) || {}, t.branch);
        add(`${t.branch} merged`, landed, !anc && landed ? 'integrated by the build: its change is on HEAD as a picked commit' : null);
      }
    }
    if (sp.version) {
      for (const f of sp.versioning.files.filter((x) => !x.error)) {
        const now = readVersion(root, f.file);
        add(`${f.file} = ${sp.version}`, now.version === sp.version, now.version);
      }
      if (sp.versioning.changelog) add(`changelog has ${sp.version}`, fs.readFileSync(path.join(root, sp.versioning.changelog), 'utf8').includes(`## [${sp.version}]`));
    } else {
      // No new version (--no-bump, or scheme none): every version file still holds the version it had.
      const held = sp.held_version !== undefined && sp.held_version !== null ? sp.held_version : sp.versioning.current;
      if (held) {
        for (const f of sp.versioning.files.filter((x) => !x.error)) {
          const now = readVersion(root, f.file);
          add(`${f.file} = ${held} (unchanged)`, now.version === held, now.version || now.error);
        }
      }
    }
    if (sp.versioning.changelog) {
      const cl = fs.readFileSync(path.join(root, sp.versioning.changelog), 'utf8');
      for (const t of sp.tasks) add(`changelog mentions ${t.id}`, cl.includes(t.id));
    }
    const text = fs.readFileSync(ctx.paths.todo, 'utf8');
    for (const t of sp.tasks) add(`todo link for ${t.id} points to done/`, new RegExp(`\`${t.id}\`.*\\(done/${t.id}\\.md\\)`).test(text));
  } else add('ship plan recorded', false, 'run sir ship prepare first');
  return { ok: checks.every((c) => c.ok), checks };
}

// After push + PR: the three "shipped" predicates. Never report success on a partial result.
function shipped(cwd, { branch, prUrl }) {
  const root = repo.mainRoot(cwd) || cwd;
  const local = repo.headCommit(root);
  const ls = git(root, ['ls-remote', 'origin', `refs/heads/${branch}`]);
  const remoteSha = ls.code === 0 && ls.out ? ls.out.split(/\s+/)[0] : null;
  const found = github.findPr(root, branch);
  const prInfo = found.pr;
  const pr = { stderr: found.error || '' };
  const v = verify(cwd, { branch });
  const versionChecks = v.checks.filter((c) => / = /.test(c.name));
  const sp = savedPlan(work.context(cwd), branch);
  let versionDetail = versionChecks.map((c) => `${c.name}:${c.ok}`).join(', ');
  if (!sp) versionDetail = 'no ship plan recorded (run sir ship prepare first)';
  else if (!versionDetail) versionDetail = sp.versioning.scheme === 'none' && !(sp.versioning.files || []).length ? 'versioning off' : 'no readable version files';
  const predicates = [
    { name: 'remote branch head equals local head', ok: !!remoteSha && remoteSha === local, detail: `${(remoteSha || 'none').slice(0, 12)} vs ${local.slice(0, 12)}` },
    { name: 'pull request exists for the branch', ok: !!(prInfo && prInfo.url && prInfo.headRefName === branch && (!prUrl || prInfo.url === prUrl)), detail: prInfo ? `${prInfo.url} (${prInfo.state})` : (pr.stderr || '').trim().slice(0, 200) },
    { name: 'version strings consistent', ok: !!sp && versionChecks.every((c) => c.ok), detail: versionDetail },
  ];
  return { ok: predicates.every((x) => x.ok), predicates, pr: prInfo };
}

// ---------------------------------------------------------------- ready (is the open PR green?)

// Exit codes: 4 the PR cannot be read > 1 not ready (every reason listed) > 3 still running > 0 ready; 2 usage error (bad flags; the CLI's, before gh is called).
// A MERGED PR is done (exit 0, note `merged`); a CLOSED one is not ready (exit 1, reason `closed`).
const FAILED = new Set(['fail', 'cancel']);
const LOG_LINES = 200;
// --wait defaults: poll every READY_INTERVAL_SEC for at most READY_TIMEOUT_SEC. skills/ship/SKILL.md states
// the same numbers (a test keeps them in step). The CLI refuses an interval below READY_MIN_INTERVAL_SEC.
const READY_INTERVAL_SEC = 30;
const READY_TIMEOUT_SEC = 1800;
const READY_MIN_INTERVAL_SEC = 5;
// During --wait, after a readable poll, this many unreadable polls in a row end the wait with exit 4.
const UNREADABLE_POLLS_MAX = 3;
// Only the first this-many failing checks get a log_tail; the rest are named in `notes`.
const LOG_TAIL_MAX_CHECKS = 5;
// CI needs a moment after a push to register its checks: until this many seconds have passed since the
// head commit was pushed or the PR was last updated, "no checks reported" means "not started yet".
const NO_CHECKS_GRACE_SEC = 120;

// Seconds since the latest of: the PR's last update, and the head commit's commit time (a push updates
// the PR). null when gh gave neither.
function quietSec(info) {
  const commits = Array.isArray(info.commits) ? info.commits : [];
  const headCommit = commits.find((c) => c && c.oid === info.headRefOid) || commits[commits.length - 1];
  const times = [info.updatedAt, headCommit && headCommit.committedDate].map((t) => Date.parse(t)).filter(Number.isFinite);
  return times.length ? (Date.now() - Math.max(...times)) / 1000 : null;
}

// The remote branch head, or null when it cannot be read.
function remoteHead(root, branch) {
  if (!branch) return null;
  const ls = git(root, ['ls-remote', 'origin', `refs/heads/${branch}`]);
  return ls.code === 0 && ls.out ? ls.out.split(/\s+/)[0] : null;
}

// One look at the PR: its state, checks and the local HEAD.
function poll(root, pr) {
  const view = github.viewPr(root, pr);
  const info = view.pr;
  if (!info) return { exit: 4, reasons: [{ kind: 'unreadable', detail: view.error }] };
  const local = repo.headCommit(root);
  const { commits, ...shown } = info; // the commit list is only read for timestamps
  if (info.state === 'MERGED') return { exit: 0, info: shown, checks: [], local, reasons: [], notes: ['merged'] };
  if (info.state === 'CLOSED') return { exit: 1, info: shown, checks: [], local, reasons: [{ kind: 'closed', detail: `PR #${pr} is closed without being merged` }], notes: [] };
  const ck = github.prChecks(root, { number: pr, sha: info.headRefOid });
  let checks = ck.checks;
  const notes = [];
  let waitingForChecks = false;
  let ciNone = false;
  if (!Array.isArray(checks)) return { exit: 4, info: shown, reasons: [{ kind: 'unreadable', detail: ck.error }] };
  if (!checks.length) {
    const quiet = quietSec(info);
    if (quiet !== null && quiet < NO_CHECKS_GRACE_SEC) {
      waitingForChecks = true;
      notes.push(`no checks yet: the PR head was pushed or the PR updated ${Math.max(0, Math.round(quiet))} s ago, so CI may not have started; no checks after ${NO_CHECKS_GRACE_SEC} s counts as ready`);
    } else {
      ciNone = true;
      notes.push(`${quiet === null ? 'no checks ran on this PR (gh gave no push or update time)' : `no checks ran on this PR within ${NO_CHECKS_GRACE_SEC} s of its last push or update`}: the project has no CI on PRs, so sir's own checks, which passed before the push, are the gate, and the PR is ready to merge (ci: none)`);
    }
  }
  checks = checks.map((c) => ({ name: c.name, bucket: c.bucket, link: c.link || '' }));
  const reasons = [];
  for (const c of checks) if (FAILED.has(c.bucket)) reasons.push({ kind: 'failing_check', check: c.name, link: c.link, detail: `${c.name} ${c.bucket === 'cancel' ? 'was cancelled' : 'failed'}` });
  if (info.mergeable === 'CONFLICTING' || info.mergeStateStatus === 'DIRTY') reasons.push({ kind: 'conflict', detail: `PR #${pr} has a merge conflict with ${info.baseRefName}` });
  if (info.mergeStateStatus === 'BEHIND') reasons.push({ kind: 'behind', detail: `PR #${pr} is behind ${info.baseRefName}` });
  let headLag = false;
  if (info.headRefOid !== local) {
    // Pushed, but GitHub has not moved the PR head yet: still running, not a mismatch.
    if (remoteHead(root, info.headRefName || repo.currentBranch(root)) === local) {
      headLag = true;
      notes.push(`PR head ${String(info.headRefOid).slice(0, 12)} has not caught up with the pushed local HEAD ${String(local).slice(0, 12)} yet`);
    } else reasons.push({ kind: 'head_mismatch', detail: `PR head ${String(info.headRefOid).slice(0, 12)} differs from local HEAD ${String(local).slice(0, 12)}` });
  }
  const pending = checks.filter((c) => c.bucket === 'pending').map((c) => c.name);
  const running = waitingForChecks || headLag || pending.length > 0 || info.mergeable === 'UNKNOWN';
  return { exit: reasons.length ? 1 : running ? 3 : 0, info: shown, checks, local, reasons, notes, pending, ...(ciNone ? { ci: 'none' } : {}) };
}

// --wait keeps polling while checks are running, and also while a check is pending next to failing ones:
// the pending checks may fail too, and a run's logs are only available once it completes. Any other
// reason (conflict, behind, head mismatch, closed) cannot change by waiting.
function keepWaiting(p) {
  if (p.exit === 3) return true;
  return p.exit === 1 && (p.pending || []).length > 0 && p.reasons.every((x) => x.kind === 'failing_check');
}

// The last n lines of text, trailing whitespace dropped, found by scanning back from the end: the
// whole log is never split into lines.
function tailLines(text, n) {
  let end = text.length;
  while (end > 0 && /\s/.test(text[end - 1])) end--;
  let start = 0;
  let pos = end;
  for (let k = 0; k < n; k++) {
    const i = pos > 0 ? text.lastIndexOf('\n', pos - 1) : -1;
    if (i < 0) { start = 0; break; }
    start = i + 1;
    pos = i;
  }
  const tail = text.slice(start, end);
  return start === 0 ? tail.replace(/^\s+/, '') : tail;
}

// The job (or run) a check's link names: the key logs are fetched (once) by.
function logSource(check) {
  const m = /\/actions\/runs\/(\d+)(?:\/job\/(\d+))?/.exec(check.link || '');
  if (!m) return null;
  return m[2] ? { key: `job:${m[2]}`, job: m[2] } : { key: `run:${m[1]}`, run: m[1] };
}

// Last LOG_LINES lines of one job's (or run's) failed steps. Best effort. The log is not trimmed (a copy of
// the whole log); tailLines drops the surrounding whitespace.
function fetchLogTail(root, src) {
  const r = github.runLog(root, src);
  const tail = r.text ? tailLines(r.text, LOG_LINES) : '';
  if (!tail) return { log_tail: null, log_note: `log could not be fetched: ${r.error || 'empty log'}` };
  return { log_tail: tail };
}

// A log_tail (or log_note) for each failing check: one fetch per distinct job or run id, for at most
// LOG_TAIL_MAX_CHECKS failing checks; the others are named in a note.
function logTails(root, checks, notes) {
  const fetched = new Map();
  const skipped = [];
  let given = 0;
  const out = checks.map((c) => {
    if (!FAILED.has(c.bucket)) return c;
    const src = logSource(c);
    if (!src) return { ...c, log_tail: null, log_note: 'log could not be fetched: the link names no GitHub Actions run' };
    if (given >= LOG_TAIL_MAX_CHECKS) { skipped.push(c.name); return { ...c, log_tail: null, log_note: `log not fetched: only the first ${LOG_TAIL_MAX_CHECKS} failing checks get a log tail` }; }
    given += 1;
    if (!fetched.has(src.key)) fetched.set(src.key, fetchLogTail(root, src));
    return { ...c, ...fetched.get(src.key) };
  });
  if (skipped.length) notes.push(`log tails cover the first ${LOG_TAIL_MAX_CHECKS} failing checks; not fetched for: ${skipped.join(', ')}`);
  return out;
}

// Each failing check compared with the same-named check on the PR's base commit: pre_existing true when it
// failed there too (the PR did not cause it; /sir:ship never repairs it), false when it passed there, null
// when the base had no such finished check or its checks could not be read.
function markPreExisting(root, info, checks, reasons, notes) {
  if (!reasons.some((r) => r.kind === 'failing_check')) return checks;
  const base = info && info.baseRefOid ? github.commitChecks(root, info.baseRefOid) : { checks: null, error: 'the PR gave no base commit' };
  if (!base.checks) notes.push(`failing checks were not compared with the base commit (pre_existing: null): ${base.error}`);
  const verdict = (name) => {
    const b = base.checks && base.checks.find((c) => c.name === name);
    if (!b) return null;
    return FAILED.has(b.bucket) ? true : b.bucket === 'pass' ? false : null;
  };
  for (const r of reasons) if (r.kind === 'failing_check') r.pre_existing = verdict(r.check);
  return checks.map((c) => (FAILED.has(c.bucket) ? { ...c, pre_existing: verdict(c.name) } : c));
}

const sleep = (ms) => { if (ms > 0) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms); };

// With `wait`, an unreadable poll after a readable one is retried at the next interval (a gh blip, a 502,
// a secondary rate limit); the wait ends with exit 4 only when the first poll is unreadable or
// UNREADABLE_POLLS_MAX polls in a row are. At the cap mid-streak, the last readable poll is reported.
function ready(cwd, { pr, wait = false, intervalSec = READY_INTERVAL_SEC, timeoutSec = READY_TIMEOUT_SEC }) {
  const root = repo.mainRoot(cwd) || cwd;
  const deadline = Date.now() + timeoutSec * 1000;
  let polls = 0;
  let p;
  let lastReadable = null;
  let streak = 0;
  let retried = 0;
  let lastError = null;
  for (;;) {
    const cur = poll(root, pr);
    polls += 1;
    if (cur.exit === 4) {
      streak += 1;
      lastError = cur;
      if (!wait || !lastReadable || streak >= UNREADABLE_POLLS_MAX) { p = cur; break; }
      retried += 1;
      p = lastReadable;
    } else {
      streak = 0;
      p = lastReadable = cur;
      if (!wait || !keepWaiting(p)) break;
    }
    const left = deadline - Date.now();
    if (left <= 0) break;
    sleep(Math.min(intervalSec * 1000, left));
  }
  const notes = [...(p.notes || [])];
  if (retried && lastError) notes.push(`${retried} poll(s) could not be read and were retried (last: ${lastError.reasons[0].detail})${streak && p !== lastError ? `; the last ${streak} in a row could not be read, so this is the last readable state` : ''}`);
  if (wait && keepWaiting(p)) notes.push(`checks still running after ${timeoutSec} s${p.pending && p.pending.length ? `: ${p.pending.join(', ')}` : ''}`);
  const checks = p.exit === 4 ? [] : markPreExisting(root, p.info, logTails(root, p.checks || [], notes), p.reasons, notes);
  let threads = [];
  if (p.exit !== 4) {
    const t = github.reviewThreads(root, pr);
    threads = t.threads;
    if (t.error) notes.push(`review threads could not be read: ${t.error}`);
  }
  return {
    ok: p.exit === 0, exit: p.exit, pr: p.info ? p.info.number : Number(pr), url: p.info ? p.info.url : null,
    branch: p.info && p.info.headRefName ? p.info.headRefName : null,
    head: { pr: p.info ? p.info.headRefOid : null, local: p.local || repo.headCommit(root) },
    ...(p.ci ? { ci: p.ci } : {}), checks, reasons: p.reasons, review_threads: threads, notes, polls,
    ...(wait ? { wait: { interval_sec: intervalSec, timeout_sec: timeoutSec } } : {}),
  };
}

// ---------------------------------------------------------------- repair attempts (CI fixes on the PR)

// The last `sir ship ready` result, kept for `ship repair` in .sir/runs/ship/<branch>/ready.json. Only in a
// sir repo (a no-op elsewhere); the branch is the PR's head branch, else the current one.
function recordReady(cwd, result) {
  let ctx;
  try { ctx = work.context(cwd); } catch { return null; }
  const branch = result.branch || repo.currentBranch(repo.mainRoot(cwd) || cwd);
  if (!branch) return null;
  const dir = shipDirOf(ctx, branch);
  fs.mkdirSync(dir, { recursive: true });
  const f = path.join(dir, 'ready.json');
  fs.writeFileSync(f, JSON.stringify({ ...result, saved_at: new Date().toISOString() }, null, 2) + '\n');
  return f;
}

function readJsonl(f) {
  try { return fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)); } catch { return []; }
}

// One CI repair attempt on the ship branch (skills/_shared/repair-loop.md), recorded before the fix is
// made so the count survives an interruption. Refused (ok: false, nothing recorded) unless the last
// `sir ship ready` for this HEAD exited 1 with failing checks only, some of them not pre_existing: true,
// no attempt was recorded for that result yet, and fewer than verify.repair_cap attempts were made.
// With record: false, only reports the attempts so far.
function repair(cwd, { branch, record = true }) {
  const ctx = work.context(cwd);
  const root = repo.mainRoot(cwd) || cwd;
  const cap = Number(ctx.config.verify && ctx.config.verify.repair_cap) || 3;
  const dir = shipDirOf(ctx, branch);
  const log = path.join(dir, 'repairs.jsonl');
  const attempts = readJsonl(log);
  const base = { branch, cap, attempts: attempts.length, remaining: Math.max(0, cap - attempts.length) };
  if (!record) return { ok: true, ...base, history: attempts };
  const refuse = (reason, extra = {}) => ({ ok: false, ...base, reason, ...extra });
  let rd = null;
  try { rd = JSON.parse(fs.readFileSync(path.join(dir, 'ready.json'), 'utf8')); } catch { /* none */ }
  if (!rd) return refuse(`no \`sir ship ready\` result recorded for ${branch}: run sir ship ready --pr <n> --wait first`);
  const reasons = Array.isArray(rd.reasons) ? rd.reasons : [];
  if (rd.exit !== 1 || !reasons.length) return refuse(`the last sir ship ready exited ${rd.exit}: nothing to repair`);
  const other = [...new Set(reasons.filter((r) => r.kind !== 'failing_check').map((r) => r.kind))];
  if (other.length) return refuse(`not a repair trigger: ${other.join(', ')} (stop and report; never rebase, merge the base or force-push)`);
  const head = repo.headCommit(root);
  if (rd.head && rd.head.local && rd.head.local !== head) return refuse(`the last sir ship ready result is for another HEAD (${String(rd.head.local).slice(0, 12)}, now ${String(head).slice(0, 12)}): push, then run sir ship ready again`);
  if (rd.saved_at && attempts.some((a) => a.ready_at === rd.saved_at)) return refuse('an attempt is already recorded for this sir ship ready result: push the fix, then run sir ship ready again');
  const pre = reasons.filter((r) => r.pre_existing === true).map((r) => r.check);
  const fix = reasons.filter((r) => r.pre_existing !== true);
  if (!fix.length) return refuse(`every failing check also fails on the base commit (pre_existing: true), so this PR did not cause it and it is never repaired: ${pre.join(', ')} (stop and report)`, { pre_existing: pre });
  if (attempts.length >= cap) return refuse(`repair cap reached: ${attempts.length}/${cap} attempts (stop and report each failing check)`, { failing: fix.map((r) => r.check) });
  const entry = { attempt: attempts.length + 1, checks: fix.map((r) => r.check), pre_existing: pre, head, ready_at: rd.saved_at || null, at: new Date().toISOString() };
  fs.mkdirSync(dir, { recursive: true });
  fs.appendFileSync(log, `${JSON.stringify(entry)}\n`);
  return {
    ok: true, branch, cap, attempt: entry.attempt, remaining: cap - entry.attempt,
    repair: fix.map((r) => ({ check: r.check, link: r.link || '', pre_existing: r.pre_existing === undefined ? null : r.pre_existing })),
    pre_existing: pre,
  };
}

// Remove merged task worktrees (never forced).
function cleanup(cwd) {
  const root = repo.mainRoot(cwd) || cwd;
  // Inside the sandbox it removes some worktrees and not others (one holding .claude/settings.json), and the
  // half-done result invites a sandbox bypass: refuse before removing anything.
  const alone = require('./readiness').needsOwnCall(root, 'sir ship cleanup');
  if (alone) return alone;
  const removed = [];
  const kept = [];
  const list = git(root, ['worktree', 'list', '--porcelain']).out.split('\n\n');
  for (const block of list) {
    const wt = (/^worktree (.+)$/m.exec(block) || [])[1];
    const br = (/^branch refs\/heads\/(.+)$/m.exec(block) || [])[1];
    // Only this checkout's task worktrees: another feature checkout's (5.26.0) are that build's, still running.
    const realOf = (p) => { try { return fs.realpathSync(p); } catch { return path.resolve(p); } };
    if (!wt || realOf(wt) === realOf(root) || !realOf(wt).startsWith(`${path.join(realOf(root), '.claude', 'worktrees')}${path.sep}`)) continue;
    if (br && git(root, ['merge-base', '--is-ancestor', br, 'HEAD']).code === 0) {
      const r = git(root, ['worktree', 'remove', wt]);
      (r.code === 0 ? removed : kept).push(r.code === 0 ? wt : `${wt} (${r.err})`);
    } else kept.push(`${wt} (not merged)`);
  }
  return { removed, kept };
}

module.exports = { keepWaiting,
  plan, prepare, commit, validPaths, verify, shipped, ready, recordReady, repair, cleanup, bump, readVersion, writeVersion, updateChangelog, tailLines,
  branchReviews, shipDirOf, poll,
  READY_INTERVAL_SEC, READY_TIMEOUT_SEC, READY_MIN_INTERVAL_SEC, LOG_TAIL_MAX_CHECKS,
};
