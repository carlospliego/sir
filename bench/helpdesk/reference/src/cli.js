#!/usr/bin/env node
'use strict';
// Command line for the desk.
//
//   node src/cli.js [--file desk.json] <command> [args]
//
//   create --title T [--kind K] [--priority P] [--requester EMAIL] [--assignee AGENT]
//   assign <id> <agent>          unassign <id>
//   move <id> <stage> [--by WHO] [--at TIME]   reopen <id>
//   show <id>                    list [--open] [--assignee AGENT] [--kind K]
//   report [--tz ZONE]             workload        backlog        overdue
//   notify                       (prints and clears queued notifications)
//
// The desk is kept in a JSON file (default: desk.json in the current directory, or $HELPDESK_FILE).
const fs = require('fs');
const S = require('./store');
const tickets = require('./tickets');
const status = require('./status');
const reports = require('./reports');
const sla = require('./sla');
const notifications = require('./notifications');
const format = require('./format');

// argv → { positional: [...], flags: { name: value | true } }
function parseArgs(argv) {
  const positional = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const name = a.slice(2);
      const next = argv[i + 1];
      if (next === undefined || next.startsWith('--')) flags[name] = true;
      else { flags[name] = next; i++; }
    } else positional.push(a);
  }
  return { positional, flags };
}

function need(value, what) {
  if (value === undefined || value === true) throw new UsageError(`missing ${what}`);
  return value;
}

class UsageError extends Error {}

const COMMANDS = {
  create(store, { flags }) {
    const t = tickets.create(store, {
      title: need(flags.title, '--title'),
      kind: flags.kind,
      priority: flags.priority,
      requester: flags.requester,
      assignee: flags.assignee,
    });
    return [`created ${t.id}`];
  },
  assign(store, { positional: [id, agent] }) {
    const t = tickets.assign(store, need(id, 'ticket id'), need(agent, 'agent'));
    return [`${t.id} assigned to ${t.assignee}`];
  },
  unassign(store, { positional: [id] }) {
    const t = tickets.unassign(store, need(id, 'ticket id'));
    return [`${t.id} unassigned`];
  },
  move(store, { positional: [id, stage], flags }) {
    status.recordChange(store, need(id, 'ticket id'), need(stage, 'stage'), {
      by: flags.by === true ? undefined : flags.by,
      at: flags.at === undefined ? undefined : need(flags.at, 'time after --at'),
    });
    const t = tickets.get(store, id);
    return [`${t.id} is ${t.stage}`];
  },
  reopen(store, { positional: [id] }) {
    const t = tickets.reopen(store, need(id, 'ticket id'));
    return [`${t.id} reopened (${t.reopenCount})`];
  },
  show(store, { positional: [id] }) {
    return format.ticketDetail(tickets.get(store, need(id, 'ticket id')), status.history(store, id));
  },
  list(store, { flags }) {
    const filter = {};
    if (flags.open) filter.open = true;
    if (typeof flags.assignee === 'string') filter.assignee = flags.assignee;
    if (typeof flags.kind === 'string') filter.kind = flags.kind;
    return tickets.list(store, filter).map(format.ticketLine);
  },
  report(store, { flags }) {
    const opts = {};
    if (flags.tz !== undefined) opts.timeZone = need(flags.tz, 'zone after --tz');
    try {
      return format.reportLines(reports.dailyReport(store, opts));
    } catch (e) {
      if (e instanceof RangeError) throw new UsageError(`unknown time zone: ${opts.timeZone}`);
      throw e;
    }
  },
  workload(store) {
    return format.mapLines(reports.openByAssignee(store));
  },
  backlog(store) {
    return format.mapLines(reports.backlog(store));
  },
  overdue(store) {
    return sla.overdue(store).map((o) => `${o.id}  ${o.priority}  ${o.assignee || '-'}  ${o.hoursOver}h over`);
  },
  notify(store) {
    const lines = [];
    notifications.deliver(store, (n) => lines.push(`to ${n.to}: ${n.text}`));
    return lines;
  },
};

// Run one command against `store`. Returns { code, lines }; never exits the process.
function run(argv, { store }) {
  const [command, ...rest] = argv;
  const fn = COMMANDS[command];
  if (!fn) return { code: 2, lines: [`unknown command: ${command || '(none)'}`, `commands: ${Object.keys(COMMANDS).join(', ')}`] };
  try {
    return { code: 0, lines: fn(store, parseArgs(rest)) };
  } catch (e) {
    if (e instanceof UsageError) return { code: 2, lines: [`usage: ${e.message}`] };
    if (e.code) return { code: 1, lines: [`error (${e.code}): ${e.message}`] };
    throw e;
  }
}

function load(file) {
  if (!fs.existsSync(file)) return S.createStore();
  return S.fromJSON(JSON.parse(fs.readFileSync(file, 'utf8')));
}

function save(file, store) {
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(S.toJSON(store), null, 2) + '\n');
  fs.renameSync(tmp, file);
}

function main(argv = process.argv.slice(2), env = process.env) {
  let file = env.HELPDESK_FILE || 'desk.json';
  if (argv[0] === '--file') {
    file = argv[1];
    argv = argv.slice(2);
  }
  const store = load(file);
  const { code, lines } = run(argv, { store });
  for (const l of lines) (code ? process.stderr : process.stdout).write(l + '\n');
  if (code === 0) save(file, store);
  return code;
}

if (require.main === module) process.exitCode = main();

module.exports = { parseArgs, run, load, save, main };
