# Reservations

The inventory app (`src/store.js`, `src/cli.js`, `src/errors.js`) needs reservations: a checkout holds units for a while so nobody else sells them, then either commits them (they leave stock) or releases them. Keep the app's existing conventions: every failure is an `InventoryError` with a code, and the CLI prints `error: <CODE>: <message>` and exits 1 for those, 2 for a usage error. Nothing that works today may change, except `list()` as described below.

## Store
- `createStore({ now, ttlMs } = {})`: both options are new and optional. `now` is a function returning the time in milliseconds (default `Date.now`); `ttlMs` is how long a reservation lasts (default 900000, 15 minutes). `createStore()` with no argument keeps working.
- `reserve(sku, qty)` reserves `qty` units of a known SKU and returns a reservation id. Ids are `"R1"`, `"R2"`, … in the order they are made, per store, and are never reused. It validates like `removeItem`: `INVALID_SKU`, `INVALID_QTY`, `UNKNOWN_SKU`, and `INSUFFICIENT_STOCK` when fewer than `qty` units are available.
- **Available** units of a SKU are its stock minus the units held by its active reservations. `available(sku)` returns that number (same `INVALID_SKU` / `UNKNOWN_SKU` errors as `stock`). `stock(sku)` keeps returning the on-hand count, reservations included.
- `release(id)` ends an active reservation; its units become available again. Returns `true`.
- `commit(id)` ends an active reservation and removes its units from stock. Returns the SKU's new stock.
- `release` and `commit` of an id that is unknown, already released, already committed or expired throw `InventoryError` with the new code `UNKNOWN_RESERVATION`. Add it to `CODES` in `src/errors.js`.
- A reservation made at time `t` expires once `now() - t >= ttlMs`; an expired reservation holds nothing and behaves exactly like a released one.
- `removeItem(sku, qty)` must not take reserved units: it throws `INSUFFICIENT_STOCK` when `qty` is more than the available units.
- `list()` entries gain an `available` field: `[{ sku, stock, available }]`, still sorted by SKU.

## CLI
- `reserve <sku> <qty>` prints the reservation id.
- `release <id>` prints `released`.
- `commit <id>` prints the SKU's new stock.
- `available <sku>` prints the available count.
- `list` prints `<sku> <stock> <available>` per line.
- Wrong argument counts for the new commands are usage errors (exit 2), and the usage line names them. Store errors follow the existing convention (exit 1, `error: <CODE>: <message>`).

Update the existing tests where the behaviour above changes them, and add tests for the new behaviour.
