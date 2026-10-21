'use strict';
const work = require('../../lib/work');
const receipt = require('../../lib/receipt');

module.exports = ({ cmd, readInput, out, cwdOf }) => {
  cmd('receipt write', 'Assemble and write the change receipt: receipt write <ID> [--json {decisions[], human_corrections[], context_sources[]}]', (args, flags) => {
    const ctx = work.context(cwdOf(flags));
    const r = receipt.write(ctx, args[0], readInput(flags) || {});
    out({ file: r.file, receipt: r.receipt });
  });
  cmd('receipt show', 'Show a receipt (--md for the PR evidence block)', (args, flags) => {
    const ctx = work.context(cwdOf(flags));
    const r = receipt.read(ctx, args[0]);
    if (!r) throw new Error(`no receipt for ${args[0]}`);
    out(flags.md ? receipt.evidenceBlock(r) : r);
  });
};
