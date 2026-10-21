'use strict';
// .sir/lessons.md: sections keyed by path glob (or "general"); bullets are lessons.
const fs = require('fs');
const glob = require('./glob');

function parse(text) {
  const sections = [];
  let cur = null;
  for (const line of text.split(/\r?\n/)) {
    const h = /^##\s+(.+?)\s*$/.exec(line);
    if (h) { cur = { key: h[1].replace(/`/g, ''), lessons: [] }; sections.push(cur); continue; }
    const b = /^[-*]\s+(.+)$/.exec(line);
    if (b && cur) cur.lessons.push(b[1].trim());
  }
  return sections;
}

// Paths mentioned in free text: backticked tokens or tokens that look like files/dirs.
function mentionedPaths(text) {
  const out = new Set();
  for (const m of String(text || '').matchAll(/`([^`\s]+)`|(?:^|\s)((?:[\w.-]+\/)+[\w.*-]*|[\w-]+\.[a-z]{1,5})(?=[\s,.;:)]|$)/gm)) {
    const p = (m[1] || m[2] || '').replace(/[.,;:]$/, '');
    if (p && !/^https?:/.test(p) && /[/.]/.test(p)) out.add(p.replace(/^\.\//, ''));
  }
  return [...out];
}

function relevant(file, contextText, { limit = 8 } = {}) {
  if (!fs.existsSync(file)) return [];
  const sections = parse(fs.readFileSync(file, 'utf8'));
  const paths = mentionedPaths(contextText);
  const out = [];
  for (const s of sections) {
    const hit = s.key.toLowerCase() === 'general' || paths.some((p) => glob.match(s.key, p));
    if (hit) for (const l of s.lessons) out.push(s.key.toLowerCase() === 'general' ? l : `[${s.key}] ${l}`);
  }
  return out.slice(-limit);
}

function append(file, key, lesson) {
  const text = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '# Lessons\n\n## general\n';
  const lines = text.replace(/\s+$/, '').split('\n');
  let h = lines.findIndex((l) => new RegExp(`^##\\s+\`?${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\`?\\s*$`).test(l));
  if (h < 0) { lines.push('', `## ${key}`); h = lines.length - 1; }
  let end = h + 1;
  while (end < lines.length && !/^##\s+/.test(lines[end])) end++;
  let last = end - 1;
  while (last > h && lines[last].trim() === '') last--;
  lines.splice(last + 1, 0, `- ${lesson}`);
  fs.writeFileSync(file, lines.join('\n') + '\n');
}

module.exports = { parse, mentionedPaths, relevant, append };
