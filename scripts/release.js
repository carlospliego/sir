#!/usr/bin/env node
'use strict';
// The release gate. Projects that install sir from the marketplace update only when the version in
// .claude-plugin/plugin.json changes, so a version bump is what ships. GitHub cannot require checks on
// this (private, free-plan) repo, so the gate lives here: a release is cut only from a commit that passed
// everything.
//
//   node scripts/release.js check [--no-live]          is HEAD releasable?
//   node scripts/release.js cut <patch|minor|major> [--no-live]   check, bump, date the changelog, open a release PR
//   node scripts/release.js guard <base-ref>          CI: a PR may change the version only on release/v<version>
//
// check: clean tree on main, HEAD == origin/main, every GitHub check run on HEAD succeeded, lint + unit and
// e2e tests + plugin validation pass locally, the live hands-off cases pass (headless sessions; costs
// tokens; --no-live skips them and says so), and [Unreleased] in CHANGELOG.md has entries.
// Exit 0 = releasable, 1 = not, 2 = usage, 3 = a live case was cut short by the usage limit (re-run later).
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const VERSION_FILES = ['.claude-plugin/plugin.json', '.claude-plugin/marketplace.json', 'package.json'];
// The owner runs sir in auto mode; this case runs plan → do there with only what sir's skills grant.
const LIVE_CASES = ['hands-off-auto'];

function bump(version, kind) {
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(version);
  if (!m) throw new Error(`not a semver version: ${version}`);
  const [maj, min, pat] = m.slice(1).map(Number);
  if (kind === 'major') return `${maj + 1}.0.0`;
  if (kind === 'minor') return `${maj}.${min + 1}.0`;
  if (kind === 'patch') return `${maj}.${min}.${pat + 1}`;
  throw new Error(`bump must be patch, minor or major (got ${kind})`);
}

// The [Unreleased] section's entries (empty string when there are none).
function unreleased(changelog) {
  const m = /## \[Unreleased\]\n([\s\S]*?)(?=\n## \[|$)/.exec(changelog);
  return m ? m[1].trim() : '';
}

// Move [Unreleased] entries under a dated version heading, leaving an empty [Unreleased].
function dateChangelog(changelog, version, date) {
  if (!/## \[Unreleased\]\n/.test(changelog)) throw new Error('CHANGELOG.md has no ## [Unreleased] section');
  if (!unreleased(changelog)) throw new Error('[Unreleased] has no entries to release');
  return changelog.replace('## [Unreleased]\n', `## [Unreleased]\n\n## [${version}] — ${date}\n`).replace(/\n{3,}/g, '\n\n');
}

// Replace every "version": "<from>" in a manifest, keeping its formatting.
function setVersion(text, from, to) {
  const re = new RegExp(`("version"\\s*:\\s*")${from.replace(/\./g, '\\.')}(")`, 'g');
  const n = (text.match(re) || []).length;
  if (!n) throw new Error(`no "version": "${from}" found`);
  return text.replace(re, `$1${to}$2`);
}

// GitHub check runs for a commit → { ok, detail }. Every run must be completed and successful.
function judgeCheckRuns(runs) {
  if (!runs.length) return { ok: false, detail: 'no check runs on this commit (CI never ran, or has not started)' };
  const pending = runs.filter((r) => r.status !== 'completed');
  if (pending.length) return { ok: false, detail: `still running: ${pending.map((r) => r.name).join(', ')}` };
  const failed = runs.filter((r) => !['success', 'skipped', 'neutral'].includes(r.conclusion));
  if (failed.length) return { ok: false, detail: `failed: ${failed.map((r) => `${r.name} (${r.conclusion})`).join(', ')}` };
  return { ok: true, detail: `${runs.length} check run(s) passed` };
}

// CI guard for pull requests: the version may change only on the release/v<version> branch `cut` creates,
// so no ordinary PR can ship to installed projects without passing `check`.
function guardVersionChange(baseVersion, headVersion, headRef) {
  if (baseVersion === headVersion) return { ok: true, detail: `version unchanged (${headVersion})` };
  if (headRef === `release/v${headVersion}`) return { ok: true, detail: `release branch for ${headVersion}` };
  return { ok: false, detail: `version ${baseVersion} → ${headVersion} on ${headRef || '(unknown branch)'}; only \`npm run release -- <bump>\` (branch release/v${headVersion}) may change it` };
}

function sh(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, ...opts });
  return { code: r.status, out: `${r.stdout || ''}${r.stderr || ''}`.trim(), stdout: (r.stdout || '').trim() };
}

function check({ live = true, log = console.log } = {}) {
  const results = [];
  const step = (name, fn) => {
    let r;
    try { r = fn(); } catch (e) { r = { ok: false, detail: e.message }; }
    results.push({ name, ...r });
    log(`${r.ok ? '✓' : '✗'} ${name}${r.detail ? `: ${r.detail}` : ''}`);
    return r.ok;
  };
  step('clean working tree', () => { const s = sh('git', ['status', '--porcelain']).stdout; return { ok: !s, detail: s ? s.split('\n').slice(0, 5).join('; ') : '' }; });
  step('on main', () => { const b = sh('git', ['rev-parse', '--abbrev-ref', 'HEAD']).stdout; return { ok: b === 'main', detail: b }; });
  const head = sh('git', ['rev-parse', 'HEAD']).stdout;
  step('HEAD is origin/main', () => {
    const f = sh('git', ['fetch', '-q', 'origin', 'main']);
    if (f.code !== 0) return { ok: false, detail: `fetch failed: ${f.out}` };
    const o = sh('git', ['rev-parse', 'origin/main']).stdout;
    return { ok: o === head, detail: o === head ? head.slice(0, 7) : `local ${head.slice(0, 7)} ≠ origin ${o.slice(0, 7)}` };
  });
  step('CI passed on GitHub for HEAD', () => {
    const r = sh('gh', ['api', `repos/{owner}/{repo}/commits/${head}/check-runs?per_page=100`]);
    if (r.code !== 0) return { ok: false, detail: `gh api failed: ${r.out.slice(0, 200)}` };
    return judgeCheckRuns(JSON.parse(r.stdout).check_runs || []);
  });
  step('changelog has unreleased entries', () => { const u = unreleased(fs.readFileSync(path.join(ROOT, 'CHANGELOG.md'), 'utf8')); return { ok: !!u, detail: u ? `${u.split('\n').filter((l) => l.startsWith('- ')).length} entr(ies)` : '[Unreleased] is empty' }; });
  for (const [name, args] of [['lint', ['run', 'lint']], ['unit + e2e tests', ['test']], ['plugin validation', ['run', 'validate']]]) {
    step(name, () => { const r = sh('npm', args); return { ok: r.code === 0, detail: r.code === 0 ? '' : r.out.split('\n').slice(-8).join(' / ') }; });
  }
  let interrupted = false;
  if (live) {
    step(`live hands-off cases (${LIVE_CASES.join(', ')})`, () => {
      const r = sh(process.execPath, [path.join(ROOT, 'scripts', 'e2e.js'), ...LIVE_CASES, '--parallel', String(LIVE_CASES.length)], { stdio: ['ignore', 'pipe', 'inherit'] });
      if (r.code === 3) interrupted = true;
      return { ok: r.code === 0, detail: r.code === 0 ? 'all passed' : r.code === 3 ? 'cut short by the usage limit; re-run after the reset' : r.stdout.split('\n').filter((l) => /^[✗✓]|^\s+✗/.test(l)).join(' / ').slice(0, 600) };
    });
  } else {
    log('! live hands-off cases skipped (--no-live): this release has not been run end to end by a real session');
  }
  const ok = results.every((r) => r.ok);
  return { ok, interrupted, results, head };
}

function cut(kind, { live }) {
  const c = check({ live });
  if (!c.ok) { console.log('\nNot releasable: fix the ✗ items above first.'); return c.interrupted ? 3 : 1; }
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, '.claude-plugin/plugin.json'), 'utf8'));
  const from = manifest.version;
  const to = bump(from, kind);
  const branch = `release/v${to}`;
  const date = new Date().toISOString().slice(0, 10);
  if (sh('git', ['switch', '-c', branch]).code !== 0) { console.log(`could not create ${branch}`); return 1; }
  for (const f of VERSION_FILES) fs.writeFileSync(path.join(ROOT, f), setVersion(fs.readFileSync(path.join(ROOT, f), 'utf8'), from, to));
  const clPath = path.join(ROOT, 'CHANGELOG.md');
  fs.writeFileSync(clPath, dateChangelog(fs.readFileSync(clPath, 'utf8'), to, date));
  const lint = sh('npm', ['run', 'lint']);
  if (lint.code !== 0) { console.log(`lint failed after the bump:\n${lint.out}`); return 1; }
  const msg = `Release ${to}\n\nGate passed on ${c.head.slice(0, 7)}${live ? ' (live hands-off cases included)' : ' (live cases skipped)'}.`;
  for (const a of [['add', ...VERSION_FILES, 'CHANGELOG.md'], ['commit', '-q', '-m', msg], ['push', '-q', '-u', 'origin', branch]]) {
    const r = sh('git', a);
    if (r.code !== 0) { console.log(`git ${a[0]} failed: ${r.out}`); return 1; }
  }
  const notes = unreleased(fs.readFileSync(clPath, 'utf8').replace(`## [Unreleased]\n\n## [${to}] — ${date}\n`, '## [Unreleased]\n'));
  const pr = sh('gh', ['pr', 'create', '--base', 'main', '--head', branch, '--title', `Release ${to}`, '--body', `Bumps ${from} → ${to}. Projects that install sir pick this up once it is merged.\n\nGate passed on ${c.head.slice(0, 7)}${live ? ', live hands-off cases included' : ', live cases skipped'}.\n\n${notes}`]);
  console.log(pr.code === 0 ? `\nRelease PR: ${pr.stdout}\nMerge it when its CI is green; that merge is what ships ${to}.` : `PR creation failed: ${pr.out}`);
  return pr.code === 0 ? 0 : 1;
}

if (require.main === module) {
  const [cmd, kind] = process.argv.slice(2);
  const live = !process.argv.includes('--no-live');
  if (cmd === 'check') { const c = check({ live }); console.log(c.ok ? '\nReleasable.' : '\nNot releasable.'); process.exit(c.ok ? 0 : c.interrupted ? 3 : 1); }
  if (cmd === 'cut' && kind) process.exit(cut(kind, { live }));
  if (cmd === 'guard' && kind) {
    // release.js guard <base-ref>: compare plugin.json's version at <base-ref> with the working tree's.
    const base = sh('git', ['show', `${kind}:.claude-plugin/plugin.json`]);
    if (base.code !== 0) { console.error(`cannot read plugin.json at ${kind}: ${base.out}`); process.exit(2); }
    const headVersion = JSON.parse(fs.readFileSync(path.join(ROOT, '.claude-plugin/plugin.json'), 'utf8')).version;
    const g = guardVersionChange(JSON.parse(base.stdout).version, headVersion, process.env.GITHUB_HEAD_REF || sh('git', ['rev-parse', '--abbrev-ref', 'HEAD']).stdout);
    console.log(`${g.ok ? '✓' : '✗'} ${g.detail}`);
    process.exit(g.ok ? 0 : 1);
  }
  console.error('usage: release.js check [--no-live] | cut <patch|minor|major> [--no-live] | guard <base-ref>');
  process.exit(2);
}

module.exports = { bump, unreleased, dateChangelog, setVersion, judgeCheckRuns, guardVersionChange, LIVE_CASES };
