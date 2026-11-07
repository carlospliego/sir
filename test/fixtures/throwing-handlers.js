'use strict';
// Test-only preload (`node -r <this file> hooks/bin/sir-hook.js <event>`): replaces every hook
// handler module in require.cache with one whose decide() throws Error('boom'), so a spawned
// dispatcher can be driven down its error paths without any switch in shipped code. Shared
// `_`-prefixed helpers (_io.js, _gate-log.js) are not handlers and are left alone.
const fs = require('fs');
const path = require('path');
const Module = require('module');

const BIN = path.join(__dirname, '..', '..', 'hooks', 'bin');
for (const f of fs.readdirSync(BIN)) {
  if (!f.endsWith('.js') || f === 'sir-hook.js' || f.startsWith('_')) continue;
  const filename = path.join(BIN, f);
  const m = new Module(filename, module);
  m.filename = filename;
  m.loaded = true;
  m.exports = { decide() { throw new Error('boom'); } };
  require.cache[filename] = m;
}
