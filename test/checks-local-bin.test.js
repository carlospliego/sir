'use strict';
// docs/roadmap.md Phase 2: lib/checks.js ran checks with the inherited env, so a project's virtualenv tools
// (`.venv/bin/<tool>`) were not found unless the session had activated it, and a task worktree never has the
// main checkout's untracked `.venv`. A check now finds the project's own tool directories, in the directory it
// runs in or else in the main checkout, ahead of the inherited PATH.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { initRepo, git, cli } = require('./helpers');

function withTool(dir, rel) {
  const bin = path.join(dir, rel);
  fs.mkdirSync(bin, { recursive: true });
  fs.writeFileSync(path.join(bin, 'sir-local-tool'), '#!/bin/sh\necho "local tool ran; VIRTUAL_ENV=$VIRTUAL_ENV"\n', { mode: 0o755 });
}
function setTest(dir, command) {
  const cfg = path.join(dir, '.sir/config.yaml');
  fs.writeFileSync(cfg, fs.readFileSync(cfg, 'utf8').replace(/test: .*/, `test: "${command}"`));
}

test('checks run: a tool in the project virtualenv is found without activating it', () => {
  const dir = initRepo({});
  withTool(dir, '.venv/bin');
  setTest(dir, 'sir-local-tool');
  const r = cli(dir, ['checks', 'run', 'test']);
  assert.equal(r.json.results[0].result, 'pass', r.stdout);
  assert.match(fs.readFileSync(r.json.results[0].log, 'utf8'), new RegExp(`VIRTUAL_ENV=${path.join(fs.realpathSync(dir), '.venv').replace(/[.]/g, '\\.')}`));
});

test('checks run in a task worktree find the main checkout\'s virtualenv', () => {
  const dir = initRepo({});
  setTest(dir, 'sir-local-tool');
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'init');
  withTool(dir, '.venv/bin');
  const wt = path.join(dir, '.claude', 'worktrees', 'demo-001');
  git(dir, 'worktree', 'add', '-q', '-b', 'wt-demo', wt);
  const r = cli(wt, ['checks', 'run', 'test', '--cwd', wt]);
  assert.equal(r.json.results[0].result, 'pass', r.stdout);
});

test('checks run: without a local tool directory the inherited PATH is unchanged', () => {
  const dir = initRepo({});
  setTest(dir, 'sir-local-tool');
  const r = cli(dir, ['checks', 'run', 'test']);
  assert.equal(r.json.results[0].result, 'fail');
});
