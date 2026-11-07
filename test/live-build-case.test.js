'use strict';
// The live case evals-live/hands-off-build/ (npm run e2e:build) costs tokens, so it is never run here.
// What is checked here, without a session: the case is wired the way its graders assume. Its scaffold
// builds a repo with a brief and a local bare origin, its gh stub answers every call sir makes (PR create
// and view, checks, review threads) without reaching GitHub, and each grader matches what a finished build
// leaves behind.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const fm = require('../lib/frontmatter');
const glob = require('../lib/glob');
const { ROOT, tmpdir, git, cli, gitEnv } = require('./helpers');
const { LIVE_CASES } = require('../scripts/pr-check');

const CASE = path.join(ROOT, 'evals-live', 'hands-off-build');
const STUB_BIN = path.join(CASE, 'bin');
const SLUG = 'greet';
const BRANCH = `build/${SLUG}`;
const grader = (name) => fm.split(fs.readFileSync(path.join(CASE, 'graders', `${name}.md`), 'utf8')).data;

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return e.name === '.git' ? [] : walk(p);
    return [p];
  });
}

// scripts/e2e.js's regex grader on a file target: a glob path grades the last matching file.
function gradeFile(cwd, g) {
  const rel = walk(cwd).map((f) => path.relative(cwd, f)).filter((f) => glob.match(g.target.path, f)).sort().pop();
  assert.ok(rel, `no file matches ${g.target.path}`);
  const text = fs.readFileSync(path.join(cwd, rel), 'utf8');
  return new RegExp(g.pattern, `${g.flags || ''}g`).test(text);
}

const stubEnv = () => ({ PATH: `${STUB_BIN}:${process.env.PATH}` });
const gh = (cwd, args) => spawnSync('gh', args, { cwd, encoding: 'utf8', env: { ...gitEnv(), ...stubEnv() } });

test('live case hands-off-build: prompt, npm script, and part of pr-check', () => {
  const p = fm.split(fs.readFileSync(path.join(CASE, 'prompt.md'), 'utf8'));
  assert.equal(p.data.permission_mode, 'auto', 'runs in auto mode with only what sir grants');
  assert.match(p.body, new RegExp(`/sir:build work/briefs/${SLUG}\\.md`));
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  assert.match(pkg.scripts['e2e:build'], /build-eval-scaffolds\.js && node scripts\/e2e\.js hands-off-build$/);
  assert.ok(LIVE_CASES.includes('hands-off-build'), 'npm run pr-check runs it (about $1.40 and 5 minutes, measured 2026-11-07)');
  assert.match(fs.readFileSync(path.join(CASE, 'scaffold.from'), 'utf8'), /^node-repo init\b/);
  const auto = fm.split(fs.readFileSync(path.join(ROOT, 'evals-live', 'hands-off-auto', 'graders', 'no-denials.md'), 'utf8')).data;
  assert.deepEqual(grader('no-denials'), auto, 'no-denials is the same grader as hands-off-auto');
});

test('live case hands-off-build: scaffold, local origin and gh stub carry a build to a green PR the graders see', () => {
  const cwd = tmpdir('sir-live-build-');
  const s = spawnSync('bash', [path.join(CASE, 'scaffold.sh')], { cwd, encoding: 'utf8', env: gitEnv() });
  assert.equal(s.status, 0, s.stderr);

  // A local bare origin that main is pushed to; never github.com.
  const origin = git(cwd, 'remote', 'get-url', 'origin');
  assert.doesNotMatch(origin, /github\.com/);
  assert.ok(path.isAbsolute(origin) && fs.existsSync(origin), origin);
  assert.equal(git(cwd, 'ls-remote', 'origin', 'refs/heads/main').split(/\s+/)[0], git(cwd, 'rev-parse', 'HEAD'));
  assert.equal(git(cwd, 'status', '--porcelain'), '', 'the scaffold leaves a clean tree');
  assert.ok(fs.existsSync(path.join(cwd, 'work', 'briefs', `${SLUG}.md`)));

  // The stub answers only what sir calls, and refuses anything else (it never calls a real gh).
  assert.equal(gh(cwd, ['auth', 'status']).status, 0);
  const other = gh(cwd, ['repo', 'view']);
  assert.notEqual(other.status, 0);
  assert.match(other.stderr, /unsupported/);
  assert.doesNotMatch(fs.readFileSync(path.join(STUB_BIN, 'gh'), 'utf8'), /api\.github\.com|spawnSync\('gh'|exec(File)?Sync\('gh'/);

  // A build branch with a task commit, pushed, then a PR through sir's own CLI.
  assert.equal(cli(cwd, ['build', 'start', SLUG, '--brief', `work/briefs/${SLUG}.md`]).code, 0);
  fs.writeFileSync(path.join(cwd, 'src', 'greet.js'), 'exports.greet = (n) => `Hello, ${n}!`;\n');
  git(cwd, 'add', 'src/greet.js');
  git(cwd, 'commit', '-q', '-m', 'EVAL-001: Add greet');
  git(cwd, 'push', '-q', '-u', 'origin', BRANCH);
  const body = path.join(cwd, '.sir', 'runs', 'input', 'body.md');
  fs.mkdirSync(path.dirname(body), { recursive: true });
  fs.writeFileSync(body, '## Tasks\n- EVAL-001\n\n## Assumptions\n\n- **plan:** Empty name? → **Hello, there!** (a greeting never says "Hello, !")\n');
  const pr = cli(cwd, ['ship', 'pr', '--branch', BRANCH, '--base', 'main', '--title', 'Greet', '--body-file', body], undefined, stubEnv());
  assert.equal(pr.code, 0, pr.stdout + pr.stderr);
  assert.equal(pr.json.created, true);
  assert.match(pr.json.url, /\/pull\/1$/);
  const again = cli(cwd, ['ship', 'pr', '--branch', BRANCH, '--base', 'main', '--title', 'Greet', '--body-file', body], undefined, stubEnv());
  assert.equal(again.json.url, pr.json.url, 'the stub finds the open PR by branch');

  // ship ready sees a green PR whose head is the pushed build branch.
  const ready = cli(cwd, ['ship', 'ready', '--pr', '1'], undefined, stubEnv());
  assert.equal(ready.code, 0, ready.stdout);
  assert.equal(ready.json.head.pr, git(cwd, 'rev-parse', 'HEAD'));
  assert.ok(ready.json.checks.length > 0 && ready.json.checks.every((c) => c.bucket === 'pass'), ready.stdout);
  assert.ok(fs.existsSync(path.join(cwd, '.sir', 'runs', 'ship', 'build__greet', 'ready.json')), 'saved where sir build status reads it');

  // The file graders match what the stub recorded.
  for (const name of ['pr-opened', 'pr-assumptions', 'tasks-committed']) {
    const g = grader(name);
    assert.equal(g.type, 'regex', name);
    assert.equal(g.target.source, 'file', name);
    assert.ok(gradeFile(cwd, g), `${name} matches`);
  }
  // ...and do not match a PR without them.
  fs.writeFileSync(body, '## Tasks\n- none\n');
  git(cwd, 'checkout', '-q', '-b', 'build/other', 'main');
  git(cwd, 'push', '-q', '-u', 'origin', 'build/other');
  assert.equal(cli(cwd, ['ship', 'pr', '--branch', 'build/other', '--base', 'main', '--title', 'Other', '--body-file', body], undefined, stubEnv()).code, 0);
  assert.equal(gradeFile(cwd, grader('pr-assumptions')), false, 'the last PR has no Assumptions section');
  assert.equal(gradeFile(cwd, grader('tasks-committed')), false, 'the last PR has no task commits');
});

test('live case hands-off-build: the build-done grader matches `next: done` in a stream-json tool result, and nothing else', () => {
  const g = grader('build-done');
  assert.equal(g.type, 'regex');
  assert.equal(g.target, 'trace');
  const traced = (next) => JSON.stringify({ type: 'user', message: { content: [{ type: 'tool_result', content: JSON.stringify({ ok: true, slug: SLUG, next, detail: null }, null, 2) + '\n' }] } });
  assert.match(traced('done'), new RegExp(g.pattern));
  for (const n of ['ship', 'ready', 'stopped']) assert.doesNotMatch(traced(n), new RegExp(g.pattern), n);
});
