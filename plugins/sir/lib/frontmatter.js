'use strict';
// Split a markdown document into YAML frontmatter and body.
const yaml = require('./yaml');

function split(text) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(text);
  if (!m) return { data: null, body: text, raw: null };
  return { data: yaml.parse(m[1]) || {}, body: m[2], raw: m[1] };
}

module.exports = { split };
