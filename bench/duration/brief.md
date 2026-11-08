# Duration

Add `src/duration.js` exporting `parseDuration(text)` and `formatDuration(seconds)` (CommonJS: `module.exports = { parseDuration, formatDuration }`).

## parseDuration(text) → number of seconds
- A duration is one or more components `<integer><unit>`. Units: `d` (86400 s), `h` (3600 s), `m` (60 s), `s` (1 s). Examples: `"1h30m"` → 5400, `"45s"` → 45, `"2d 3h"` → 183600, `"0s"` → 0.
- Components appear in the order d, h, m, s; each unit at most once; any unit may be left out.
- Spaces are allowed between components, and leading and trailing whitespace is ignored. There are no spaces inside a component (`"1 h"` is invalid).
- Numbers are non-negative integers written in decimal digits; leading zeros are allowed (`"05m"` → 300). No sign and no decimal point.
- Any other input (an empty or whitespace-only string, an unknown unit, components out of order, a repeated unit, a number without a unit or a unit without a number, any other character) throws a `SyntaxError` whose message contains the input text in double quotes, e.g. `invalid duration "1x"`.
- A non-string argument throws a `TypeError`.

## formatDuration(seconds) → string
- For a non-negative integer, return the components from the largest unit down, leaving out zero components, with no spaces: 5400 → `"1h30m"`, 90061 → `"1d1h1m1s"`, 60 → `"1m"`, 86400 → `"1d"`. 0 → `"0s"`.
- A negative number, a non-integer, `NaN` or a non-number throws a `RangeError`.
- `parseDuration(formatDuration(n)) === n` for every non-negative integer `n`.

Add tests for it.
