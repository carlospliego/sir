#!/usr/bin/env node
'use strict';
// Runs every *.test.js under test/ with the built-in node:test runner (portable across Node 18+).
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return e.name === 'fixtures' ? [] : walk(p);
    return e.name.endsWith('.test.js') ? [p] : [];
  });
}

const root = path.join(__dirname, '..');
const files = walk(path.join(root, 'test')).sort();
const filter = process.argv[2];
const selected = filter ? files.filter((f) => f.includes(filter)) : files;
const r = spawnSync(process.execPath, ['--test', ...selected], { stdio: 'inherit', cwd: root });
process.exit(r.status === null ? 1 : r.status);
