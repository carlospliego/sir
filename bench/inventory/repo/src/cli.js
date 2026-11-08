'use strict';
const { InventoryError } = require('./errors');

const USAGE = 'usage: inv <add|remove> <sku> <qty> | inv stock <sku> | inv list';

// run(argv, store, io) → exit code. io = { out(line), err(line) }.
// Exit codes: 0 ok, 1 an InventoryError (printed as "error: <CODE>: <message>"), 2 a usage error.
function run(argv, store, io) {
  const [cmd, ...args] = argv;
  const usage = () => { io.err(USAGE); return 2; };
  const qty = (s) => (/^\d+$/.test(s) ? Number(s) : NaN);
  try {
    switch (cmd) {
      case 'add':
        if (args.length !== 2) return usage();
        io.out(String(store.addItem(args[0], qty(args[1]))));
        return 0;
      case 'remove':
        if (args.length !== 2) return usage();
        io.out(String(store.removeItem(args[0], qty(args[1]))));
        return 0;
      case 'stock':
        if (args.length !== 1) return usage();
        io.out(String(store.stock(args[0])));
        return 0;
      case 'list':
        if (args.length !== 0) return usage();
        for (const row of store.list()) io.out(`${row.sku} ${row.stock}`);
        return 0;
      default:
        return usage();
    }
  } catch (e) {
    if (e instanceof InventoryError) { io.err(`error: ${e.code}: ${e.message}`); return 1; }
    throw e;
  }
}

module.exports = { run, USAGE };
