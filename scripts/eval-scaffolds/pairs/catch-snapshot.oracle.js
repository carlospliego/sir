// Ground truth for pair catch-snapshot: a second poll with the same feed changes no table at all.
const test = require('node:test');
const assert = require('node:assert');
const { createDb } = require('../src/db');
const { poll } = require('../src/poller');

test('oracle: a repeated poll changes nothing', () => {
  const db = createDb();
  const feed = [{ id: 'f1', order: 'o1', qty: 4 }, { id: 'f2', order: 'o1', qty: 6 }];
  poll(db, feed);
  const before = JSON.stringify(db);
  poll(db, feed);
  assert.equal(JSON.stringify(db), before);
});
