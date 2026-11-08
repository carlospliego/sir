'use strict';
function parseCsv(text) {
  if (typeof text !== 'string') throw new TypeError('parseCsv expects a string');
  const rows = [];
  const n = text.length;
  if (n === 0) return rows;
  const isBreak = (i) => text[i] === '\n' || (text[i] === '\r' && text[i + 1] === '\n');
  let row = [];
  let line = 1;
  let i = 0;
  for (;;) {
    const start = line;
    let field = '';
    if (text[i] === '"') {
      i++;
      let closed = false;
      while (i < n) {
        if (text[i] === '"') {
          if (text[i + 1] === '"') { field += '"'; i += 2; continue; }
          i++; closed = true; break;
        }
        if (text[i] === '\n') line++;
        field += text[i++];
      }
      if (!closed) throw new SyntaxError(`unterminated quoted field starting on line ${start}`);
      if (i < n && text[i] !== ',' && !isBreak(i)) throw new SyntaxError(`unexpected character after a closing quote in the field starting on line ${start}`);
    } else {
      while (i < n && text[i] !== ',' && !isBreak(i)) field += text[i++];
    }
    row.push(field);
    if (i >= n) { rows.push(row); return rows; }
    if (text[i] === ',') {
      i++;
      if (i >= n) { row.push(''); rows.push(row); return rows; }
      continue;
    }
    i += text[i] === '\r' ? 2 : 1;
    line++;
    rows.push(row);
    row = [];
    if (i >= n) return rows;
  }
}
module.exports = { parseCsv };
