'use strict';
// Idempotent repo scaffolding for /sir:init. Never overwrites an existing file; re-runs fill gaps.
const fs = require('fs');
const path = require('path');
const yaml = require('./yaml');
const schema = require('./schema');
const config = require('./config');

const TEMPLATES = path.join(__dirname, '..', 'templates');
const tpl = (name) => fs.readFileSync(path.join(TEMPLATES, name), 'utf8');
const fill = (text, vars) => text.replace(/\{\{(\w+)\}\}/g, (_, k) => (vars[k] != null ? vars[k] : ''));

// Build a config object from detection + user answers (answers win).
function buildConfig(det, answers = {}) {
  const checks = {};
  const names = [...new Set([...Object.keys(det.checks || {}), ...Object.keys(answers.checks || {})])];
  for (const c of names) {
    const a = answers.checks && c in answers.checks ? answers.checks[c] : (det.checks[c] || {}).command;
    checks[c] = a === '' || a === undefined ? null : a;
  }
  const cfg = {
    version: 1,
    ...(det.kit && det.kit !== 'software' ? { kit: det.kit } : {}),
    project: {
      name: answers.name || det.name,
      prefix: answers.prefix || det.prefix,
      id_digits: answers.id_digits || 3,
      default_branch: answers.default_branch || det.default_branch,
    },
    paths: { work: answers.work || 'work' },
    checks,
    versioning: {
      scheme: (answers.versioning && answers.versioning.scheme) || det.versioning.scheme,
      files: (answers.versioning && answers.versioning.files) || det.versioning.files,
      changelog: answers.versioning && 'changelog' in answers.versioning ? answers.versioning.changelog : det.versioning.changelog,
    },
    verify: { repair_cap: answers.repair_cap != null ? answers.repair_cap : 3 },
  };
  return cfg;
}

function checksBlock(checks) {
  const rows = Object.entries(checks).filter(([, v]) => v).map(([k, v]) => `- ${k}: \`${v}\``);
  return rows.length ? rows.join('\n') + '\n- Run any of them via `/sir:do` (which calls `sir checks run <name>`).' : '- No checks configured yet; add them to `.sir/config.yaml` under `checks:`.';
}

function apply(root, det, answers = {}, kit = null) {
  const created = [];
  const kept = [];
  const updated = [];
  const write = (rel, content) => {
    const p = path.join(root, rel);
    if (fs.existsSync(p)) { kept.push(rel); return false; }
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, content);
    created.push(rel);
    return true;
  };

  const cfgPath = path.join(root, '.sir', 'config.yaml');
  let cfg;
  if (fs.existsSync(cfgPath)) {
    // Gap-fill: keep every existing value, add missing keys from the proposal.
    const existing = yaml.parse(fs.readFileSync(cfgPath, 'utf8')) || {};
    cfg = config.merge(buildConfig(det, answers), existing);
    const before = JSON.stringify(existing);
    if (JSON.stringify(cfg) !== before) {
      const errs = schema.check('config', cfg);
      if (errs.length) throw new Error(`merged config invalid: ${errs.join('; ')}`);
      fs.writeFileSync(cfgPath, header() + yaml.stringify(cfg));
      updated.push('.sir/config.yaml');
    } else kept.push('.sir/config.yaml');
  } else {
    cfg = buildConfig(det, answers);
    const errs = schema.check('config', cfg);
    if (errs.length) throw new Error(`config invalid: ${errs.join('; ')}`);
    write('.sir/config.yaml', header() + yaml.stringify(cfg));
  }

  write('.sir/policy.yaml', tpl('policy.yaml'));
  if (write('.sir/lessons.md', tpl('lessons.md'))) {
    // A new lessons file starts with the kit's seed lessons (reviewed with the kit, like any lesson).
    for (const l of (kit && kit.lessons) || []) require('./lessons').append(path.join(root, '.sir', 'lessons.md'), l.area, l.lesson);
  }
  const work = cfg.paths.work;
  write(`${work}/todo.md`, tpl('todo.md'));
  write(`${work}/tasks/.gitkeep`, '');
  write(`${work}/done/.gitkeep`, '');

  // Kit scaffold: repo path → kit template (null = empty file). Never overwrites.
  for (const [rel, src] of Object.entries((kit && kit.scaffold) || {})) {
    write(rel, src == null ? '' : fill(fs.readFileSync(path.join(kit.dir, src), 'utf8'), { name: cfg.project.name }));
  }

  if (!det.has_claude_md) {
    write('CLAUDE.md', fill(tpl('CLAUDE.md'), {
      name: cfg.project.name, work, default_branch: cfg.project.default_branch, checks: checksBlock(cfg.checks),
    }));
  } else kept.push('CLAUDE.md');

  // .gitignore: make sure machine state stays out of git.
  const gi = path.join(root, '.gitignore');
  const giText = fs.existsSync(gi) ? fs.readFileSync(gi, 'utf8') : '';
  const missing = [];
  if (!/^\/?\.sir\/runs\/?\s*$/m.test(giText)) missing.push('# sir machine state (traces, logs, locks, receipts)', '.sir/runs/');
  if (!/^\/?\.claude\/worktrees\/?\s*$/m.test(giText)) missing.push('# task worktrees created by /sir:do', '.claude/worktrees/');
  if (missing.length) {
    fs.writeFileSync(gi, (giText && !giText.endsWith('\n') ? giText + '\n' : giText) + missing.join('\n') + '\n');
    (giText ? updated : created).push('.gitignore');
  } else kept.push('.gitignore');

  return { created, kept, updated, config: cfg };
}

function header() {
  return '# sir configuration. Edit freely; /sir:init re-runs only fill missing keys.\n# Schema: schemas/config.schema.json in the sir plugin.\n';
}

// On-disk check of every artifact init is responsible for.
function verify(root) {
  const loaded = (() => { try { return config.load(root); } catch (e) { return { error: e.message }; } })();
  const work = loaded && loaded.config ? loaded.config.paths.work : 'work';
  const items = [
    ['.sir/config.yaml valid', !!(loaded && loaded.config && !loaded.error), loaded && loaded.error],
    ['.sir/policy.yaml present', fs.existsSync(path.join(root, '.sir/policy.yaml'))],
    ['.sir/lessons.md present', fs.existsSync(path.join(root, '.sir/lessons.md'))],
    [`${work}/todo.md present`, fs.existsSync(path.join(root, work, 'todo.md'))],
    [`${work}/tasks/ present`, fs.existsSync(path.join(root, work, 'tasks'))],
    [`${work}/done/ present`, fs.existsSync(path.join(root, work, 'done'))],
    ['CLAUDE.md present', fs.existsSync(path.join(root, 'CLAUDE.md')) || fs.existsSync(path.join(root, '.claude/CLAUDE.md'))],
    ['.sir/runs/ gitignored', /^\/?\.sir\/runs\/?\s*$/m.test((() => { try { return fs.readFileSync(path.join(root, '.gitignore'), 'utf8'); } catch { return ''; } })())],
  ];
  try {
    const p = yaml.parse(fs.readFileSync(path.join(root, '.sir/policy.yaml'), 'utf8'));
    const errs = schema.check('policy', p);
    items.push(['.sir/policy.yaml valid', errs.length === 0, errs.join('; ') || undefined]);
  } catch (e) { items.push(['.sir/policy.yaml valid', false, e.message]); }
  const results = items.map(([name, ok, detail]) => ({ name, ok: !!ok, ...(detail ? { detail } : {}) }));
  return { ok: results.every((r) => r.ok), results };
}

module.exports = { buildConfig, apply, verify };
