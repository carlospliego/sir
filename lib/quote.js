'use strict';
// Quote check ("tools compute, agents judge"): a verdict or finding that rests on a passage must
// quote it verbatim. Typography and whitespace are normalised (curly quotes, dashes, line breaks);
// words are not — a paraphrase fails. With a line number, the quote must start within ±window lines.
const fs = require('fs');
const path = require('path');

function norm(s) {
  return String(s)
    .replace(/[‘’‛′]/g, "'")
    .replace(/[“”‟″]/g, '"')
    .replace(/[–—−]/g, '-')
    .replace(/…/g, '...')
    .replace(/[*_]{1,3}(?=\S)|(?<=\S)[*_]{1,3}/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

// Strip quote marks/ellipses an agent wraps around the excerpt itself.
function trimQuote(q) { return String(q).trim().replace(/^(\.\.\.|…|["“'‘>]\s*)+/, '').replace(/(\.\.\.|…|\s*["”'’])+$/, '').trim(); }

function check({ cwd, file, line = null, quote, window = 3, minLength = 12 }) {
  const q = norm(trimQuote(quote || ''));
  if (q.length < minLength) return { ok: false, reason: `quote is missing or shorter than ${minLength} characters` };
  if (!file) return { ok: false, reason: 'no file given for the quote' };
  const abs = path.resolve(cwd, file);
  if (!fs.existsSync(abs)) return { ok: false, reason: `${file} does not exist` };
  const text = fs.readFileSync(abs, 'utf8');
  const lines = text.split('\n');
  // Map each normalised character back to its source line, so we can say where the quote starts.
  let flat = '';
  const lineAt = [];
  lines.forEach((l, i) => {
    const n = norm(l);
    if (!n) return;
    if (flat) { flat += ' '; lineAt.push(i + 1); }
    for (let k = 0; k < n.length; k++) lineAt.push(i + 1);
    flat += n;
  });
  const starts = [];
  for (let at = flat.indexOf(q); at >= 0; at = flat.indexOf(q, at + 1)) starts.push(lineAt[at]);
  if (!starts.length) return { ok: false, reason: `the quoted passage is not in ${file} (quotes must be verbatim, not paraphrased)` };
  if (line != null && !starts.some((s) => Math.abs(s - line) <= window)) return { ok: false, reason: `the passage is in ${file} at line ${starts.join(', ')}, not near line ${line}`, found_at: starts };
  return { ok: true, found_at: starts };
}

module.exports = { check, norm, trimQuote };
