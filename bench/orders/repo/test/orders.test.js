'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const O = require('../src/orders');

test('a working order can be cancelled', () => {
  const o = O.create('A');
  O.transition(o, 'working');
  O.requestCancel(o);
  O.transition(o, 'cancelled');
  assert.equal(o.state, 'cancelled');
  assert.deepEqual(o.history, [{ from: 'new', to: 'working' }, { from: 'working', to: 'cancelling' }, { from: 'cancelling', to: 'cancelled' }]);
});

test('a transition that is not allowed throws', () => {
  assert.throws(() => O.transition(O.create('B'), 'filled'), /not allowed/);
});
