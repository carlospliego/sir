'use strict';
// /sir:yolo runs unattended to the end of the initiative. A real run stopped five times before its scaffold had a line of
// code: hosts missing from the sandbox allow list one at a time, npm's cache and Playwright's browser folder unwritable,
// a 192 MiB browser download the sandbox's proxy cuts at 90%, and a settings change the owner had not committed. Probes
// of Claude Code 2.1.329's sandbox showed the allow list protected nothing that mattered: sandboxed code could read
// ~/.ssh and gh's hosts.yml and reach github.com. So a run's sandbox now hides credentials and opens the network, sir
// installs browsers outside it without running project code, yolo commits a stray change instead of stopping, and a
// stopped feature blocks only the features that depend on it.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { initRepo, cli, git, hook, tmpdir } = require('./helpers');
const readiness = require('../lib/readiness');
const policy = require('../lib/policy');
const stack = require('../lib/stack');

function withEnv(env, fn) {
  const saved = {};
  for (const k of Object.keys(env)) { saved[k] = process.env[k]; process.env[k] = env[k]; }
  try { return fn(); } finally { for (const k of Object.keys(env)) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; } }
}
const put = (f, o) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, typeof o === 'string' ? o : JSON.stringify(o)); };
const local = (dir) => JSON.parse(fs.readFileSync(path.join(dir, '.claude', 'settings.local.json'), 'utf8')).sandbox;
const GITHUB_ONLY = { sandbox: { enabled: true, network: { allowedDomains: ['github.com', '*.github.com', '*.githubusercontent.com'] } } };

// ---------------------------------------------------------------- the run's sandbox

test('a run\'s sandbox hides credentials, opens the network and lets the usual caches and localhost work', () => {
  const dir = initRepo();
  put(path.join(dir, '.claude', 'settings.json'), GITHUB_ONLY);
  readiness.sandboxLocal(dir, { write: true, platform: 'darwin' });
  const s = local(dir);
  assert.ok(s.network.allowedDomains.includes('*'), 'every host: nothing to discover one stop at a time');
  assert.equal(s.network.allowLocalBinding, true);
  for (const p of ['~/.ssh', '~/.aws', '~/.config/gh', '~/.netrc', '~/.npmrc', '~/.git-credentials', '~/.docker', '~/.kube', '~/.gnupg']) {
    assert.ok(s.filesystem.denyRead.includes(p), p);
  }
  for (const p of ['~/.npm', '~/Library/Caches/ms-playwright']) assert.ok(s.filesystem.allowWrite.includes(p), p);
  readiness.sandboxLocal(dir, { write: true, platform: 'linux' });
  assert.ok(local(dir).filesystem.allowWrite.includes('~/.cache/ms-playwright'));
  assert.equal(readiness.sandboxLocal(dir, { write: true, platform: 'linux' }).written, false, 'a second run changes nothing');
});

test('a sandbox that reaches only the git host no longer refuses a run: the run settings open it', () => {
  const dir = initRepo({ 'b.md': '# brief\n' });
  put(path.join(dir, '.claude', 'settings.json'), GITHUB_ONLY);
  git(dir, 'add', '-A'); git(dir, 'commit', '-q', '-m', 'sandbox on');
  const r = cli(dir, ['build', 'start', 'scaffold', '--brief', 'b.md'], undefined, { HOME: tmpdir('sir-home-') });
  assert.equal(r.code, 0, r.stdout);
  assert.ok(local(dir).network.allowedDomains.includes('*'));
});

test('credentials in the environment refuse a sandboxed /sir:yolo start, before anything is queued', () => {
  assert.deepEqual(readiness.secretEnv({ GH_TOKEN: 'x', AWS_SECRET_ACCESS_KEY: 'y', PATH: '/bin', NPM_TOKEN: '' }), ['GH_TOKEN', 'AWS_SECRET_ACCESS_KEY']);
  assert.deepEqual(readiness.secretEnv({ ANTHROPIC_API_KEY: 'k', CLAUDE_CODE_OAUTH_TOKEN: 't' }), [], 'Claude Code\'s own login is not refused');
});

// ---------------------------------------------------------------- browsers outside the sandbox

test('sir installs the project\'s Playwright browsers from a clean copy, with install scripts off', () => {
  const dir = initRepo({
    'package.json': JSON.stringify({ devDependencies: { '@playwright/test': '^1.64.0' } }),
    'package-lock.json': JSON.stringify({ lockfileVersion: 3, packages: { 'node_modules/playwright-core': { version: '1.64.1' } } }),
  });
  const calls = [];
  const spawn = (cmd, args, opts) => { calls.push({ cmd, args, cwd: opts && opts.cwd }); return { status: 0, stdout: '', stderr: '' }; };
  const r = stack.playwrightInstall(dir, ['chromium', 'webkit'], { spawn });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.version, '1.64.1');
  const [inst, run] = calls;
  assert.ok(inst.args.includes('--ignore-scripts') && inst.args.includes('playwright-core@1.64.1'), JSON.stringify(inst.args));
  assert.match(inst.args[inst.args.indexOf('--prefix') + 1], /\.sir[/\\]runs[/\\]tools[/\\]playwright-core-1\.64\.1$/);
  assert.match(run.args[0], /\.sir[/\\]runs[/\\]tools[/\\]playwright-core-1\.64\.1[/\\]node_modules[/\\]playwright-core[/\\]cli\.js$/, 'the clean copy runs, never the project\'s');
  assert.deepEqual(run.args.slice(1), ['install', 'chromium', 'webkit']);

  assert.match(stack.playwrightInstall(dir, ['--with-deps'], { spawn }).reason, /browser names/);
  assert.match(stack.playwrightInstall(initRepo(), ['chromium'], { spawn }).reason, /no Playwright version/);
});

test('the gate sends a sandboxed browser install to sir, and sir\'s tools run outside the sandbox', () => {
  const dir = initRepo();
  put(path.join(dir, '.claude', 'settings.json'), { sandbox: { enabled: true } });
  for (const command of ['npx playwright install chromium', 'npx playwright install', 'npm exec playwright install firefox', 'pnpm exec playwright install']) {
    const d = policy.evaluate({ toolName: 'Bash', toolInput: { command }, cwd: dir, sessionId: 's1' });
    assert.equal(d.decision, 'deny', command);
    assert.equal(d.rule, 'sandbox-download');
    assert.match(d.reason, /sir\.js" tools playwright-install/);
  }
  assert.notEqual(policy.evaluate({ toolName: 'Bash', toolInput: { command: 'npx playwright test' }, cwd: dir, sessionId: 's1' }).rule, 'sandbox-download');
  const off = initRepo();
  assert.notEqual(policy.evaluate({ toolName: 'Bash', toolInput: { command: 'npx playwright install' }, cwd: off, sessionId: 's1' }).rule, 'sandbox-download', 'no sandbox, no redirect');
  assert.ok(readiness.SANDBOX_EXCLUDED.includes('node "*/bin/sir.js" tools *'));
});

test('a run is never told to stop for the sandbox', () => {
  const dir = initRepo();
  put(path.join(dir, '.claude', 'settings.json'), { sandbox: { enabled: true } });
  git(dir, 'checkout', '-q', '-b', 'build/feat');
  put(path.join(dir, '.sir/runs/build/feat/state.json'), { slug: 'feat', branch: 'build/feat', started: '2026-01-01T00:00:00.000Z', integrated: [], stopped: null });
  const d = policy.evaluate({ toolName: 'Bash', toolInput: { command: 'npm ci', dangerouslyDisableSandbox: true }, cwd: dir, sessionId: 's1' });
  assert.equal(d.rule, 'sandbox-bypass');
  assert.doesNotMatch(d.reason, /stop the run/);
  // A live run with the sandbox on from its first task set dangerouslyDisableSandbox on git worktree add, read as
  // needing to leave the sandbox; alone it is an excluded command and already runs outside it.
  const doSkill = fs.readFileSync(path.join(__dirname, '..', 'skills/do/SKILL.md'), 'utf8');
  for (const line of doSkill.split('\n').filter((l) => /git worktree add/.test(l) && /sandbox-own-call/.test(l))) assert.match(line, /never set `dangerouslyDisableSandbox`|without `dangerouslyDisableSandbox`/, line.slice(0, 80));
  for (const f of ['skills/build/SKILL.md', 'skills/yolo/SKILL.md']) {
    assert.doesNotMatch(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), /If the sandbox still blocks a step, stop/, f);
  }
});

// ---------------------------------------------------------------- yolo handles what a person used to

const SESSION = 'yolo-u1';
const INIT = 'shop';
const ROADMAP = `# Roadmap

| Phase | Goal | Features | Exit criteria | Depends on |
|---|---|---|---|---|
| 1 | Skeleton | scaffold | checks run | |
| 2 | Catalog | catalog, search | browsable | 1 |
| 3 | Checkout | cart | can buy | 2 |
| 4 | Admin | admin | can edit | 1 |
`;
const GH = path.join(__dirname, 'fixtures', 'gh-merge-stub');
const typed = (args) => ({ type: 'user', isSidechain: false, origin: { kind: 'human' }, message: { role: 'user', content: `<command-message>sir:yolo</command-message>\n<command-name>/sir:yolo</command-name>\n<command-args>${args}</command-args>` } });

function setup() {
  const dir = initRepo({ 'README.md': '# shop\n' });
  put(path.join(dir, 'work/initiatives', INIT, 'roadmap.md'), ROADMAP);
  for (const b of ['scaffold', 'catalog', 'search', 'cart', 'admin']) put(path.join(dir, 'work/briefs', `${b}.md`), `# Brief: ${b}\n`);
  git(dir, 'add', '-A'); git(dir, 'commit', '-q', '-m', 'initiative');
  const origin = path.join(tmpdir(), 'origin.git');
  git(path.dirname(origin), 'init', '-q', '--bare', '-b', 'main', origin);
  git(dir, 'remote', 'add', 'origin', origin);
  git(dir, 'push', '-q', '-u', 'origin', 'main');
  const tx = path.join(tmpdir('sir-yolo-tx-'), 'session.jsonl');
  fs.writeFileSync(tx, JSON.stringify(typed(INIT)) + '\n');
  hook('sir-hook.js', { hook_event_name: 'SessionStart', session_id: SESSION, cwd: dir, source: 'startup', transcript_path: tx });
  const env = { PATH: `${GH}:${process.env.PATH}`, GH_STUB_DIR: tmpdir('sir-gh-stub-'), GH_STUB_ORIGIN: origin };
  return { dir, env };
}
const yolo = (s, args) => cli(s.dir, ['yolo', ...args], undefined, s.env);
const writeBuild = (dir, slug, state) => put(path.join(dir, '.sir/runs/build', slug, 'state.json'), { slug, branch: `build/${slug}`, started: new Date().toISOString(), integrated: [], stopped: null, ...state });
const merged = (dir, slugs) => {
  const f = path.join(dir, '.sir/runs/yolo', INIT, 'state.json');
  const st = JSON.parse(fs.readFileSync(f, 'utf8'));
  for (const s of slugs) st.merged[s] = { pr: 1 };
  st.init = { at: 'x' };
  fs.writeFileSync(f, JSON.stringify(st));
};

test('under /sir:yolo a change the owner left uncommitted is committed on the build branch and recorded, not a stop', () => {
  const s = setup();
  assert.equal(yolo(s, ['start', INIT, '--session', SESSION]).code, 0);
  put(path.join(s.dir, 'README.md'), '# shop, edited by the owner\n');
  const r = cli(s.dir, ['build', 'start', 'scaffold', '--brief', 'work/briefs/scaffold.md', '--session', SESSION], undefined, s.env);
  assert.equal(r.code, 0, r.stdout);
  assert.equal(git(s.dir, 'rev-parse', '--abbrev-ref', 'HEAD'), 'build/scaffold');
  assert.equal(git(s.dir, 'status', '--porcelain', '--', 'README.md'), '', 'committed');
  assert.match(git(s.dir, 'log', '-1', '--format=%s'), /uncommitted changes/i);
  assert.match(fs.readFileSync(path.join(s.dir, 'work/specs/scaffold/assumptions.md'), 'utf8'), /README\.md/);
  // Outside /sir:yolo a person is there to decide: still a refusal.
  const plain = initRepo({ 'b.md': '# b\n' });
  git(plain, 'add', '-A'); git(plain, 'commit', '-q', '-m', 'b');
  put(path.join(plain, 'b.md'), '# changed\n');
  assert.match(cli(plain, ['build', 'start', 'feat', '--brief', 'b.md']).json.reason, /tracked changes outside sir state/);
});

test('a stopped feature blocks only the features that depend on it; the run goes on with the rest', () => {
  const s = setup();
  assert.equal(yolo(s, ['start', INIT, '--session', SESSION]).code, 0);
  merged(s.dir, ['scaffold']);
  writeBuild(s.dir, 'catalog', { stopped: { reason: 'AC 2 failed after the repair cap', stage: 'do' } });
  let st = yolo(s, ['status', INIT]).json;
  assert.equal(st.next, 'build', JSON.stringify(st));
  assert.equal(st.slug, 'search', 'same phase: independent of catalog');
  const by = Object.fromEntries(st.queue.map((q) => [q.slug, q.state]));
  assert.equal(by.catalog, 'stopped');
  assert.equal(by.cart, 'blocked', 'phase 3 depends on phase 2');

  merged(s.dir, ['search']);
  st = yolo(s, ['status', INIT]).json;
  assert.equal(st.slug, 'admin', 'phase 4 depends only on phase 1');
  merged(s.dir, ['admin']);
  st = yolo(s, ['status', INIT]).json;
  assert.equal(st.next, 'stopped');
  assert.match(st.detail, /catalog stopped: AC 2 failed.*cart/);

  // A new feature's branch is cut from the default branch, never from the stopped one's.
  git(s.dir, 'checkout', '-q', '-b', 'build/catalog');
  fs.writeFileSync(path.join(s.dir, 'catalog.txt'), 'half done\n');
  git(s.dir, 'add', '-A'); git(s.dir, 'commit', '-q', '-m', 'catalog wip');
  const f = path.join(s.dir, '.sir/runs/yolo', INIT, 'state.json');
  const state = JSON.parse(fs.readFileSync(f, 'utf8'));
  delete state.merged.search; delete state.merged.admin;
  fs.writeFileSync(f, JSON.stringify(state));
  const r = cli(s.dir, ['build', 'start', 'search', '--brief', 'work/briefs/search.md', '--session', SESSION], undefined, s.env);
  assert.equal(r.code, 0, r.stdout);
  assert.ok(!fs.existsSync(path.join(s.dir, 'catalog.txt')), 'build/search starts at main');
  const marker = JSON.parse(fs.readFileSync(path.join(s.dir, '.sir/runs/yolo-marker.json'), 'utf8'));
  assert.equal(marker.branch, 'build/search', 'the gate lets this build open its PR');
});

test('typing /sir:yolo again resumes every stopped build', () => {
  const s = setup();
  assert.equal(yolo(s, ['start', INIT, '--session', SESSION]).code, 0);
  merged(s.dir, ['scaffold']);
  writeBuild(s.dir, 'catalog', { stopped: { reason: 'a', stage: 'do' } });
  writeBuild(s.dir, 'admin', { stopped: { reason: 'b', stage: 'do' } });
  const r = yolo(s, ['start', INIT, '--session', SESSION]).json;
  assert.ok(r.steps.some((x) => /resumed build catalog/.test(x)) && r.steps.some((x) => /resumed build admin/.test(x)), JSON.stringify(r.steps));
});

test('the start-time credential check is wired into yolo start', () => {
  const s = setup();
  put(path.join(s.dir, '.claude', 'settings.json'), { sandbox: { enabled: true } });
  const y = require('../lib/yolo');
  const r = withEnv({ ...s.env, GH_TOKEN: 'ghp_example' }, () => {
    const real = readiness.insideSandbox;
    readiness.insideSandbox = () => false;
    try { return y.start(s.dir, INIT, { session: SESSION }); } finally { readiness.insideSandbox = real; }
  });
  assert.equal(r.ok, false);
  assert.match(r.reason, /GH_TOKEN/);
  assert.match(r.reason, /gh auth login/);
  assert.equal(fs.existsSync(path.join(s.dir, '.sir/runs/yolo', INIT, 'state.json')), false, 'nothing queued');
});
