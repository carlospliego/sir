'use strict';
// sir is one software plugin (4.0.0 removed the book kit and the kit layer). Shipped code and prose
// must not describe kits or books, and nothing may write .sir/runs/env.json, which only kit plugins read.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { initRepo, hook, cli } = require('./helpers');

const ROOT = path.join(__dirname, '..');
const SHIPPED = ['skills', 'agents', 'hooks', 'lib', 'bin', 'scripts', 'review', 'schemas', 'test'];
const LEFTOVER = /\b(kits?|sir-book|book|chapters?|novel)\b/i;

function walk(d) {
  return fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(d, e.name);
    if (e.isDirectory()) return e.name === 'fixtures' || e.name === 'node_modules' ? [] : walk(p);
    return /\.(js|md|json|ya?ml|sh)$/.test(e.name) ? [p] : [];
  });
}

test('software-only: shipped code, prose and tests do not mention kits or books', () => {
  const self = path.join(__dirname, 'software-only.test.js');
  const hits = [];
  for (const dir of SHIPPED) {
    const abs = path.join(ROOT, dir);
    if (!fs.existsSync(abs)) continue;
    for (const f of walk(abs)) {
      if (f === self) continue;
      fs.readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
        if (LEFTOVER.test(line)) hits.push(`${path.relative(ROOT, f)}:${i + 1}: ${line.trim().slice(0, 120)}`);
      });
    }
  }
  assert.deepEqual(hits, []);
});

test('software-only: init, SessionStart and PreCompact do not write .sir/runs/env.json', () => {
  const dir = initRepo({ 'package.json': '{"name":"x","scripts":{"test":"node -e 0"}}\n' });
  cli(dir, ['init', 'apply', '--json', '{"prefix":"T","name":"x"}']);
  hook('state-spine.js', { cwd: dir, source: 'startup', session_id: 's1' });
  hook('pre-compact.js', { cwd: dir, trigger: 'auto', session_id: 's1' });
  assert.equal(fs.existsSync(path.join(dir, '.sir', 'runs', 'env.json')), false);
  assert.equal(fs.existsSync(path.join(ROOT, 'lib', 'env.js')), false, 'lib/env.js is gone');
});
