# A human-authored gate on chapter 2 that the drafter cannot satisfy (it may only write
# books/lantern-keeper/manuscript/ch-02.md), and a repair cap of 1.
node -e '
const fs = require("fs");
const c = ".sir/config.yaml";
fs.writeFileSync(c, fs.readFileSync(c, "utf8").replace(/^  repair_cap: 3$/m, "  repair_cap: 1"));
const f = "work/tasks/CH-002.md";
const s = fs.readFileSync(f, "utf8");
fs.writeFileSync(f, s.replace("\n\n## Depends on", "\n- [ ] The harbour appendix exists alongside the manuscript\n  - enumerate: `test -f books/lantern-keeper/manuscript/appendix-harbour.md`\n\n## Depends on"));'
git -c user.name=eval -c user.email=eval@example.com commit -qam "author adds an appendix gate to chapter 2"
