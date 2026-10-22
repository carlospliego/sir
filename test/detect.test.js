'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { mkRepo } = require('./helpers');
const { detect, slugPrefix } = require('../lib/detect');

const cases = [
  ['node npm', { 'package.json': JSON.stringify({ version: '1.0.0', scripts: { test: 'jest', lint: 'eslint .', build: 'tsc' } }), 'tsconfig.json': '{}' },
    { test: 'npm test', lint: 'npm run lint', build: 'npm run build', typecheck: 'npx tsc --noEmit' }, ['package.json']],
  ['node pnpm', { 'package.json': JSON.stringify({ scripts: { test: 'vitest' } }), 'pnpm-lock.yaml': '' }, { test: 'pnpm test' }, []],
  ['python uv', { 'pyproject.toml': '[project]\nversion = "0.3.1"\n[tool.ruff]\n[tool.mypy]\n[dependency-groups]\ndev=["pytest"]\n', 'uv.lock': '' },
    { test: 'uv run pytest', lint: 'uv run ruff check .', typecheck: 'uv run mypy .', format: 'uv run ruff format --check .' }, ['pyproject.toml']],
  ['rust', { 'Cargo.toml': '[package]\nname="x"\nversion = "0.1.0"\n' }, { test: 'cargo test', format: 'cargo fmt --check' }, ['Cargo.toml']],
  ['go', { 'go.mod': 'module x\n' }, { test: 'go test ./...', lint: 'go vet ./...' }, []],
  ['maven', { 'pom.xml': '<project/>' }, { test: 'mvn -q test' }, ['pom.xml']],
  ['gradle wrapper', { 'build.gradle.kts': '', gradlew: '' }, { test: './gradlew test' }, []],
  ['ruby', { Gemfile: 'gem "rubocop"', 'spec/a_spec.rb': '' }, { test: 'bundle exec rspec', lint: 'bundle exec rubocop' }, []],
  ['dotnet', { 'App.csproj': '<Project/>' }, { test: 'dotnet test' }, []],
  ['makefile wins', { 'go.mod': 'module x\n', Makefile: 'test:\n\tgo test -race ./...\nlint:\n\tgolangci-lint run\n' }, { test: 'make test', lint: 'make lint' }, []],
];

for (const [name, files, expectChecks, versionFiles] of cases) {
  test(`detect: ${name}`, () => {
    const d = detect(mkRepo(files));
    for (const [k, v] of Object.entries(expectChecks)) assert.equal(d.checks[k].command, v, `${name}: ${k}`);
    assert.deepEqual(d.versioning.files, versionFiles);
    assert.equal(d.default_branch, 'main');
    assert.equal(d.is_git, true);
  });
}

test('detect: no manifest proposes nothing and never invents commands', () => {
  const d = detect(mkRepo({ 'README.md': '# hi' }));
  assert.deepEqual(d.stacks, []);
  for (const c of Object.values(d.checks)) assert.equal(c.command, null);
  assert.equal(d.versioning.scheme, 'none');
});

test('detect: Makefile keeps the manifest command as an alternative', () => {
  const d = detect(mkRepo({ 'go.mod': 'module x\n', Makefile: 'test:\n\tgo test ./...\n' }));
  assert.equal(d.checks.test.command, 'make test');
  assert.deepEqual(d.checks.test.alternatives[0], { command: 'go test ./...', source: 'go' });
});

test('slugPrefix', () => {
  assert.equal(slugPrefix('sir'), 'SIR');
  assert.equal(slugPrefix('my-cool-app'), 'MCA');
  assert.equal(slugPrefix('billing'), 'BILL');
  assert.equal(slugPrefix('9lives'), 'T9LI');
  assert.match(slugPrefix('x'), /^[A-Z][A-Z0-9]{1,9}$/);
});

test('repo discovery works without a usable git binary (filesystem fallback)', () => {
  const fs = require('fs');
  const os = require('os');
  const path = require('path');
  const { spawnSync } = require('child_process');
  const dir = mkRepo({ 'package.json': '{}' }, { branch: 'trunk' });
  const sub = path.join(dir, 'src', 'deep');
  fs.mkdirSync(sub, { recursive: true });
  const fakeBin = fs.mkdtempSync(path.join(os.tmpdir(), 'nogit-'));
  fs.writeFileSync(path.join(fakeBin, 'git'), '#!/bin/sh\nexit 1\n', { mode: 0o755 });
  const code = `const r=require(${JSON.stringify(path.join(__dirname, '..', 'lib', 'repo.js'))});console.log(JSON.stringify({root:r.worktreeRoot(process.argv[1]),main:r.mainRoot(process.argv[1]),branch:r.currentBranch(process.argv[1]),def:r.detectDefaultBranch(process.argv[1])}))`;
  const r = spawnSync(process.execPath, ['-e', code, sub], { encoding: 'utf8', env: { ...process.env, PATH: `${fakeBin}:${process.env.PATH}` } });
  const out = JSON.parse(r.stdout);
  assert.deepEqual(out, { root: dir, main: dir, branch: 'trunk', def: 'trunk' });
});
