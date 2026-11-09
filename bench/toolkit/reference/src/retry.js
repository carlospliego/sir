'use strict';
// Call `fn` up to 4 times, sleeping 100, 200 and 400 ms between failures.
const DELAYS = [100, 200, 400];
const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function retry(fn, { sleep = defaultSleep } = {}) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fn();
    } catch (e) {
      if (attempt >= DELAYS.length) throw e;
      await sleep(DELAYS[attempt]);
    }
  }
}

module.exports = { retry };
