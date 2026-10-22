#!/usr/bin/env bash
# Scaffold: a small Node repo with git history (used by several eval cases).
set -euo pipefail
cat > package.json <<'JSON'
{ "name": "eval-app", "version": "1.0.0", "scripts": { "test": "node --test", "lint": "node -e \"process.exit(0)\"" } }
JSON
mkdir -p src test
cat > src/math.js <<'JS'
function add(a, b) { return a + b; }
module.exports = { add };
JS
cat > test/math.test.js <<'JS'
const test = require('node:test');
const assert = require('node:assert');
const { add } = require('../src/math');
test('add', () => assert.equal(add(1, 2), 3));
JS
git init -q -b main
git -c user.name=eval -c user.email=eval@example.com add -A
git -c user.name=eval -c user.email=eval@example.com commit -q -m init
