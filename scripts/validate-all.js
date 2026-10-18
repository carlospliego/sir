#!/usr/bin/env node
'use strict';
// `claude plugin validate --strict` for the marketplace root and for each plugin directory
// (a marketplace-root run does not check the plugins' component files).
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const root = path.join(__dirname, '..');
const targets = ['.'];
for (const p of JSON.parse(fs.readFileSync(path.join(root, '.claude-plugin', 'marketplace.json'), 'utf8')).plugins) targets.push(p.source);
let failed = 0;
for (const t of targets) {
  console.log(`== validate ${t}`);
  const r = spawnSync('claude', ['plugin', 'validate', '--strict', t], { cwd: root, stdio: 'inherit' });
  if (r.status !== 0) failed++;
}
process.exit(failed ? 1 : 0);
