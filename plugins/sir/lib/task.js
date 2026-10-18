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
      cur = { index: out.length + 1, text: item[2].trim(), checked: item[1] !== ' ', enumerate: null };
      out.push(cur);
      continue;
    }
    if (!cur) continue;
    const en = /^\s+[-*]\s+enumerate:\s*`([^`]+)`\s*$/.exec(line);
    if (en) { cur.enumerate = en[1]; continue; }
    if (/^\s+\S/.test(line) && !/^\s+[-*]\s/.test(line)) cur.text += ' ' + line.trim();
    else if (line.trim() === '' || VERIFIED_RE.test(line)) cur = null;
  }
  return out;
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
    verified_on: verified ? verified[1] : null,
  };
}

// Words that make an AC unfalsifiable unless paired with something checkable.
const VAGUE = /\b(works?( well| correctly| properly| fine)?|clean(er)?|nice(ly)?|good|better|properly|correctly|as expected|user[- ]friendly|intuitive|robust|appropriate(ly)?|reasonable|fast(er)?|quick(ly)?|efficient(ly)?|seamless(ly)?|easy|simple|improved?|etc\.?)\b/i;
// Domain-neutral anchors; the active kit adds its own (code verbs, story verbs, …) via `vocabulary.anchors`.
const ANCHOR_WORDS = ['contains?', 'includes?', 'shows?', 'displays?', 'equals?', 'matches', 'exists?', 'no longer', 'is (present|absent|removed|added)', 'at most', 'at least', 'within', 'before', 'after', 'only'];
const ANCHOR_LITERAL = /(`[^`]+`|\d|"[^"]+"|'[^']+'|\/|\.\w{1,5}\b)/;
const anchorCache = new Map();
function anchorFor(vocabulary) {
  const extra = (vocabulary && vocabulary.anchors) || [];
  const key = extra.join('|');
  if (!anchorCache.has(key)) anchorCache.set(key, new RegExp(`\\b(${[...ANCHOR_WORDS, ...extra].join('|')})\\b`, 'i'));
  return anchorCache.get(key);
}
function vagueFor(vocabulary) {
  const extra = (vocabulary && vocabulary.vague) || [];
  return extra.length ? new RegExp(`${VAGUE.source.slice(0, -3)}|${extra.join('|')})\\b`, 'i') : VAGUE;
}
const PLACEHOLDER = /<[a-z][^>]*>|\bTODO\b|\bTBD\b|\bFIXME\b/;

function lint(parsed, { expectId, vocabulary } = {}) {
  const vague = vagueFor(vocabulary);
  const anchor = anchorFor(vocabulary);
  const errors = [];
  const warnings = [];
  const shaped = {
    ...parsed,
    acceptance_criteria: parsed.acceptance_criteria.map(({ index, text, checked, enumerate }) => ({ index, text, checked, enumerate })),
  };
  for (const e of schema.check('task', JSON.parse(JSON.stringify(shaped, (k, v) => (v === undefined ? null : v))))) {
    errors.push(`schema ${e}`);
  }
  if (expectId && parsed.id !== expectId) errors.push(`H1 id "${parsed.id}" does not match expected "${expectId}"`);
  if (parsed.goal && PLACEHOLDER.test(parsed.goal)) errors.push('Goal still contains template placeholders');
  for (const ac of parsed.acceptance_criteria) {
    if (PLACEHOLDER.test(ac.text)) errors.push(`AC${ac.index}: contains template placeholder`);
    const stripped = ac.text.replace(vague, '').replace(/\b(it|the|a|an|and|is|are|be|should|must|all|code|feature|app|system|everything)\b/gi, '').replace(/[^\w]/g, '');
    if (stripped.length < 4) errors.push(`AC${ac.index}: unfalsifiable ("${ac.text}") — say what observable result proves it`);
    else if (vague.test(ac.text) && !ANCHOR_LITERAL.test(ac.text) && !anchor.test(ac.text) && !ac.enumerate) {
      warnings.push(`AC${ac.index}: may be unfalsifiable ("${ac.text}") — add a command, value, file, or observable behavior`);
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
    return `- [ ] ${text}${en}`;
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

module.exports = { parse, lint, render, setAcChecked, setVerified, ID_RE };
