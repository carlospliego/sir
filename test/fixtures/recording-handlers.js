'use strict';
// Test-only preload (`node -r <this file> hooks/bin/sir-hook.js <event>`): replaces every hook
// handler module in require.cache with one whose decide(input) writes
// `[recorded <handler>] <input as JSON>` to stderr and returns null, so a spawned dispatcher shows
// exactly which input each handler received. Shared `_`-prefixed helpers are left alone.
const fs = require('fs');
const path = require('path');
const Module = require('module');

const BIN = path.join(__dirname, '..', '..', 'hooks', 'bin');
for (const f of fs.readdirSync(BIN)) {
  if (!f.endsWith('.js') || f === 'sir-hook.js' || f.startsWith('_')) continue;
  const filename = path.join(BIN, f);
  const name = f.replace(/\.js$/, '');
  const m = new Module(filename, module);
  m.filename = filename;
  m.loaded = true;
  m.exports = { decide(input) { process.stderr.write(`[recorded ${name}] ${JSON.stringify(input)}\n`); return null; } };
  require.cache[filename] = m;
}
