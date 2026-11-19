'use strict';
// sir is multi-project: what it learns from another repo reaches this one as aggregate numbers under a neutral label
// ("project A"), never that repo's name, task ids or the owner's local paths. The names are kept as hashes so this
// check does not publish the list it guards. To add one: node -e "console.log(require('./scripts/project-names').hash('name'))"
const crypto = require('crypto');

const hash = (word) => crypto.createHash('sha256').update(String(word).toLowerCase()).digest('hex').slice(0, 16);
const NAMES = new Set(['11c1eee0e02516b1', 'ef09ccb31cac21b7', 'bd5f3634a4079cf9', '8454d753f3c53a6d', 'c73da1200282290d', 'd06206e019608c21', '953b5ba2795531a7', '4c1ab933b724f131']);
// Account names that may not appear in a home-directory path (a name in LICENSE or the plugin's author field is fine).
const HOME_USERS = new Set(['7b85175b455060e3']);
// One listed name is also an everyday word, so its ordinary uses pass.
const COMMON = '11c1eee0e02516b1';
const BEFORE = new Set(['angle', 'square', 'curly', 'round', 'opening', 'closing', 'open', 'close']);
const AFTER = new Set(['assignment', 'notation', 'access', 'syntax', 'pair', 'expression']);

// The 1-based columns on a line where a listed name appears.
function leaksInLine(line) {
  const out = [];
  const words = [...String(line).toLowerCase().matchAll(/[a-z0-9]+(?:-[a-z0-9]+)*/g)];
  words.forEach((m, w) => {
    const parts = m[0].split('-');
    if (parts.length > 1 && NAMES.has(hash(m[0]))) { out.push(m.index + 1); return; }
    parts.forEach((p, i) => {
      const h = hash(p);
      if (!NAMES.has(h)) return;
      const next = i < parts.length - 1 ? parts[i + 1] : (words[w + 1] && words[w + 1][0]);
      const prev = i > 0 ? parts[i - 1] : (words[w - 1] && words[w - 1][0]);
      if (h === COMMON && (BEFORE.has(prev) || AFTER.has(next))) return;
      out.push(m.index + 1);
    });
  });
  for (const m of String(line).matchAll(/\/(?:Users|home)\/([A-Za-z0-9._-]+)/g)) if (HOME_USERS.has(hash(m[1]))) out.push(m.index + 1);
  return out;
}

// [{line, column}] for a file's text.
function leaks(text) {
  const out = [];
  String(text).split('\n').forEach((l, i) => { for (const column of leaksInLine(l)) out.push({ line: i + 1, column }); });
  return out;
}

module.exports = { hash, leaks, leaksInLine };
