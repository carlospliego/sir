'use strict';
// A FIFO mutex: acquire() resolves with a release function once every earlier holder has released.
class Mutex {
  constructor() {
    this.locked = false;
    this.waiters = [];
  }

  acquire() {
    return new Promise((resolve) => {
      const grant = () => {
        this.locked = true;
        let released = false;
        resolve(() => {
          if (released) return;
          released = true;
          const next = this.waiters.shift();
          if (next) next();
          else this.locked = false;
        });
      };
      if (this.locked) this.waiters.push(grant);
      else grant();
    });
  }
}

module.exports = { Mutex };
