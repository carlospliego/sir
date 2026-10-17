# sir-book conventions

- **The core CLI.** sir-book never reads the sir plugin's files. After `/sir:init` (or any session start in an initialized repo) the core writes `.sir/runs/env.json`; read its `sir_cli` and use `sir` = `node "<sir_cli>"`. If the file is missing, tell the user to run `/sir-book:init` (it initializes sir) — do not guess a path or search the disk for it. Write the full `node "<sir_cli>"` in each command, or define a function (`sir() { node "<sir_cli>" "$@"; }`); never a variable (zsh does not split it).
- **The book CLI.** `book` = `node .sir/kits/book/bin/book.js` and `book-check` = `node .sir/kits/book/bin/book-check.js`, both run from the repo root. They print JSON (book) or findings (book-check) and never judge prose.
- **Ask one question at a time** (AskUserQuestion when available), recommended option first. Never ask what the files already answer.
- **The author owns `book/spec.md`.** The policy gate denies edits to it; changes go through a draft the author approves (`/sir-book:spec`).
- **State lives in files.** Bible in `book/bible/`, outline in `book/outline.yaml`, chapter contracts in `work/tasks/`, the write loop's position in `.sir/runs/book/loop.json`. Re-read them instead of trusting memory, especially after a compaction.
