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

// The lockfile's own install, for sir to run in the main checkout before stages need the tools (lib/deps.js).
const INSTALLS = [
  ['package-lock.json', () => 'npm ci'],
  ['npm-shrinkwrap.json', () => 'npm ci'],
  ['pnpm-lock.yaml', () => 'pnpm install --frozen-lockfile'],
  ['yarn.lock', (root) => (fs.existsSync(path.join(root, '.yarnrc.yml')) ? 'yarn install --immutable' : 'yarn install --frozen-lockfile')],
  ['bun.lock', () => 'bun install --frozen-lockfile'],
  ['bun.lockb', () => 'bun install --frozen-lockfile'],
  ['uv.lock', () => 'uv sync --frozen'],
];
const INSTALL_LOCKS = INSTALLS.map(([f]) => f);
function lockInstall(root) {
  const hit = INSTALLS.find(([f]) => fs.existsSync(path.join(root, f)));
  return hit ? { lock: hit[0], command: hit[1](root) } : null;
}
// Whether the checkout has an installed dependency directory (node_modules, a local venv).
function depsPresent(root) { return DEP_DIRS.some((d) => fs.existsSync(path.join(root, d))); }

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
function sandboxNeeds(root, { platform = process.platform, checks = {} } = {}) {
  const py = read(root, 'pyproject.toml') || '';
  const uv = exists(root, 'uv.lock') || /^\[tool\.uv[\].]/m.test(py) || Object.values(checks || {}).some((c) => /(^|\s)uv\s+run\b/.test(String(c || '')));
  if (!uv) return { allowWrite: [], allowMachLookup: [] };
  return { allowWrite: ['~/.cache/uv'], allowMachLookup: platform === 'darwin' ? ['com.apple.SystemConfiguration.configd'] : [] };
}

// A task-runner target named like a CI run (`make ci`, `make ci-local`, `npm run ci:linux`): such targets test a
// committed revision, so an acceptance criterion that runs one cannot pass before the task commits (lib/task.js
// lint). A clean install (`npm ci`) is not one. Returns the matched text, or null.
const COMMIT_TARGET = /\b(?:make\s+(?:-\S+\s+)*|(?:npm|pnpm|bun)\s+run\s+|yarn\s+(?:run\s+)?)ci(?:[-:_][\w-]+)?(?![\w-])|\bci[-_:](?:local|linux)\b/i;
function needsCommitTarget(text) {
  const m = COMMIT_TARGET.exec(String(text || ''));
  return m ? m[0] : null;
}

module.exports = {
  needsCommitTarget, sandboxNeeds, detect, localToolEnv, lockInstall, depsPresent, INSTALL_LOCKS, CHECKS, REVIEW_EXCLUDE, LOCAL_VENVS, DEP_DIRS, TEST_ASSERTION, TEST_DEF, TEST_SKIP };
