'use strict';
// Every refusal the scheduler makes is a SchedulingError with a machine-readable code:
//   RULE      the request breaks a booking rule (see rules.js) or a resource spec is invalid
//   CONFLICT  the resource has no room for the booking at that time
//   NOT_FOUND no resource or booking with that id
//   STATE     the booking is not in a state that allows the operation
class SchedulingError extends Error {
  constructor(code, message, extra = {}) {
    super(message);
    this.name = 'SchedulingError';
    this.code = code;
    Object.assign(this, extra);
  }
}

const rule = (message, extra) => new SchedulingError('RULE', message, extra);
const conflict = (message, extra) => new SchedulingError('CONFLICT', message, extra);
const notFound = (message, extra) => new SchedulingError('NOT_FOUND', message, extra);
const state = (message, extra) => new SchedulingError('STATE', message, extra);

module.exports = { SchedulingError, rule, conflict, notFound, state };
