#!/usr/bin/env node
'use strict';
// Run an npm script in every plugin under plugins/ that defines it; fail if any fails.
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const script = process.argv[2];
const extra = process.argv.slice(3);
if (!script) { console.error('usage: each.js <npm-script> [args…]'); process.exit(2); }
const root = path.join(__dirname, '..', 'plugins');
let failed = 0;
for (const name of fs.readdirSync(root).sort()) {
  const pkg = path.join(root, name, 'package.json');
  if (!fs.existsSync(pkg)) continue;
  const scripts = JSON.parse(fs.readFileSync(pkg, 'utf8')).scripts || {};
  if (!scripts[script]) continue;
  console.log(`\n== ${name}: npm run ${script}`);
  const r = spawnSync('npm', ['run', '--silent', script, ...(extra.length ? ['--', ...extra] : [])], { cwd: path.join(root, name), stdio: 'inherit' });
  if (r.status !== 0) { failed++; console.error(`== ${name}: ${script} FAILED`); }
}
process.exit(failed ? 1 : 0);
