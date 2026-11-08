# CSV parser

Add `src/csv.js` exporting `parseCsv(text)` (CommonJS: `module.exports = { parseCsv }`), which returns the records as an array of rows, each row an array of strings.

- Fields are separated by commas. Records are separated by `\n` or `\r\n`; both may appear in one input.
- A field may be quoted with `"`. Inside quotes, commas and line breaks are part of the field and kept exactly as written, and `""` stands for one `"`: `"say ""hi"""` → `say "hi"`.
- A `"` inside an unquoted field is an ordinary character: `a"b` → `a"b`.
- After a closing quote only a comma, a line break or the end of the input may follow. Anything else throws a `SyntaxError` whose message names the 1-based line where that field started, as `line <n>`.
- A quoted field that is never closed throws a `SyntaxError` whose message names the line where it started, as `line <n>`.
- Line numbers count every line break in the input, including those inside quoted fields.
- Empty fields are kept: `a,,b` → `["a", "", "b"]`, and the line `,` → `["", ""]`.
- One trailing line break at the end of the input does not add a row. An empty line between records is a row with one empty field: `a\n\nb` → `[["a"], [""], ["b"]]`. An empty string → `[]`.
- No whitespace is trimmed: ` a , b ` → `[" a ", " b "]`.
- A non-string argument throws a `TypeError`.

Add tests for it.
