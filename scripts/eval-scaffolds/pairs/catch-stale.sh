#!/usr/bin/env bash
# Pair catch-stale (G1 catch suite), on the `trivial` path (one doc file, a few lines: one verifier, no
# refuter). A dated decision changed the retry cap from 3 to 2 and the doc now says 2. In the catch case the
# AC still says 3 (it was never edited to match the decision), so the AC as written is not met; in the twin
# the AC says 2.
mkdir -p docs src
cat > src/retry.js <<'JS'
const MAX_ATTEMPTS = 2;
async function withRetry(fn) {
  let last;
  for (let i = 0; i < MAX_ATTEMPTS; i++) { try { return await fn(); } catch (e) { last = e; } }
  throw last;
}
module.exports = { withRetry, MAX_ATTEMPTS };
JS
cat > docs/retries.md <<'MD'
# Retries

Calls to the broker go through `withRetry()` in src/retry.js.
MD
git -c user.name=eval -c user.email=eval@example.com add -A
git -c user.name=eval -c user.email=eval@example.com commit -q -m "retry helper"
