'use strict';
// Plain-text rendering for the command line.

function pad(s, n) {
  s = String(s);
  return s.length >= n ? s : s + ' '.repeat(n - s.length);
}

// Rows of strings → aligned columns separated by two spaces, no trailing spaces.
function table(rows) {
  if (!rows.length) return [];
  const widths = rows[0].map((_, i) => Math.max(...rows.map((r) => String(r[i]).length)));
  return rows.map((r) => r.map((cell, i) => (i === r.length - 1 ? String(cell) : pad(cell, widths[i]))).join('  ').trimEnd());
}

function ticketLine(t) {
  return `${t.id}  [${t.kind}/${t.priority}]  ${t.stage}  ${t.assignee || '-'}  ${t.title}`;
}

function ticketDetail(t, history) {
  const lines = [
    `${t.id}  ${t.title}`,
    `kind: ${t.kind}  priority: ${t.priority}  stage: ${t.stage}`,
    `assignee: ${t.assignee || '-'}  requester: ${t.requester || '-'}`,
    `created: ${t.createdAt}`,
    'history:',
  ];
  for (const h of history) lines.push(`  ${h.at}  ${h.stage}  by ${h.by}`);
  return lines;
}

function reportLines(rows) {
  return rows.map((r) => `${r.date}  opened ${r.opened}  resolved ${r.resolved}`);
}

function mapLines(obj) {
  return table(Object.entries(obj).map(([k, n]) => [k, n]));
}

module.exports = { pad, table, ticketLine, ticketDetail, reportLines, mapLines };
