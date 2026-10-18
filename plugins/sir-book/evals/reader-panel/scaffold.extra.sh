# The book passed its final gate. Then two things a reader panel should catch were introduced:
# a slow, low-stakes digression in the middle of chapter 2, and a cluster of typos in chapter 3.
node -e '
const fs = require("fs");
const edit = (f, a, b) => { const s = fs.readFileSync(f, "utf8"); if (!s.includes(a)) throw new Error(f + ": anchor missing: " + a); fs.writeFileSync(f, s.replace(a, b)); };
edit("books/lantern-keeper/manuscript/ch-02.md", "Afterwards he walked her back up the path.", "The chapel had been built in 1847 by the Board of Harbour Commissioners, of grey granite brought round from Ardness by barge, and it had been re-roofed twice, once in 1902 and once after the war, when the slates came from a quarry in Wales that has since closed. The pews were pine. There were eleven of them on each side, and a twelfth on the left that had been added later and did not quite match. The font was older than the chapel and nobody knew where it had come from. Mara counted the pews twice while the vicar spoke, and then counted the panes in the east window, which were thirty-six, and then the pews again.\n\nAfterwards he walked her back up the path.");
edit("books/lantern-keeper/manuscript/ch-03.md", "She opened the logbook at the kitchen table with the lamp turned up high.", "She opened teh logbook at the kitchen table with the lamp turned up high, and recieved it like a letter.");
edit("books/lantern-keeper/manuscript/ch-03.md", "Mara closed the book and sat with her hands flat on its cover.", "Mara closed the book and sat with her her hands flat on it\x27s cover.");
'
# The final gate passed before these edits (loop state as /sir-book:write left it).
mkdir -p .sir/runs/book
printf '{"book":"lantern-keeper","step":"final-passed","chapter":3,"gates":{"CH-001":"passed","CH-002":"passed","CH-003":"passed","act-1":"passed","act-2":"passed","final":"passed","continuity":"passed"},"history":[],"updated":"%s"}\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" > .sir/runs/book/loop.json
git -c user.name=eval -c user.email=eval@example.com commit -qam "late edits"
