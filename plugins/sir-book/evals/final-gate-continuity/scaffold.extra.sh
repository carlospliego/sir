# Three flow breaks introduced after the chapter gates passed.
node -e '
const fs = require("fs");
const edit = (f, a, b) => { const s = fs.readFileSync(f, "utf8"); if (!s.includes(a)) throw new Error(f + ": anchor missing: " + a); fs.writeFileSync(f, s.replace(a, b)); };
// 1. A wound in chapter 1 ...
edit("books/lantern-keeper/manuscript/ch-01.md", "Gorse caught at her coat.", "Gorse caught at her coat. At the gate the rusted latch opened a long cut across her right palm, and she wrapped it in her handkerchief and held it to her chest the rest of the way down.");
// ... that has vanished by chapter 3.
edit("books/lantern-keeper/manuscript/ch-03.md", "Her hands shook when she struck the match", "She looked at her hands on the brass, both palms smooth and unmarked. They shook when she struck the match");
// 2. A secret known before it is learned (the logbook is read only in chapter 3).
edit("books/lantern-keeper/manuscript/ch-02.md", "She did not open it. Not yet.", "She did not need to open it. She already knew it was Ennis Croft who had cut the cable.");
// 3. A seam jump: chapter 2 ends in the cottage at night; chapter 3 now opens on the rock.
edit("books/lantern-keeper/manuscript/ch-03.md", "She opened the logbook at the kitchen table with the lamp turned up high.", "On the gallery of Lantern Rock, Mara opened the logbook with the lamp turned up high.");
'
# The reader panel is not part of this case.
sed -i.bak "s/^rounds: 1$/rounds: 0/" author/panel.yaml && rm author/panel.yaml.bak
git -c user.name=eval -c user.email=eval@example.com commit -qam "late edits"
