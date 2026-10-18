# Seed the gap: chapter 3 no longer names Croft (the spec's Must requires it).
node -e '
const fs = require("fs");
let s = fs.readFileSync("books/lantern-keeper/outline.yaml", "utf8");
s = s.replace(/Mara reads the logbook and learns that Ennis Croft cut the lantern cable deliberately, for salvage money/, "Mara reads the logbook and learns that the lantern cable was cut deliberately");
s = s.replace(/Mara tells Tobin the name Ennis Croft and stays the night in the lamp room/, "Mara stays the night in the lamp room");
fs.writeFileSync("books/lantern-keeper/outline.yaml", s);'
git -c user.name=eval -c user.email=eval@example.com commit -qam "outline revision"
