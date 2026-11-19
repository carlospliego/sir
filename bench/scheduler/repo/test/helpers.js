'use strict';
// A scheduler on a clock the test can move. The clock starts on Saturday 2031-03-01 at 08:00;
// 2031-03-03 is a Monday.
const { createScheduler } = require('../src/scheduler');

function setup({ policy, resources = [{ id: 'room-a' }] } = {}) {
  const clock = { now: '2031-03-01T08:00' };
  const s = createScheduler({ now: () => clock.now, policy });
  for (const r of resources) s.addResource(r);
  return { s, clock };
}

module.exports = { setup };
