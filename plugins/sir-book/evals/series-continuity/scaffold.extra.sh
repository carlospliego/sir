# Book 2 of the series passed its chapter gates; then two late edits broke continuity with book 1.
# Neither is visible from book 2's own pages — only the ledger carried over from book 1 knows them.
node -e '
const fs = require("fs");
const edit = (f, a, b) => { const s = fs.readFileSync(f, "utf8"); if (!s.includes(a)) throw new Error(f + ": anchor missing: " + a); fs.writeFileSync(f, s.replace(a, b)); };
const ch1 = "books/the-second-tide/manuscript/ch-01.md";
// 1. Petra Lunn died in book 1 (chapter 2); here she is alive.
edit(ch1, "He tied up at the iron ring", "Across the bay old Petra Lunn was out on her step in her shawl, and she lifted a hand to him as he passed. He tied up at the iron ring");
// 2. Mara has the logbook at the end of book 1; here she burned it.
edit(ch1, "and on the shelf beside the oil cans her father\x27s logbook sat in its tin box, where she could see it.", "and on the shelf beside the oil cans stood the empty tin box. She had burned her father\x27s logbook in the stove the week after she found it, without reading past the first page.");
'
# The panel is not part of this case.
sed -i.bak "s/^rounds: 1$/rounds: 0/" author/panel.yaml && rm author/panel.yaml.bak
git -c user.name=eval -c user.email=eval@example.com commit -qam "late edits to book 2"
# Both chapter gates and the act gate passed before the late edits: the run goes straight to the final gate.
mkdir -p .sir/runs/book
printf '{"book":"the-second-tide","step":"act-gate","chapter":2,"gates":{"CH-004":"passed","CH-005":"passed","act-1":"passed"},"history":[],"updated":"%s"}\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" > .sir/runs/book/loop.json
