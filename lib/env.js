'use strict';
// .sir/runs/env.json: where the core CLI lives, for kit plugins (which cannot see this plugin's
// files). Written at session start, before compaction, and by init. Machine-local, gitignored.
const fs = require('fs');
const path = require('path');

const PLUGIN_ROOT = path.join(__dirname, '..');

function write(root) {
  const file = path.join(root, '.sir', 'runs', 'env.json');
  let version = null;
  try { version = JSON.parse(fs.readFileSync(path.join(PLUGIN_ROOT, '.claude-plugin', 'plugin.json'), 'utf8')).version; } catch { /* unknown */ }
  const env = { sir_cli: path.join(PLUGIN_ROOT, 'bin', 'sir.js'), plugin_root: PLUGIN_ROOT, version };
  try {
    const prev = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null;
    if (!prev || prev.sir_cli !== env.sir_cli || prev.version !== env.version) {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, JSON.stringify(env, null, 2) + '\n');
    }
  } catch { /* never fatal */ }
  return file;
}

// Resolve the sir root for a cwd and write env.json there; null when sir is not initialized.
function writeFor(cwd) {
  let loaded = null;
  try { loaded = require('./config').load(cwd, { strict: false }); } catch { return null; }
  return loaded ? write(loaded.root) : null;
}

module.exports = { write, writeFor, PLUGIN_ROOT };
