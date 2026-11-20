'use strict';
// A project run (5.21.1) ran `npx biome format …` in a checkout with no node_modules: npx found no local
// `biome`, fetched the unrelated registry package `biome@0.3.3` and ran it. An earlier stage of the same
// run ran `npx -y node@22.13.0`. The gate denies a package runner that would fetch and run a package
// the project has not installed.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const policy = require('../lib/policy');

function project({ bins = [], pkgs = {} } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sir-regexec-'));
  fs.writeFileSync(path.join(dir, 'package.json'), '{"name":"p","version":"1.0.0"}');
  for (const b of bins) {
    fs.mkdirSync(path.join(dir, 'node_modules', '.bin'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'node_modules', '.bin', b), '');
  }
  for (const [name, version] of Object.entries(pkgs)) {
    fs.mkdirSync(path.join(dir, 'node_modules', name), { recursive: true });
    fs.writeFileSync(path.join(dir, 'node_modules', name, 'package.json'), JSON.stringify({ name, version }));
  }
  fs.mkdirSync(path.join(dir, 'packages', 'core'), { recursive: true });
  return dir;
}
const run = (cwd, command, extra = {}) => policy.evaluate({ toolName: 'Bash', toolInput: { command }, cwd, sessionId: 's', ...extra });
const hits = (r) => new Set(r.findings.flatMap((f) => f.hits || []));

test('registry-exec: npx of a tool the project has not installed is denied, in warn mode too', () => {
  const bare = project();
  for (const c of [
    'npx biome format --write src',
    'npx -y node@22.13.0 --version',
    'npx --yes create-vite@latest app',
    'npm exec biome -- lint .',
    'npm x -- biome lint .',
    'npx -p @biomejs/biome biome lint .',
    'npx --package=@biomejs/biome@1.9.4 biome lint .',
    'pnpm dlx @biomejs/biome lint .',
    'pnpx biome lint .',
    'yarn dlx @biomejs/biome lint .',
    'bunx biome lint .',
    'bun x biome lint .',
    'npx --offline biome lint .',
    'npx github:someone/tool',
    'cd packages/core && npx biome lint .',
    'npm ci; npx biome lint .',
    'sudo npx biome lint .',
    'env CI=1 npx biome lint .',
  ]) {
    const r = run(bare, c);
    assert.equal(r.decision, 'deny', `${c}: ${r.decision} ${r.rule}`);
    assert.equal(r.rule, 'registry-exec', c);
  }
  const r = run(bare, 'npx biome format --write src');
  assert.match(r.reason, /biome/);
  assert.match(r.reason, /checks install/);
});

test('registry-exec: a tool installed in the project runs, from the root or a subdirectory', () => {
  const dir = project({ bins: ['biome', 'tsc'], pkgs: { '@biomejs/biome': '1.9.4', typescript: '5.6.2' } });
  for (const c of [
    'npx biome format --write src',
    'npx tsc --noEmit',
    'npm exec biome -- lint .',
    'npx -p @biomejs/biome biome lint .',
    'npx --package=@biomejs/biome@1.9.4 biome lint .',
    'npx typescript@5.6.2 --version',
    'bunx biome lint .',
    'cd packages/core && npx biome lint .',
    'npx --no biome lint .',
    'npx --no-install whatever',
    'npx ./scripts/tool.js',
    'npx -c "biome lint ."',
    'npm run lint',
    'pnpm exec biome lint .',
  ]) {
    const r = run(dir, c);
    assert.ok(!hits(r).has('registry-exec'), `${c} should not hit registry-exec (${r.rule})`);
  }
});

test('registry-exec: an installed package at a different exact version is fetched, so denied', () => {
  const dir = project({ pkgs: { '@biomejs/biome': '1.9.4' } });
  assert.equal(run(dir, 'npx --package=@biomejs/biome@2.0.0 biome lint .').rule, 'registry-exec');
  assert.equal(run(dir, 'npx -p @biomejs/biome -p eslint biome lint .').rule, 'registry-exec');
});

test('registry-exec: an unscoped name with no local bin is denied even when a scoped package provides it', () => {
  // npx resolves a bare name against node_modules/.bin, then the registry: the scoped package alone does not stop it.
  const dir = project({ pkgs: { '@biomejs/biome': '1.9.4' } });
  assert.equal(run(dir, 'npx biome lint .').rule, 'registry-exec');
});

test('registry-exec: a read-only agent and a yolo session get the same deny', () => {
  const bare = project();
  assert.equal(run(bare, 'npx biome lint .', { agentType: 'sir:ac-verifier' }).decision, 'deny');
  assert.equal(run(bare, 'npx biome lint .', { agentType: 'sir:fix-author' }).decision, 'deny');
});
