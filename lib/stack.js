'use strict';
// Stack detection: proposes `checks` commands and versioning files from the stack on disk.
// Called by lib/detect.js. Nothing here is
// authoritative — `/sir:init` shows the proposal and the user confirms.
const fs = require('fs');
const path = require('path');

const CHECKS = ['test', 'lint', 'typecheck', 'build', 'format'];
// Build output, vendored code and lockfiles: never reviewed.
const REVIEW_EXCLUDE = ['**/node_modules/**', '**/dist/**', '**/build/**', '**/out/**', '**/target/**', '**/vendor/**', '**/.venv/**', '**/venv/**', '**/__pycache__/**', '**/coverage/**', '**/package-lock.json', '**/yarn.lock', '**/pnpm-lock.yaml', '**/Cargo.lock', '**/poetry.lock', '**/uv.lock', '**/go.sum'];

// A project's own virtualenv, which a check should use without the session activating it: the first of these
// found in the directory a check runs in, or else in the main checkout (a task worktree never has the main
// checkout's untracked virtualenv). An environment the user activated (VIRTUAL_ENV set) is left alone.
const LOCAL_VENVS = ['.venv', 'venv'];
// Ignored dependency directories a mutated copy links to instead of copying (lib/mutant.js).
const DEP_DIRS = ['node_modules', ...LOCAL_VENVS];
function localToolEnv(dirs, env = process.env) {
  if (env.VIRTUAL_ENV) return {};
  for (const d of dirs) {
    for (const v of LOCAL_VENVS) {
      const root = path.join(d, v);
      if (fs.existsSync(path.join(root, 'bin'))) return { VIRTUAL_ENV: root, PATH: [path.join(root, 'bin'), env.PATH].filter(Boolean).join(path.delimiter) };
    }
  }
  return {};
}

function read(root, f) {
  try { return fs.readFileSync(path.join(root, f), 'utf8'); } catch { return null; }
}
function exists(root, f) { return fs.existsSync(path.join(root, f)); }
function anyExists(root, fs_) { return fs_.some((f) => exists(root, f)); }
function globExt(root, ext) {
  try { return fs.readdirSync(root).some((f) => f.endsWith(ext)); } catch { return false; }
}

function makeTargets(text) {
  if (!text) return new Set();
  const out = new Set();
  for (const m of text.matchAll(/^([A-Za-z][\w-]*)\s*:(?!=)/gm)) out.add(m[1]);
  return out;
}
function justTargets(text) {
  if (!text) return new Set();
  const out = new Set();
  for (const m of text.matchAll(/^@?([A-Za-z][\w-]*)(?:\s+[^:=\n]*)?:(?!=)/gm)) out.add(m[1]);
  return out;
}

function node(root) {
  const text = read(root, 'package.json');
  if (text == null) return null;
  let pkg = {};
  try { pkg = JSON.parse(text); } catch { /* malformed package.json: still a node project */ }
  const scripts = pkg.scripts || {};
  const deps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
  let pm = 'npm';
  if (exists(root, 'pnpm-lock.yaml')) pm = 'pnpm';
  else if (exists(root, 'yarn.lock')) pm = 'yarn';
  else if (anyExists(root, ['bun.lockb', 'bun.lock'])) pm = 'bun';
  const run = (s) => (pm === 'npm' ? `npm run ${s}` : `${pm} run ${s}`);
  const checks = {};
  if (scripts.test && !/no test specified/.test(scripts.test)) checks.test = pm === 'npm' ? 'npm test' : `${pm} test`;
  if (scripts.lint) checks.lint = run('lint');
  else if (deps.eslint) checks.lint = 'npx eslint .';
  else if (deps['@biomejs/biome']) checks.lint = 'npx biome check .';
  for (const s of ['typecheck', 'type-check', 'tsc', 'check-types']) {
    if (scripts[s]) { checks.typecheck = run(s); break; }
  }
  if (!checks.typecheck && exists(root, 'tsconfig.json')) checks.typecheck = 'npx tsc --noEmit';
  if (scripts.build) checks.build = run('build');
  if (scripts['format:check']) checks.format = run('format:check');
  else if (deps.prettier) checks.format = 'npx prettier --check .';
  const version = /^\d+\.\d+\.\d+/.test(pkg.version || '') ? 'package.json' : null;
  return { stack: `node (${pm})`, checks, version_files: version ? [version] : [] };
}

function python(root) {
  const py = read(root, 'pyproject.toml');
  if (py == null && !anyExists(root, ['setup.py', 'setup.cfg', 'requirements.txt'])) return null;
  const text = (py || '') + (read(root, 'requirements.txt') || '') + (read(root, 'requirements-dev.txt') || '');
  let prefix = '';
  if (exists(root, 'uv.lock')) prefix = 'uv run ';
  else if (exists(root, 'poetry.lock')) prefix = 'poetry run ';
  const checks = {};
  if (/pytest/.test(text) || anyExists(root, ['tests', 'test', 'pytest.ini', 'conftest.py'])) checks.test = `${prefix}pytest`;
  if (/ruff/.test(text) || exists(root, 'ruff.toml')) {
    checks.lint = `${prefix}ruff check .`;
    checks.format = `${prefix}ruff format --check .`;
  } else if (/flake8/.test(text)) checks.lint = `${prefix}flake8`;
  if (!checks.format && /black/.test(text)) checks.format = `${prefix}black --check .`;
  if (/mypy/.test(text)) checks.typecheck = `${prefix}mypy .`;
  else if (/pyright/.test(text)) checks.typecheck = `${prefix}pyright`;
  const version = py && /^\s*version\s*=\s*"\d+\.\d+/m.test(py) ? ['pyproject.toml'] : [];
  return { stack: 'python', checks, version_files: version };
}

function rust(root) {
  const t = read(root, 'Cargo.toml');
  if (t == null) return null;
  return {
    stack: 'rust',
    checks: { test: 'cargo test', lint: 'cargo clippy --all-targets -- -D warnings', build: 'cargo build', format: 'cargo fmt --check' },
    version_files: /^\s*version\s*=\s*"\d+\.\d+/m.test(t) ? ['Cargo.toml'] : [],
  };
}

function go(root) {
  if (!exists(root, 'go.mod')) return null;
  const golangci = anyExists(root, ['.golangci.yml', '.golangci.yaml', '.golangci.toml', '.golangci.json']);
  return {
    stack: 'go',
    checks: {
      test: 'go test ./...',
      lint: golangci ? 'golangci-lint run' : 'go vet ./...',
      build: 'go build ./...',
      format: 'test -z "$(gofmt -l .)"',
    },
    version_files: [],
  };
}

function jvm(root) {
  if (exists(root, 'pom.xml')) {
    return { stack: 'java (maven)', checks: { test: 'mvn -q test', build: 'mvn -q -DskipTests package' }, version_files: ['pom.xml'] };
  }
  if (anyExists(root, ['build.gradle', 'build.gradle.kts'])) {
    const g = exists(root, 'gradlew') ? './gradlew' : 'gradle';
    return { stack: 'jvm (gradle)', checks: { test: `${g} test`, build: `${g} build -x test`, lint: `${g} check -x test` }, version_files: [] };
  }
  return null;
}

function ruby(root) {
  const t = read(root, 'Gemfile');
  if (t == null) return null;
  const checks = { test: exists(root, 'spec') ? 'bundle exec rspec' : 'bundle exec rake test' };
  if (/rubocop/.test(t)) checks.lint = 'bundle exec rubocop';
  return { stack: 'ruby', checks, version_files: [] };
}

function dotnet(root) {
  if (!globExt(root, '.csproj') && !globExt(root, '.sln') && !globExt(root, '.fsproj')) return null;
  return {
    stack: '.net',
    checks: { test: 'dotnet test', build: 'dotnet build', format: 'dotnet format --verify-no-changes' },
    version_files: [],
  };
}

function elixir(root) {
  if (!exists(root, 'mix.exs')) return null;
  return { stack: 'elixir', checks: { test: 'mix test', build: 'mix compile --warnings-as-errors', format: 'mix format --check-formatted' }, version_files: ['mix.exs'] };
}

function php(root) {
  const t = read(root, 'composer.json');
  if (t == null) return null;
  let scripts = {};
  try { scripts = JSON.parse(t).scripts || {}; } catch { /* ignore */ }
  const checks = { test: scripts.test ? 'composer test' : 'vendor/bin/phpunit' };
  if (scripts.lint) checks.lint = 'composer lint';
  return { stack: 'php', checks, version_files: [] };
}

const DETECTORS = [node, python, rust, go, jvm, ruby, dotnet, elixir, php];

function detect(root) {
  const stacks = DETECTORS.map((d) => d(root)).filter(Boolean);
  const proposal = {};
  for (const c of CHECKS) proposal[c] = { command: null, source: null, alternatives: [] };
  for (const s of stacks) {
    for (const [c, cmd] of Object.entries(s.checks)) {
      if (!proposal[c].command) Object.assign(proposal[c], { command: cmd, source: s.stack });
      else if (proposal[c].command !== cmd) proposal[c].alternatives.push({ command: cmd, source: s.stack });
    }
  }
  // Task runners: if the repo defines an explicit target, it is usually the team's canonical entry point.
  const make = makeTargets(read(root, 'Makefile'));
  const just = justTargets(read(root, 'justfile') || read(root, 'Justfile'));
  for (const c of CHECKS) {
    const runner = just.has(c) ? `just ${c}` : make.has(c) ? `make ${c}` : null;
    if (!runner) continue;
    if (proposal[c].command && proposal[c].command !== runner) proposal[c].alternatives.unshift({ command: proposal[c].command, source: proposal[c].source });
    proposal[c].command = runner;
    proposal[c].source = just.has(c) ? 'justfile' : 'Makefile';
  }
  const versionFiles = [...new Set(stacks.flatMap((s) => s.version_files))];
  return {
    stacks: stacks.map((s) => s.stack),
    checks: proposal,
    versioning: {
      scheme: versionFiles.length ? 'semver' : 'none',
      files: versionFiles,
      changelog: exists(root, 'CHANGELOG.md') ? 'CHANGELOG.md' : null,
    },
  };
}

// Test-file lines across stacks, for the existing-test guard (lib/test-guard.js): an assertion, a test
// definition (or a fixture or parametrization it runs under), and a marker that skips a test.
const TEST_ASSERTION = /\bassert|\bexpect\s*\(|\bpytest\.(raises|fail|warns|approx)\b|\.should\b|\bt\.(Error|Errorf|Fatal|Fatalf|Fail|FailNow)\b|\brequire\.\w+\(|XCTAssert|\bverify\s*\(/i;
const TEST_DEF = /^\s*(async\s+)?def\s+test|^\s*class\s+Test|\b(it|test|describe|context|specify)(\.\w+)?\s*\(\s*['"`]|^\s*func\s+Test\w*\s*\(|@Test\b|#\[test\]|@pytest\.(fixture|mark\.parametrize)/;
const TEST_SKIP = /@pytest\.mark\.(skip|skipif|xfail)|\bpytest\.(skip|xfail)\s*\(|\b(it|test|describe)\.(skip|todo|only)\b|\bx(it|describe|test)\s*\(|\bt\.Skip(Now|f)?\s*\(|@(Disabled|Ignore)\b|unittest\.skip|#\[ignore\]/;

// What a stack's own tools need inside Claude Code's OS sandbox. uv panics on macOS without the system configuration
// service (measured on 2.1.328: every networked uv command, and uv sync), and keeps its cache under the home directory.
// npm writes its cache under the home directory (EPERM in a real run), and Playwright keeps the browsers it downloads
// there. Both are allowed in every repo: a scaffold not yet written shows no stack, and a run must not stop to find out.
function sandboxNeeds(root, { platform = process.platform, checks = {} } = {}) {
  const allowWrite = [];
  const allowMachLookup = [];
  const py = read(root, 'pyproject.toml') || '';
  const uv = exists(root, 'uv.lock') || /^\[tool\.uv[\].]/m.test(py) || Object.values(checks || {}).some((c) => /(^|\s)uv\s+run\b/.test(String(c || '')));
  if (uv) {
    allowWrite.push('~/.cache/uv');
    if (platform === 'darwin') allowMachLookup.push('com.apple.SystemConfiguration.configd');
  }
  allowWrite.push('~/.npm', platform === 'darwin' ? '~/Library/Caches/ms-playwright' : '~/.cache/ms-playwright');
  return { allowWrite, allowMachLookup };
}

// Where tools keep credentials under the home directory: a run's sandbox denies reading them (lib/readiness.js).
const CREDENTIAL_PATHS = [
  '~/.ssh', '~/.aws', '~/.azure', '~/.config/gcloud', '~/.config/gh', '~/.config/hub', '~/.kube', '~/.docker', '~/.gnupg',
  '~/.password-store', '~/.netrc', '~/.npmrc', '~/.pypirc', '~/.git-credentials', '~/.config/git/credentials',
  '~/.cargo/credentials.toml', '~/.terraform.d/credentials.tfrc.json', '~/.claude/.credentials.json', '~/Library/Keychains',
];

// ---------------------------------------------------------------- browsers, installed outside the sandbox

// The sandbox's network proxy cuts a large download short: Playwright's 192 MiB Chromium failed at 90% every time inside
// it (Claude Code 2.1.329) and downloaded in full outside it. So sir installs browsers outside the sandbox, and never
// with the project's code: it installs playwright-core at the project's exact version into its own folder, with
// install scripts off and from that folder (no project .npmrc), and runs that copy's CLI.
const VERSION_RE = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;
const BROWSER_RE = /^[a-z][a-z0-9-]*$/;

function playwrightVersion(root) {
  try {
    const p = (JSON.parse(read(root, 'package-lock.json') || 'null') || {}).packages || {};
    for (const k of ['node_modules/playwright-core', 'node_modules/playwright', 'node_modules/@playwright/test']) if (p[k] && VERSION_RE.test(p[k].version)) return p[k].version;
  } catch { /* no lockfile */ }
  for (const k of ['playwright-core', 'playwright', '@playwright/test']) {
    try { const v = JSON.parse(read(root, `node_modules/${k}/package.json`)).version; if (VERSION_RE.test(v)) return v; } catch { /* not installed */ }
  }
  try {
    const pkg = JSON.parse(read(root, 'package.json') || '{}');
    const deps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
    for (const k of ['@playwright/test', 'playwright', 'playwright-core']) { const m = /^[=v]?(\S+)$/.exec(String(deps[k] || '')); if (m && VERSION_RE.test(m[1])) return m[1]; }
  } catch { /* no package.json */ }
  return null;
}

function playwrightInstall(cwd, browsers = [], { spawn = require('child_process').spawnSync } = {}) {
  const repo = require('./repo');
  const root = repo.worktreeRoot(cwd) || cwd;
  const list = browsers.length ? browsers.map(String) : ['chromium'];
  const bad = list.find((b) => !BROWSER_RE.test(b));
  if (bad) return { ok: false, reason: `"${bad}" is not a browser: pass browser names only (chromium, firefox, webkit, …); no flags, so nothing installs system packages` };
  const version = playwrightVersion(root);
  if (!version) return { ok: false, reason: 'no Playwright version in this project: install @playwright/test (or playwright) first, so its lockfile pins the version' };
  const prefix = path.join(repo.mainRoot(cwd) || root, '.sir', 'runs', 'tools', `playwright-core-${version}`);
  const cli = path.join(prefix, 'node_modules', 'playwright-core', 'cli.js');
  const tail = (r) => String((r && (r.stderr || r.stdout)) || '').trim().split('\n').slice(-5).join('\n');
  if (!fs.existsSync(cli)) {
    fs.mkdirSync(prefix, { recursive: true });
    if (!fs.existsSync(path.join(prefix, 'package.json'))) fs.writeFileSync(path.join(prefix, 'package.json'), '{"private":true}\n');
    const r = spawn('npm', ['install', '--ignore-scripts', '--no-audit', '--no-fund', '--no-save', '--prefix', prefix, `playwright-core@${version}`], { cwd: prefix, encoding: 'utf8' });
    if (!r || r.status !== 0) return { ok: false, version, reason: `installing playwright-core@${version} failed: ${tail(r) || (r && r.error && r.error.message) || 'no output'}` };
  }
  const r = spawn(process.execPath, [cli, 'install', ...list], { cwd: prefix, encoding: 'utf8' });
  if (!r || r.status !== 0) return { ok: false, version, reason: `playwright install ${list.join(' ')} failed: ${tail(r) || 'no output'}` };
  return { ok: true, version, browsers: list };
}

// Browsers under the macOS sandbox (Claude Code 2.1.329, probed): it refuses a browser registering its own Mach port
// (bootstrap_check_in … Permission denied), and no sandbox setting allows that (allowMachLookup ['*'] changed nothing).
// Only Chromium with --single-process --no-zygote starts; Firefox crashes and WebKit hangs. So Chromium runs inside,
// single-process when SANDBOX_RUNTIME is set (Claude Code sets it in every sandboxed command), and Firefox and WebKit
// test runs leave the sandbox by name: project code with the session's full rights, a trade the owner accepted for them.
const SANDBOX_TEST_OUTSIDE = ['firefox', 'webkit'].flatMap((b) => [`npx playwright test --project=${b}`, `npx playwright test --project=${b} *`]);

function sandboxHint(output, { platform = process.platform, env = process.env } = {}) {
  if (platform !== 'darwin' || !env.SANDBOX_RUNTIME) return null;
  const o = String(output || '');
  const chromium = /bootstrap_check_in[^\n]*Permission denied|chromium[^\n]*(Target page, context or browser has been closed|Target crashed)/i.test(o) || (/Target page, context or browser has been closed/.test(o) && /chrom/i.test(o));
  const other = /(firefox|webkit)[^\n]*(Target crashed|Target page, context or browser has been closed|timeout|Timeout)/i.test(o);
  if (!chromium && !other) return null;
  const outside = 'Firefox and WebKit cannot run inside the macOS sandbox at all: keep their Playwright projects out of the sandboxed run (skip them when SANDBOX_RUNTIME is set) and run them with `npx playwright test --project=firefox` or `npx playwright test --project=webkit` as their own Bash call, which runs outside the sandbox.';
  return chromium
    ? `The macOS sandbox blocks Chromium's multi-process mode (bootstrap_check_in is refused, and no sandbox setting allows it). In playwright.config, when process.env.SANDBOX_RUNTIME is set, launch Chromium with args ['--single-process', '--no-zygote'] (use: { launchOptions: { args } }); it then runs inside the sandbox. ${outside}`
    : outside;
}

// Whether the browsers an install names are already in Playwright's cache, for the project's Playwright version: then
// `npx playwright install` downloads nothing and exits 0 inside the sandbox (a project's criterion may name it).
// Names as playwright-core/browsers.json lists them; chromium also brings its headless shell and ffmpeg; none means the
// default set. A browser's folder is <name with _ for ->-<revision>, finished when INSTALLATION_COMPLETE is in it.
function browsersInstalled(root, list = [], { platform = process.platform, env = process.env } = {}) {
  let spec = null;
  for (const f of ['node_modules/playwright-core/browsers.json', 'node_modules/playwright/node_modules/playwright-core/browsers.json']) {
    try { spec = JSON.parse(read(root, f)); break; } catch { /* not here */ }
  }
  if (!spec || !Array.isArray(spec.browsers)) return false;
  const home = env.HOME || require('os').homedir();
  const cache = env.PLAYWRIGHT_BROWSERS_PATH || (platform === 'darwin' ? path.join(home, 'Library', 'Caches', 'ms-playwright') : path.join(home, '.cache', 'ms-playwright'));
  const want = list.length
    ? spec.browsers.filter((b) => list.includes(b.name) || (list.includes('chromium') && ['chromium-headless-shell', 'ffmpeg'].includes(b.name)))
    : spec.browsers.filter((b) => b.installByDefault);
  if (!want.length) return false;
  return want.every((b) => fs.existsSync(path.join(cache, `${b.name.replace(/-/g, '_')}-${b.revision}`, 'INSTALLATION_COMPLETE')));
}

// `npx playwright install …` and its kin, for the gate: inside the sandbox it fails partway (see above). The browser
// names, or null when the segment is not a browser install.
function browserInstall(seg) {
  const a = (seg && seg.argv) || [];
  const runner = String(a[0] || '').split('/').pop();
  let i = a.findIndex((w) => /^(@playwright\/test|playwright)(@[\w.^~-]+)?$/.test(String(w).split('/').pop()));
  if (i < 0 || a[i + 1] !== 'install') return null;
  if (i > 0 && !['npx', 'bunx', 'pnpm', 'yarn', 'npm'].includes(runner)) return null;
  return a.slice(i + 2).filter((w) => BROWSER_RE.test(w));
}

function usesPlaywright(root) {
  let pkg;
  try { pkg = JSON.parse(read(root, 'package.json') || '{}'); } catch { return false; }
  const deps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
  return ['playwright', '@playwright/test'].some((d) => d in deps);
}

// Hosts a stack's tools download from, beyond its package registry: Playwright fetches its browsers from its CDN
// (cdn.playwright.dev refused with 403 in a real run). For the committed allow list (sir policy suggest-settings).
function sandboxDomains(root) {
  return usesPlaywright(root) ? ['cdn.playwright.dev'] : [];
}

module.exports = {
  sandboxNeeds, sandboxDomains, CREDENTIAL_PATHS, SANDBOX_TEST_OUTSIDE, sandboxHint, browsersInstalled, playwrightInstall, playwrightVersion, browserInstall, detect, localToolEnv, CHECKS, REVIEW_EXCLUDE, LOCAL_VENVS, DEP_DIRS, TEST_ASSERTION, TEST_DEF, TEST_SKIP };
