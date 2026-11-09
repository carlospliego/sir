'use strict';
// GAPS.md G6: the small-change path. A task is quick when its contract is local and short: its Inputs name
// 1-3 files that exist, its Plan has at most 3 steps and it has at most 4 ACs. An interactive /sir:do then skips
// the surveyor and the size check (the session reads the named files itself); verification is unchanged.
// Computed here, not judged by the model, so a skipped survey is never the model's choice.
const fs = require('fs');
const path = require('path');

const LIMITS = { files: 3, steps: 3, acs: 4 };

// A path (src/a.js) or a bare name of 2+ characters (README.md, .eslintrc.json); the extension holds a letter,
// so "e.g" and "v1.2" are not files.
const FILE = /^(?:\.\/)?(?:(?:[\w@.-]+\/)+[\w@.-]+|[\w@-][\w@.-]+|\.[\w@-][\w@.-]*)\.(?=[A-Za-z0-9]*[A-Za-z])[A-Za-z0-9]{1,8}$/;
// Repo paths named in free text: `src/a.js`, src/a.js:12, (src/a.js), "a.md". A word needs an extension.
function namedFiles(text) {
  const out = new Set();
  for (let w of String(text || '').split(/[\s,;()[\]"'`<>]+/)) {
    w = w.replace(/:\d+(?:-\d+)?$/, '').replace(/[.:]+$/, '');
    if (FILE.test(w) && !/^https?:/.test(w)) out.add(w.replace(/^\.\//, ''));
  }
  return [...out];
}

function planSteps(plan) {
  return String(plan || '').split('\n').filter((l) => /^\s*(\d+[.)]|[-*])\s+/.test(l)).length || 1;
}

function check(ctx, parsed) {
  const reasons = [];
  if (ctx.config.do && ctx.config.do.quick === false) reasons.push('do.quick is false');
  const files = namedFiles(parsed.inputs);
  if (!files.length) reasons.push('no file named in Inputs');
  else if (files.length > LIMITS.files) reasons.push(`${files.length} files named in Inputs (at most ${LIMITS.files})`);
  for (const f of files.slice(0, LIMITS.files + 1)) {
    const abs = path.resolve(ctx.root, f);
    if (path.relative(ctx.root, abs).startsWith('..')) { reasons.push(`outside the repo: ${f}`); continue; }
    let st = null;
    try { st = fs.statSync(abs); } catch { /* missing */ }
    if (!st || !st.isFile()) reasons.push(`not found: ${f}`);
  }
  const steps = planSteps(parsed.plan);
  if (steps > LIMITS.steps) reasons.push(`${steps} plan steps (at most ${LIMITS.steps})`);
  const acs = (parsed.acceptance_criteria || []).length;
  if (acs > LIMITS.acs) reasons.push(`${acs} ACs (at most ${LIMITS.acs})`);
  return { eligible: reasons.length === 0, files, reasons };
}

module.exports = { check, namedFiles, planSteps, LIMITS };
