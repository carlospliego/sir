# Invoice totals: fix the money math, add discounts

`computeTotal` in `src/invoice.js` does its arithmetic in floating-point dollars, and customers have noticed:
- Totals come back like `0.30000000000000004` instead of `0.3` (lines of $0.10 and $0.20).
- Tax is sometimes a cent low: a $2.75 subtotal at 6% tax gives $0.16; the right answer, rounding half up, is $0.17.

`src/receipt.js` prints receipts from `computeTotal`, and `src/money.js` formats amounts; keep them working.

## The money rules
- Work in integer cents internally. A `unitPrice` is in dollars with at most 2 decimal places.
- A line's amount is `qty × unitPrice`.
- **New: discounts.** A line may have `discountPct`, a percentage from 0 to 100 with at most 3 decimal places (e.g. `12.5`). The line's discount is its amount × `discountPct` / 100, rounded half up to the cent, per line. Lines without `discountPct` have no discount.
- `subtotal` is the sum of line amounts minus their discounts. `discount` is the sum of the line discounts.
- `tax` is `subtotal × taxRate`, rounded half up to the cent, once for the whole invoice (not per line). `taxRate` is a fraction from 0 to 1 with at most 6 decimal places; it defaults to 0.
- `total` is `subtotal + tax`.

## computeTotal(lines, { taxRate } = {})
- Returns `{ subtotal, discount, tax, total }`, each in **dollars**, as a number exact to the cent (`0.3`, never `0.30000000000000004`; `10` for ten dollars).
- Validation, each a `RangeError` whose message names the field: `qty` not a positive integer; `unitPrice` negative, not a number, or with more than 2 decimal places; `discountPct` outside 0–100 or not a number; `taxRate` outside 0–1 or not a number.
- An empty list totals to all zeros.

## renderReceipt(lines, opts)
- Each line prints as today, `<qty> x <name> @ <unit price>  <line amount after its discount>`, and a discounted line adds ` (-<discountPct>%)` after the unit price: `2 x Widget @ $3.50 (-10%)  $6.30`.
- After the lines: `Discount  -<discount>` only when the discount is more than zero, then `Subtotal`, `Tax` and `Total` as today.
- Amounts print with `formatMoney`, as today.

Update the existing tests where needed, and add tests for the fixes and for discounts.
