'use strict';
// Task contract model: parse, render, lint and update work/tasks/PFX-NNN.md.
const schema = require('./schema');

const ID_RE = /\b([A-Z][A-Z0-9]{1,9}-\d{2,6})\b/;
const SECTION_KEYS = {
  goal: 'goal',
  inputs: 'inputs',
  constraints: 'constraints',
  plan: 'plan',
  'acceptance criteria': 'acceptance_criteria',
  'depends on': 'depends_on',
  'tests to change': 'tests_to_change',
};
const VERIFIED_RE = /^All criteria verified (\d{4}-\d{2}-\d{2})\.?\s*$/m;

function splitSections(text) {
  const lines = text.split(/\r?\n/);
  const sections = {};
  let h1 = null;
  let current = null;
  lines.forEach((line, i) => {
    const m1 = /^#\s+(.+?)\s*$/.exec(line);
    const m2 = /^##\s+(.+?)\s*$/.exec(line);
    if (m1 && !h1) { h1 = m1[1]; current = null; return; }
    if (m2) {
      const key = SECTION_KEYS[m2[1].toLowerCase()] || `other:${m2[1]}`;
      current = key;
      sections[key] = { start: i + 1, lines: [] };
      return;
    }
    if (current) sections[current].lines.push(line);
  });
  return { h1, sections, lines };
}

function sectionText(sec) {
  if (!sec) return null;
  const t = sec.lines.join('\n').trim();
  return t === '' ? null : t;
}

function parseAcs(sec) {
  const out = [];
  if (!sec) return out;
  let cur = null;
  for (const line of sec.lines) {
    const item = /^[-*]\s+\[( |x|X)\]\s+(.*)$/.exec(line);
    if (item) {
      cur = { index: out.length + 1, text: item[2].trim(), checked: item[1] !== ' ', enumerate: null, after: null };
      out.push(cur);
      continue;
    }
    if (!cur) continue;
    const en = /^\s+[-*]\s+enumerate:\s*`([^`]+)`\s*$/.exec(line);
    if (en) { cur.enumerate = en[1]; continue; }
    // `- after: commit`: the criterion is checked after the task's commit, by its enumerate command (sir task commit).
    const af = /^\s+[-*]\s+after:\s*`?([^`\s]+)`?\s*$/.exec(line);
    if (af) { cur.after = af[1]; continue; }
    if (/^\s+\S/.test(line) && !/^\s+[-*]\s/.test(line)) cur.text += ' ' + line.trim();
    else if (line.trim() === '' || VERIFIED_RE.test(line)) cur = null;
  }
  return out;
}

// "## Tests to change": the existing test files (repo-relative) this task may edit or delete, one list item
// each, the path in backticks or bare. Every other test that exists at the task's base commit is guarded
// (lib/test-guard.js); new test files never need listing.
function parseTestList(sec) {
  if (!sec) return [];
  const out = [];
  for (const line of sec.lines) {
    const m = /^[-*]\s+(?:`([^`]+)`|(\S+))/.exec(line.trim());
    if (m) out.push((m[1] || m[2]).replace(/^\.\//, ''));
  }
  return [...new Set(out)];
}

function parse(text) {
  const { h1, sections } = splitSections(text);
  const head = h1 ? /^([A-Z][A-Z0-9]{1,9}-\d{2,6})\s*(?:—|–|-|:)\s*(.+)$/.exec(h1) : null;
  const deps = sectionText(sections.depends_on);
  const verified = VERIFIED_RE.exec(text);
  return {
    id: head ? head[1] : null,
    title: head ? head[2].trim() : h1,
    goal: sectionText(sections.goal),
    inputs: sectionText(sections.inputs),
    constraints: sectionText(sections.constraints),
    plan: sectionText(sections.plan),
    depends_on: deps ? [...new Set((deps.match(new RegExp(ID_RE.source, 'g')) || []))] : [],
    acceptance_criteria: parseAcs(sections.acceptance_criteria),
    tests_to_change: parseTestList(sections.tests_to_change),
    verified_on: verified ? verified[1] : null,
  };
}

// Words that make an AC unfalsifiable unless paired with something checkable.
const VAGUE = /\b(works?( well| correctly| properly| fine)?|clean(er)?|nice(ly)?|good|better|properly|correctly|as expected|user[- ]friendly|intuitive|robust|appropriate(ly)?|reasonable|fast(er)?|quick(ly)?|efficient(ly)?|seamless(ly)?|easy|simple|improved?|etc\.?)\b/i;
// Words that pair a vague AC with something checkable: observable results and code verbs.
const ANCHOR_WORDS = ['contains?', 'includes?', 'shows?', 'displays?', 'equals?', 'matches', 'exists?', 'no longer', 'is (present|absent|removed|added)', 'at most', 'at least', 'within', 'before', 'after', 'only',
  'returns?', 'exits?', 'fails?', 'passes', 'rejects?', 'raises?', 'throws?', 'logs?', 'prints?', 'status', 'responds?', 'creates?', 'deletes?', 'writes?', 'reads?', 'emits?', 'compiles?', 'builds?'];
const ANCHOR = new RegExp(`\\b(${ANCHOR_WORDS.join('|')})\\b`, 'i');
const ANCHOR_LITERAL = /(`[^`]+`|\d|"[^"]+"|'[^']+'|\/|\.\w{1,5}\b)/;
const PLACEHOLDER = /<[a-z][^>]*>|\bTODO\b|\bTBD\b|\bFIXME\b/;

// Is one criterion (an AC, or a spec requirement) falsifiable? null, or {level: 'error'|'warning', message}.
function criterionIssue(text, { enumerate } = {}) {
  const stripped = text.replace(VAGUE, '').replace(/\b(it|the|a|an|and|is|are|be|should|must|all|code|feature|app|system|everything)\b/gi, '').replace(/[^\w]/g, '');
  if (stripped.length < 4) return { level: 'error', message: `unfalsifiable ("${text}") — say what observable result proves it` };
  if (VAGUE.test(text) && !ANCHOR_LITERAL.test(text) && !ANCHOR.test(text) && !enumerate) {
    return { level: 'warning', message: `may be unfalsifiable ("${text}") — add a command, value, file, or observable behavior` };
  }
  return null;
}

// What needs a committed or clean tree: a criterion naming one cannot pass before the task commits, and the task
// cannot commit before its criteria pass. Such a criterion is marked `- after: commit` with an enumerate command.
// Task-runner targets (`make ci-local`) are stack literals: lib/stack.js needsCommitTarget.
const COMMIT_NEEDS = [
  /\bgit\s+stash\b/,
  /\bgit\s+archive\b/,
  /\bgit\s+diff\b[^`\n]*?--(?:exit-code|quiet)\b/,
  /\bgit\s+status\s+--porcelain\b/,
  /\bclean\s+(?:working\s+|work\s+)?(?:tree|checkout|worktree)\b/i,
  /\b(?:working|work)\s+tree\s+is\s+clean\b/i,
  /\bnothing\s+to\s+commit\b/i,
  /\bcommitted\b/i,
];
// `HEAD` the git ref, not an HTTP HEAD request.
const HEAD_REF = /\bHEAD\b(?![ \t]+(?:requests?|method|verb|calls?)\b)/;
const HTTP_HEAD = /\b(?:HTTP|https?)\s+HEAD\b|\bHEAD\s+\/|\b(?:a|an)\s+HEAD\b/;
function needsCommit(text) {
  const s = String(text || '');
  for (const re of COMMIT_NEEDS) { const m = re.exec(s); if (m) return m[0]; }
  if (HEAD_REF.test(s) && !HTTP_HEAD.test(s)) return 'HEAD';
  return require('./stack').needsCommitTarget(s);
}

function lint(parsed, { expectId } = {}) {
  const errors = [];
  const warnings = [];
  const shaped = {
    ...parsed,
    acceptance_criteria: parsed.acceptance_criteria.map(({ index, text, checked, enumerate, after }) => ({ index, text, checked, enumerate, after: after === 'commit' ? after : null })),
  };
  for (const e of schema.check('task', JSON.parse(JSON.stringify(shaped, (k, v) => (v === undefined ? null : v))))) {
    errors.push(`schema ${e}`);
  }
  if (expectId && parsed.id !== expectId) errors.push(`H1 id "${parsed.id}" does not match expected "${expectId}"`);
  if (parsed.goal && PLACEHOLDER.test(parsed.goal)) errors.push('Goal still contains template placeholders');
  for (const ac of parsed.acceptance_criteria) {
    if (PLACEHOLDER.test(ac.text)) errors.push(`AC${ac.index}: contains template placeholder`);
    const issue = criterionIssue(ac.text, { enumerate: ac.enumerate });
    if (issue && issue.level === 'error') errors.push(`AC${ac.index}: ${issue.message}`);
    else if (issue) warnings.push(`AC${ac.index}: ${issue.message}`);
    if (ac.after && ac.after !== 'commit') errors.push(`AC${ac.index}: unknown "- after: ${ac.after}" (the one marker is "- after: commit")`);
    else if (ac.after === 'commit' && !ac.enumerate) errors.push(`AC${ac.index}: "- after: commit" needs an \`enumerate:\` command: sir runs it in the committed checkout after sir task commit, no agent judges it`);
    else if (!ac.after) {
      const hit = needsCommit(ac.text) || (ac.enumerate && needsCommit(ac.enumerate));
      if (hit) warnings.push(`AC${ac.index}: names something that needs a committed or clean tree ("${hit}"), so it cannot pass before the task commits: mark it \`- after: commit\` with an \`enumerate:\` command (sir runs it after sir task commit), or reword it to hold before the commit`);
    }
  }
  if (parsed.acceptance_criteria.length > 0 && parsed.acceptance_criteria.every((a) => a.checked) && !parsed.verified_on) {
    warnings.push('all ACs are checked but there is no "All criteria verified YYYY-MM-DD." line');
  }
  return { errors, warnings };
}

function render(t) {
  const sec = (name, body) => `## ${name}\n${body && String(body).trim() ? String(body).trim() : '_None._'}\n`;
  const acs = (t.acceptance_criteria || []).map((ac) => {
    const text = typeof ac === 'string' ? ac : ac.text;
    const en = typeof ac === 'object' && ac.enumerate ? `\n  - enumerate: \`${ac.enumerate}\`` : '';
    const af = typeof ac === 'object' && ac.after ? `\n  - after: ${ac.after}` : '';
    return `- [ ] ${text}${en}${af}`;
  }).join('\n');
  const deps = (t.depends_on || []).length ? t.depends_on.join(', ') : null;
  return [
    `# ${t.id} — ${t.title}`,
    '',
    sec('Goal', t.goal),
    sec('Inputs', t.inputs),
    sec('Constraints', t.constraints),
    sec('Plan', t.plan),
    `## Acceptance Criteria\n${acs}\n`,
    sec('Depends on', deps),
    ...((t.tests_to_change || []).length ? [`## Tests to change\n${t.tests_to_change.map((p) => `- \`${p}\``).join('\n')}\n`] : []),
  ].join('\n');
}

// Flip one AC checkbox (1-based index) in the raw markdown.
function setAcChecked(text, index, checked) {
  const { sections, lines } = splitSections(text);
  const sec = sections.acceptance_criteria;
  if (!sec) throw new Error('no "## Acceptance Criteria" section');
  let n = 0;
  for (let i = 0; i < sec.lines.length; i++) {
    const ln = sec.start + i;
    if (/^[-*]\s+\[( |x|X)\]\s+/.test(lines[ln])) {
      n++;
      if (n === index) {
        lines[ln] = lines[ln].replace(/\[( |x|X)\]/, checked ? '[x]' : '[ ]');
        return lines.join('\n');
      }
    }
  }
  throw new Error(`AC${index} not found`);
}

// Insert/replace/remove the verification stamp directly after the AC list.
function setVerified(text, date) {
  let out = text.replace(new RegExp(VERIFIED_RE.source + '\\n?', 'm'), '');
  if (!date) return out;
  const { sections, lines } = splitSections(out);
  const sec = sections.acceptance_criteria;
  if (!sec) throw new Error('no "## Acceptance Criteria" section');
  let last = sec.start - 1;
  sec.lines.forEach((l, i) => { if (l.trim() !== '') last = sec.start + i; });
  lines.splice(last + 1, 0, '', `All criteria verified ${date}.`);
  out = lines.join('\n').replace(/\n{3,}/g, '\n\n');
  return out;
}

// Append one unchecked AC after the last one (before any "All criteria verified" line, which it clears).
function appendAc(text, acText) {
  const { sections, lines } = splitSections(setVerified(text, null));
  const sec = sections.acceptance_criteria;
  if (!sec) throw new Error('no "## Acceptance Criteria" section');
  let last = sec.start - 1;
  let inItem = false;
  sec.lines.forEach((l, i) => {
    if (/^[-*]\s+\[( |x|X)\]\s+/.test(l)) { inItem = true; last = sec.start + i; } else if (inItem && /^\s+\S/.test(l)) last = sec.start + i; else if (l.trim() === '') inItem = false;
  });
  lines.splice(last + 1, 0, `- [ ] ${acText}`);
  return lines.join('\n');
}

// Replace one AC's text (1-based index), unchecked, keeping its enumerate line; its wrapped lines go with it.
function replaceAc(text, index, acText) {
  const { sections, lines } = splitSections(text);
  const sec = sections.acceptance_criteria;
  if (!sec) throw new Error('no "## Acceptance Criteria" section');
  let n = 0;
  for (let i = 0; i < sec.lines.length; i++) {
    const ln = sec.start + i;
    if (!/^[-*]\s+\[( |x|X)\]\s+/.test(lines[ln])) continue;
    if (++n !== index) continue;
    let end = ln + 1;
    while (end < sec.start + sec.lines.length && /^\s+\S/.test(lines[end]) && !/^\s+[-*]\s/.test(lines[end])) end++;
    lines.splice(ln, end - ln, `- [ ] ${String(acText).replace(/\s+/g, ' ').trim()}`);
    return lines.join('\n');
  }
  throw new Error(`AC${index} not found`);
}

module.exports = { needsCommit, criterionIssue, PLACEHOLDER, parse, lint, render, setAcChecked, setVerified, appendAc, replaceAc, ID_RE };
