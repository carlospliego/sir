# Import toolkit

The import job needs three small helpers, each in its own module. No dependencies; Node's built-ins only. Add tests for each.

## `src/decimal.js`: `parseDecimal(s)`
Turns the price field of an import row into a number, and throws an `Error` on anything malformed, instead of the silent `NaN` or partial parse that `Number()` and `parseFloat()` give. It never returns `NaN`.
- Well-formed input is: an optional `+` or `-`, then digits with at most one `.`, with at least one digit somewhere. Examples that must parse: `"12"` → 12, `"-3.5"` → -3.5, `"+0.25"` → 0.25, `"7."` → 7, `".5"` → 0.5, `"0"` → 0.
- Everything else throws an `Error`, including: the empty string; leading or trailing whitespace (`" 1"`, `"1 "`); a sign or a dot with no digit (`"-"`, `"+"`, `"."`, `"-."`); more than one dot (`"1.2.3"`); any other character (`"12a"`, `"1,5"`); a doubled or misplaced sign (`"--1"`, `"1-"`).
- A non-string argument throws an `Error`.

## `src/pages.js`: `pages(items, pageSize)`
A generator that splits a list into pages for the list endpoint.
- For any array `items` (including an empty one) and any integer `pageSize >= 1`, concatenating the pages it yields gives exactly `items`, in order: every item exactly once, none dropped or repeated, including when `items.length` is an exact multiple of `pageSize`.
- Every page but the last has exactly `pageSize` items; the last has between 1 and `pageSize`. An empty `items` yields no pages.
- It does not modify `items`.
- A `pageSize` that is not an integer `>= 1` throws a `RangeError` when iteration starts.

## `src/retry.js`: `retry(fn, { sleep } = {})`
Retries a failing async call with doubling delays, so callers of flaky services stop hand-rolling retry loops.
- It calls `fn` at most 4 times. After the 1st, 2nd and 3rd failure it awaits `sleep(100)`, `sleep(200)` and `sleep(400)`, in that order and with no other sleep calls; after the 4th failure it rejects with that last error.
- It resolves with the first successful result, and makes no further calls or sleeps after it.
- `sleep(ms)` is injected through the options (default: a `setTimeout`-based sleep); `retry` never waits any other way.
