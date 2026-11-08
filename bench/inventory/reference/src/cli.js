'use strict';
const { InventoryError } = require('./errors');

const USAGE = 'usage: inv <add|remove|reserve> <sku> <qty> | inv <stock|available> <sku> | inv <release|commit> <id> | inv list';

function run(argv, store, io) {
  const [cmd, ...args] = argv;
  const usage = () => { io.err(USAGE); return 2; };
  const qty = (s) => (/^\d+$/.test(s) ? Number(s) : NaN);
  const arity = { add: 2, remove: 2, reserve: 2, stock: 1, available: 1, release: 1, commit: 1, list: 0 };
  if (!(cmd in arity) || args.length !== arity[cmd]) return usage();
  try {
    switch (cmd) {
      case 'add': io.out(String(store.addItem(args[0], qty(args[1])))); break;
      case 'remove': io.out(String(store.removeItem(args[0], qty(args[1])))); break;
      case 'reserve': io.out(store.reserve(args[0], qty(args[1]))); break;
      case 'stock': io.out(String(store.stock(args[0]))); break;
      case 'available': io.out(String(store.available(args[0]))); break;
      case 'release': store.release(args[0]); io.out('released'); break;
      case 'commit': io.out(String(store.commit(args[0]))); break;
      case 'list': for (const row of store.list()) io.out(`${row.sku} ${row.stock} ${row.available}`); break;
      default: return usage();
    }
    return 0;
  } catch (e) {
    if (e instanceof InventoryError) { io.err(`error: ${e.code}: ${e.message}`); return 1; }
    throw e;
  }
}

module.exports = { run, USAGE };
