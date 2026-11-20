'use strict';
// Load, default and validate .sir/config.yaml.
const fs = require('fs');
const path = require('path');
const yaml = require('./yaml');
const schema = require('./schema');
const repo = require('./repo');

const DEFAULTS = {
  version: 1,
  project: { name: null, prefix: null, id_digits: 3, default_branch: 'main' },
  paths: { work: 'work' },
  checks: {},
  versioning: { scheme: 'none', files: [], changelog: null },
  verify: { repair_cap: 3 },
  context: { warn_remaining_pct: 35, critical_remaining_pct: 25, window_tokens: null, fresh_session_tokens: 100000 },
  // /sir:do: quick = a local, short task skips the surveyor and the size check (lib/quick.js; GAPS.md G6).
  do: { quick: true },
  // The code graph (lib/graph.js; GAPS.md G28): sir graph find/file/hot for agents. false = off.
  graph: { enabled: true },
  models: { orchestrate: 'inherit', implement: 'inherit', check: 'inherit' },
  hooks: { checks_on_edit: false, done_gate: true, trace: true },
  // /sir:build: the version bump its ship makes (keep = --no-bump), the lowest finding severity it fixes,
  // what a pre_existing check failure does, how many independent tasks run at once (1 = one at a time), and an
  // optional budget (null = no limit).
  build: { version: 'keep', fix_min: 'medium', on_pre_existing: 'continue', parallel: 3, budget: { max_tool_calls: null, max_tokens: null, max_usd: null } },
  // /sir:yolo: how sir yolo merge merges each green PR.
  yolo: { merge_method: 'merge', parallel: 2 },
};

function isObj(v) { return v && typeof v === 'object' && !Array.isArray(v); }

function merge(base, over) {
  if (!isObj(base) || !isObj(over)) return over === undefined ? base : over;
  const out = { ...base };
  for (const [k, v] of Object.entries(over)) {
    out[k] = isObj(v) && isObj(base[k]) ? merge(base[k], v) : v;
  }
  return out;
}

class ConfigError extends Error {}

// Returns { root, file, raw, config } or null when the repo is not initialized.
// sir state always resolves to the MAIN checkout: code changes live in task worktrees, while
// contracts, the todo index and .sir/ are edited once, in the main tree, and committed by /sir:ship.
function load(cwd, { strict = true } = {}) {
  const main = repo.mainRoot(cwd);
  const root = (main && repo.findSirRoot(main) === main ? main : null) || repo.findSirRoot(cwd);
  if (!root) return null;
  const file = path.join(root, '.sir', 'config.yaml');
  let raw;
  try {
    raw = yaml.parse(fs.readFileSync(file, 'utf8')) || {};
  } catch (e) {
    throw new ConfigError(`${file}: ${e.message}`);
  }
  const errors = schema.check('config', raw);
  if (errors.length && strict) throw new ConfigError(`${file} is invalid:\n  ${errors.join('\n  ')}`);
  const config = merge(DEFAULTS, raw);
  // A check is a command string or { run, resources }: every caller reads config.checks.<name> as the command;
  // the declared resources go in config.check_resources (lib/checks.js normalize, lib/resource-lock.js).
  const { commands, resources } = require('./checks').normalize(config.checks);
  config.checks = commands;
  config.check_resources = resources;
  return { root, file, raw, config, errors };
}

function workDir(loaded) {
  return path.join(loaded.root, loaded.config.paths.work);
}

function get(obj, dotted) {
  return dotted.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
}

module.exports = { DEFAULTS, load, merge, workDir, get, ConfigError };
