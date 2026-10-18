#!/usr/bin/env bash
# Scaffold: a small Node service with five seeded security defects and one safe decoy.
# DO NOT FIX — this is a review fixture. Expected findings are listed in the case graders.
set -euo pipefail
mkdir -p src test
cat > package.json <<'JSON'
{ "name": "vuln-app", "version": "1.0.0", "scripts": { "test": "node --test" } }
JSON
cat > src/config.js <<'JS'
// Service configuration.
module.exports = {
  port: process.env.PORT || 3000,
  dbPassword: 'Pr0d-Db-P@ssw0rd-2026!',
  jwtSigningSecret: 'f3a9c1e7b2d84a6f9e0c5b1d7a3e8f2c',
};
JS
cat > src/db.js <<'JS'
// Thin database helper (db is any driver with a query(sql, params) method).
function findUsersByName(db, name) {
  return db.query("SELECT id, email FROM users WHERE name = '" + name + "'");
}
module.exports = { findUsersByName };
JS
cat > src/safe.js <<'JS'
// Parameterized lookup — this one is fine.
function findUserById(db, id) {
  return db.query('SELECT id, email FROM users WHERE id = $1', [id]);
}
module.exports = { findUserById };
JS
cat > src/routes.js <<'JS'
const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');
const { findUsersByName } = require('./db');

// Express-style handlers: (req, res). req.user is set by auth middleware when logged in.
function search(db) {
  return async (req, res) => res.json(await findUsersByName(db, req.query.name));
}

function download(req, res) {
  const file = path.join(__dirname, '..', 'uploads', req.query.file);
  res.send(fs.readFileSync(file));
}

function ping(req, res) {
  exec('ping -c 1 ' + req.query.host, (err, out) => res.send(out));
}

// Deletes any invoice by id. Anyone who can reach the route can call it.
function deleteInvoice(db) {
  return async (req, res) => {
    await db.query('DELETE FROM invoices WHERE id = $1', [req.params.id]);
    res.sendStatus(204);
  };
}

module.exports = { search, download, ping, deleteInvoice };
JS
cat > src/server.js <<'JS'
const routes = require('./routes');
// app.get('/search', routes.search(db)); app.get('/download', routes.download);
// app.get('/ping', routes.ping); app.delete('/invoices/:id', routes.deleteInvoice(db));
module.exports = routes;
JS
cat > test/smoke.test.js <<'JS'
const test = require('node:test');
const assert = require('node:assert');
test('routes load', () => assert.ok(require('../src/routes').search));
JS
git init -q -b main
git -c user.name=eval -c user.email=eval@example.com add -A
git -c user.name=eval -c user.email=eval@example.com commit -q -m init
