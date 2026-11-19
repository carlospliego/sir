'use strict';
// Input checks shared by every module. Each check throws a ValidationError with a stable `code`, so callers
// (and the command line) can tell refusals apart without parsing messages.

class ValidationError extends Error {
  constructor(code, message, details = {}) {
    super(message);
    this.name = 'ValidationError';
    this.code = code;
    Object.assign(this, details);
  }
}

// Each kind of ticket has its own workflow. `done` is the stage that counts as resolved in reports.
const KINDS = {
  incident: { stages: ['new', 'triaged', 'in_progress', 'resolved', 'closed'], done: 'resolved' },
  request: { stages: ['new', 'approved', 'in_progress', 'fulfilled', 'closed'], done: 'fulfilled' },
  question: { stages: ['new', 'in_progress', 'answered', 'closed'], done: 'answered' },
};

// Every stage some kind uses: a quick first filter for typos before the per-kind check.
const ALL_STAGES = ['new', 'triaged', 'approved', 'in_progress', 'resolved', 'fulfilled', 'answered', 'closed'];

const PRIORITIES = ['low', 'normal', 'high', 'urgent'];
const AGENT = /^[a-z][a-z0-9._-]{0,31}$/;
const MAX_TITLE = 120;

function kinds() {
  return Object.keys(KINDS);
}

function checkKind(kind) {
  if (typeof kind !== 'string' || !Object.prototype.hasOwnProperty.call(KINDS, kind)) {
    throw new ValidationError('UNKNOWN_KIND', `unknown kind "${kind}" (kinds: ${kinds().join(', ')})`, { kind, allowed: kinds() });
  }
  return kind;
}

function stagesFor(kind) {
  checkKind(kind);
  return KINDS[kind].stages.slice();
}

function doneStage(kind) {
  checkKind(kind);
  return KINDS[kind].done;
}

// Open means someone still has work to do: anything but the kind's done stage and `closed`.
function isOpenStage(kind, stage) {
  return stage !== 'closed' && stage !== doneStage(kind);
}

function checkStage(kind, stage) {
  checkKind(kind);
  if (!ALL_STAGES.includes(stage)) {
    throw new ValidationError('UNKNOWN_STAGE', `unknown stage "${stage}"`, { stage });
  }
  if (!KINDS[kind].stages.includes(stage)) {
    throw new ValidationError('STAGE_NOT_ALLOWED', `stage "${stage}" is not allowed for kind "${kind}"`, { kind, stage });
  }
  return stage;
}

function checkPriority(priority) {
  if (!PRIORITIES.includes(priority)) {
    throw new ValidationError('INVALID_PRIORITY', `priority must be one of ${PRIORITIES.join(', ')}`, { priority, allowed: PRIORITIES.slice() });
  }
  return priority;
}

function checkTitle(title) {
  if (typeof title !== 'string' || !title.trim()) throw new ValidationError('INVALID_TITLE', 'title is required');
  if (title.trim().length > MAX_TITLE) throw new ValidationError('INVALID_TITLE', `title is longer than ${MAX_TITLE} characters`);
  return title.trim();
}

function checkAgent(agent) {
  if (typeof agent !== 'string' || !AGENT.test(agent)) {
    throw new ValidationError('INVALID_AGENT', `bad agent name: ${JSON.stringify(agent)}`, { agent });
  }
  return agent;
}

function checkRequester(requester) {
  if (requester == null) return null;
  if (typeof requester !== 'string' || !/^[^\s@]+@[^\s@]+$/.test(requester)) {
    throw new ValidationError('INVALID_REQUESTER', `requester must be an email address: ${JSON.stringify(requester)}`);
  }
  return requester.toLowerCase();
}

module.exports = {
  ValidationError, PRIORITIES, kinds, checkKind, stagesFor, doneStage, isOpenStage, checkStage,
  checkPriority, checkTitle, checkAgent, checkRequester,
};
