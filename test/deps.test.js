'use strict';
// A /sir:yolo run stopped because the main checkout had no node_modules: the fix stage's `npx biome` fetched an
// unrelated package, and fix apply could not run its red-green proof. sir installs the project's dependencies in
// the main checkout itself, with no prompt and no question: checks.setup, or the lockfile's own install command.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const deps = require('../lib/deps');

function checkout(files = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sir-deps-'));
  for (const [f, body] of Object.entries(files)) fs.writeFileSync(path.join(dir, f), body);
  return dir;
}
const ctxFor = (root, checks = {}) => ({ root, runs: path.join(root, '.sir', 'runs'), config: { checks } });

test('deps: the lockfile names the install command', () => {
  const cases = [
    [{ 'package-lock.json': '{}' }, 'npm ci'],
    [{ 'pnpm-lock.yaml': '' }, 'pnpm install --frozen-lockfile'],
    [{ 'yarn.lock': '' }, 'yarn install --frozen-lockfile'],
    [{ 'yarn.lock': '', '.yarnrc.yml': '' }, 'yarn install --immutable'],
    [{ 'bun.lock': '' }, 'bun install --frozen-lockfile'],
  ];
  for (const [files, cmd] of cases) {
    const root = checkout({ 'package.json': '{}', ...files });
    assert.equal(deps.plan(ctxFor(root)).command, cmd, JSON.stringify(files));
  }
  assert.equal(deps.plan(ctxFor(checkout({ 'package.json': '{}', 'package-lock.json': '{}' }), { setup: 'make deps' })).command, 'make deps');
  // checks.setup with {task} is for task worktrees; the main checkout falls back to the lockfile.
  assert.equal(deps.plan(ctxFor(checkout({ 'package.json': '{}', 'package-lock.json': '{}' }), { setup: 'x {task}' })).command, 'npm ci');
  assert.equal(deps.plan(ctxFor(checkout({}))).command, null, 'no project yet (before a scaffold): nothing to install');
});

test('deps: a checkout without node_modules is installed once, and again only when the lockfile changes', () => {
  const root = checkout({ 'package.json': '{}', 'package-lock.json': '{"v":1}' });
  const setup = 'mkdir -p node_modules && echo x >> node_modules/count';
  const ctx = ctxFor(root, { setup });
  const first = deps.ensure(ctx);
  assert.equal(first.ran, true);
  assert.equal(first.result, 'pass');
  assert.equal(deps.ensure(ctx).ran, false, 'unchanged lockfile: no second install');
  fs.writeFileSync(path.join(root, 'package-lock.json'), '{"v":2}');
  assert.equal(deps.ensure(ctx).ran, true, 'the lockfile changed: install again');
  assert.equal(fs.readFileSync(path.join(root, 'node_modules', 'count'), 'utf8').trim().split('\n').length, 2);
});

test('deps: a node_modules sir did not install is left alone', () => {
  const root = checkout({ 'package.json': '{}', 'package-lock.json': '{}' });
  fs.mkdirSync(path.join(root, 'node_modules'));
  const r = deps.ensure(ctxFor(root, { setup: 'touch ran' }));
  assert.equal(r.ran, false);
  assert.ok(!fs.existsSync(path.join(root, 'ran')));
});

test('deps: a failed install is reported, not thrown, and is tried again next time', () => {
  const root = checkout({ 'package.json': '{}', 'package-lock.json': '{}' });
  const ctx = ctxFor(root, { setup: 'exit 3' });
  const r = deps.ensure(ctx);
  assert.equal(r.ran, true);
  assert.equal(r.result, 'fail');
  assert.ok(r.log && fs.existsSync(r.log));
  assert.equal(deps.ensure(ctx).ran, true);
});

test('deps: yolo stage installs before it starts the stage session', () => {
  const order = [];
  const { stage } = require('../lib/yolo-stage');
  const r = stage('/x', 'i', {
    session: 'c',
    deps: {
      status: () => ({ ok: true, next: 'build', actions: [{ kind: 'build', slug: 's', brief: 'b', started: false }] }), checkout: () => '/x',
      handTo: () => ({ ok: true }), handBack: () => {}, stop: () => {}, traced: () => true, log: () => {}, uuid: () => 'u', retry: () => 0,
      ensureDeps: () => { order.push('deps'); return { ran: true, result: 'pass', command: 'npm ci' }; },
      spawn: () => { order.push('spawn'); return { exit: 0 }; },
    },
  });
  assert.deepEqual(order, ['deps', 'spawn']);
  assert.equal(r.ok, true);
  assert.equal(r.deps.command, 'npm ci');
});
