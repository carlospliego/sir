#!/usr/bin/env node
'use strict';
// sir CLI — deterministic operations that skills call instead of improvising.
// Usage: node "${CLAUDE_PLUGIN_ROOT}/bin/sir.js" <group> <command> [args] [--flags]
// Data commands print JSON on stdout; failures print {"error": "..."} and exit non-zero.

const fs = require('fs');
const path = require('path');

const COMMANDS = {};
function cmd(name, help, fn) { COMMANDS[name] = { help, fn }; }

function parseArgs(argv) {
  const pos = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      if (eq > 0) flags[a.slice(2, eq)] = a.slice(eq + 1);
      else if (i + 1 < argv.length && !argv[i + 1].startsWith('--')) flags[a.slice(2)] = argv[++i];
      else flags[a.slice(2)] = true;
    } else pos.push(a);
  }
  return { pos, flags };
}

function readInput(flags) {
  const src = flags.json;
  if (src === undefined) return null;
  const isFile = typeof src === 'string' && src !== '-' && fs.existsSync(src);
  // A path that is not there (not inline JSON) is a missing file, not malformed JSON.
  if (typeof src === 'string' && !isFile && src !== '-' && !/^\s*[[{"]/.test(src) && /(^[./~]|\.json$)/.test(src)) {
    throw new Error(`--json: no such file ${src} (write it with the Write tool first; in a worktree session, write it inside the current worktree, not the main checkout)`);
  }
  const text = src === '-' || src === true ? fs.readFileSync(0, 'utf8') : (isFile ? fs.readFileSync(src, 'utf8') : src);
  try { return JSON.parse(text); } catch (e) { throw new Error(`--json input is not valid JSON: ${e.message}`); }
}

function out(v) { process.stdout.write(typeof v === 'string' ? v + (v.endsWith('\n') ? '' : '\n') : JSON.stringify(v, null, 2) + '\n'); }

function cwdOf(flags) { return path.resolve(flags.cwd || process.cwd()); }

function today() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// Modules register their commands lazily so a broken module only breaks its own group.
const GROUPS = ['init', 'config', 'task', 'spine', 'lessons', 'checks', 'verify', 'receipt', 'git', 'estimate'];
const EXTRA = path.join(__dirname, 'commands');

function loadGroups() {
  const ctx = { cmd, readInput, out, cwdOf, today };
  for (const g of GROUPS) require(path.join(EXTRA, `${g}.js`))(ctx);
  if (fs.existsSync(EXTRA)) {
    for (const f of fs.readdirSync(EXTRA).sort()) {
      const g = f.replace(/\.js$/, '');
      if (f.endsWith('.js') && !GROUPS.includes(g)) require(path.join(EXTRA, f))(ctx);
    }
  }
}

function help() {
  const lines = ['sir — deterministic helpers for the sir plugin', '', 'Commands:'];
  for (const [name, { help: h }] of Object.entries(COMMANDS).sort()) lines.push(`  ${name.padEnd(26)} ${h}`);
  return lines.join('\n');
}

function main(argv) {
  loadGroups();
  const { pos, flags } = parseArgs(argv);
  if (pos.length === 0 || flags.help && pos.length === 0) { out(help()); return 0; }
  let name = pos.slice(0, 2).join(' ');
  let rest = pos.slice(2);
  if (!COMMANDS[name]) { name = pos[0]; rest = pos.slice(1); }
  const c = COMMANDS[name];
  if (!c) { process.stderr.write(`unknown command: ${pos.join(' ')}\n\n${help()}\n`); return 2; }
  try {
    const code = c.fn(rest, flags);
    return typeof code === 'number' ? code : 0;
  } catch (e) {
    out({ error: e.message });
    return 1;
  }
}

if (require.main === module) process.exitCode = main(process.argv.slice(2));

module.exports = { main, parseArgs };
