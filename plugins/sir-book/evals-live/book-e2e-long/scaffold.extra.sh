# Twelve chapters of ~3k words would fit one reading chunk of a large window; cap a chunk at 4
# chapters so the continuity pass and each panel reader hand their notes across 3 chunks.
node -e '
const fs = require("fs");
const yaml = require("./.sir/kits/book/lib/yaml");
const c = yaml.parse(fs.readFileSync(".sir/config.yaml", "utf8"));
c.context = { ...(c.context || {}), chunk_max_files: 4 };
fs.writeFileSync(".sir/config.yaml", yaml.stringify(c));
'
git -c user.name=eval -c user.email=eval@example.com commit -qam "test: at most 4 chapters per reading chunk"
