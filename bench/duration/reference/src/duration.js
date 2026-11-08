'use strict';
const UNITS = [['d', 86400], ['h', 3600], ['m', 60], ['s', 1]];
const RE = /^(?:(\d+)d)?\s*(?:(\d+)h)?\s*(?:(\d+)m)?\s*(?:(\d+)s)?$/;
function parseDuration(text) {
  if (typeof text !== 'string') throw new TypeError('parseDuration expects a string');
  const bad = () => new SyntaxError(`invalid duration "${text}"`);
  const t = text.trim();
  if (!t) throw bad();
  const m = RE.exec(t);
  if (!m) throw bad();
  return UNITS.reduce((sum, [, mult], i) => sum + (m[i + 1] === undefined ? 0 : Number(m[i + 1]) * mult), 0);
}
function formatDuration(seconds) {
  if (typeof seconds !== 'number' || !Number.isInteger(seconds) || seconds < 0) throw new RangeError(`invalid seconds: ${seconds}`);
  if (seconds === 0) return '0s';
  let rest = seconds;
  let out = '';
  for (const [u, mult] of UNITS) {
    const q = Math.floor(rest / mult);
    if (q) { out += `${q}${u}`; rest -= q * mult; }
  }
  return out;
}
module.exports = { parseDuration, formatDuration };
