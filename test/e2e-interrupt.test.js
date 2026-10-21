'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { tmpdir } = require('./helpers');

const SCRIPT = path.join(__dirname, '..', 'scripts', 'e2e-interrupt.js');

// A child that prints, then runs until interrupted; on SIGINT it prints and exits 130.
const CHILD = 'console.log("started"); process.on("SIGINT", () => { require("fs").writeSync(1, "got SIGINT\\n"); process.exit(130); }); setInterval(() => {}, 1000);';

test('interrupts the session once the watched file matches (after the delay); output passes through', () => {
  const d = tmpdir();
  const spec = JSON.stringify({ path: 'loop.json', pattern: '"step": "chapter",\\n  "chapter": 2', delay_seconds: 1, poll_ms: 100 });
  // The file starts unmatched and is written to match by a helper process shortly after start.
  fs.writeFileSync(path.join(d, 'loop.json'), '{\n  "step": "chapter",\n  "chapter": 1\n}\n');
  const writer = `setTimeout(() => require("fs").writeFileSync(${JSON.stringify(path.join(d, 'loop.json'))}, '{\\n  "step": "chapter",\\n  "chapter": 2\\n}\\n'), 400);`;
  const t0 = Date.now();
  const r = spawnSync(process.execPath, [SCRIPT, spec, '--', process.execPath, '-e', writer + CHILD], { cwd: d, encoding: 'utf8', timeout: 15000 });
  const took = Date.now() - t0;
  assert.match(r.stdout, /started/);
  assert.match(r.stdout, /got SIGINT/);
  assert.match(r.stderr, /e2e-interrupt: matched loop\.json/);
  assert.ok(took >= 1300 && took < 10000, `took ${took}ms`);
  assert.equal(r.status, 130);
});

test('a session that ends before the file matches is left alone (its exit code passes through)', () => {
  const d = tmpdir();
  const spec = JSON.stringify({ path: 'loop.json', pattern: 'never', delay_seconds: 0, poll_ms: 50 });
  const r = spawnSync(process.execPath, [SCRIPT, spec, '--', process.execPath, '-e', 'console.log("ok"); process.exit(3)'], { cwd: d, encoding: 'utf8', timeout: 15000 });
  assert.equal(r.stdout.trim(), 'ok');
  assert.equal(r.status, 3);
  assert.doesNotMatch(r.stderr, /matched/);
});

test('a SIGINT sent to the wrapper (the step timeout) reaches the session', () => {
  const d = tmpdir();
  const spec = JSON.stringify({ path: 'loop.json', pattern: 'never', delay_seconds: 0, poll_ms: 50 });
  // spawnSync stops collecting output once its timeout fires, so the session records the signal in a file.
  const child = 'process.on("SIGINT", () => { require("fs").writeFileSync("got-sigint", "y"); process.exit(130); }); setInterval(() => {}, 1000);';
  spawnSync(process.execPath, [SCRIPT, spec, '--', process.execPath, '-e', child], { cwd: d, encoding: 'utf8', timeout: 1500, killSignal: 'SIGINT' });
  const t0 = Date.now();
  while (!fs.existsSync(path.join(d, 'got-sigint')) && Date.now() - t0 < 3000) spawnSync('sleep', ['0.1']);
  assert.ok(fs.existsSync(path.join(d, 'got-sigint')));
});
