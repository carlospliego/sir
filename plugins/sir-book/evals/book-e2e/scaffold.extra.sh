# A 3-chapter test book still exercises long-book reading: every chunked reader (the continuity pass
# and each panel reader) reads at most 2 chapters per chunk, so it must hand its notes across chunks.
node -e '
const fs = require("fs");
const yaml = require("./.sir/kits/book/lib/yaml");
const c = yaml.parse(fs.readFileSync(".sir/config.yaml", "utf8"));
c.context = { ...(c.context || {}), chunk_max_files: 2 };
fs.writeFileSync(".sir/config.yaml", yaml.stringify(c));
'
git -c user.name=eval -c user.email=eval@example.com commit -qam "test: at most 2 chapters per reading chunk"
