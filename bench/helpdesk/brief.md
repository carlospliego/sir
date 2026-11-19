# Help desk: late entries, local-time reports, reopening and handover

The help desk app in `src/` keeps support tickets in an in-memory store (`src/store.js`); tickets are created, assigned and edited in `src/tickets.js`, stage changes go through `src/status.js`, stages and other inputs are checked in `src/validation.js`, agents are notified through `src/notifications.js`, and `src/reports.js` builds the lead's reports. `src/cli.js` is the command line. Keep the existing conventions: times passed in may be ISO 8601 strings (with `Z` or an offset), Dates or epoch milliseconds, and times handed out are ISO strings in UTC; refusals throw a `ValidationError` (from `src/validation.js`) with a stable `code`. Nothing that works today may change except as described below. Update the existing tests where the behaviour changes, and add tests for the new behaviour.

"Open" keeps its meaning: a ticket is open unless its current stage is its kind's done stage (`validation.doneStage(kind)`) or `closed`. `reports.openByAssignee(store)` returns `{ agent: number of open tickets assigned to them }`, agents with none left out. It must be correct after **every** operation in this brief, whichever module the operation goes through.

## 1. Late and backdated stage changes (`src/status.js`)
Agents often log a change after the fact ("I actually resolved it at 9:00"), so the order changes are recorded in is not the order they happened in.
- `status.recordChange(store, id, stage, { by, at })` takes an optional `at`: when the change took effect. It defaults to the store's current time. The time the change was recorded is kept separately: each `history()` entry has `at` (effective time) and `recordedAt` (the store's time when it was recorded), both ISO strings.
- An `at` earlier than the ticket's `createdAt` is refused with code `BEFORE_CREATED`, and nothing is recorded.
- **A ticket's current stage is the stage of the change with the latest `at`.** When several changes share the latest `at`, the one recorded last wins. A late entry with an earlier `at` is kept in the history but does not become the current stage.
- Everything that shows or uses the current stage follows this rule: `status.currentStage()`, the `stage` of every ticket `src/tickets.js` returns (`get`, `list`, …), the `open` filter of `tickets.list()`, `reports.openByAssignee()`, `reports.backlog()` and `reports.totals()`.
- `status.history(store, id)` lists changes by `at`, oldest first; changes with the same `at` keep the order they were recorded in.
- `recordChange` returns the recorded change in the same shape as a `history()` entry.

## 2. Daily report by local date (`src/reports.js`)
The desk is in one place and wants its days to start at local midnight, in summer and in winter.
- `reports.dailyReport(store, { timeZone })` takes an IANA time zone id (for example `America/New_York`, `Europe/Berlin`, `Asia/Kolkata`) and replaces the `utcOffsetMinutes` option. The default is `'UTC'`.
- A ticket counts as `opened` on the calendar date of its `createdAt` in that zone. A change into the ticket's kind's done stage counts as `resolved` on the calendar date of its effective time (`at`) in that zone, even if it was recorded on another day; every such change counts, even if the ticket was later reopened.
- Dates must be right on both sides of daylight-saving changes: the zone's offset at each moment applies, not one fixed offset.
- The rows stay as they are: one `{ date: 'YYYY-MM-DD', opened, resolved }` per date with any activity, oldest first.
- An unknown zone id throws a `RangeError`.
- The command line's `report` takes `--tz <zone>` instead of `--offset`, and prints the same lines as today (`2026-03-07  opened 1  resolved 0`).

## 3. A new kind and clearer stage errors (`src/validation.js`)
- Add the kind `maintenance` with the stages `new`, `scheduled`, `in_progress`, `completed`, `closed` (in that order); its done stage is `completed`. `validation.kinds()` returns `['incident', 'request', 'question', 'maintenance']`.
- **Every** refused stage, for a known kind, throws a `ValidationError` with code `STAGE_NOT_ALLOWED`, the fields `kind`, `stage` and `allowed` (the kind's stages as an array, in workflow order), and the message `stage "<stage>" is not allowed for kind "<kind>" (allowed: <stages joined by ", ">)`. For example: `stage "triaged" is not allowed for kind "question" (allowed: new, in_progress, answered, closed)`. This holds for stages that no kind uses too (`"bogus"`, `""`): there is no separate "unknown stage" error any more.
- An unknown kind keeps its current error (code `UNKNOWN_KIND`).
- `status.recordChange()` refuses such a stage with this same error and records nothing.

## 4. Reopening a ticket (`src/tickets.js`)
- Add `tickets.reopen(store, id, { by })`. It applies only when the ticket's current stage is its kind's done stage or `closed`; otherwise it throws a `ValidationError` with code `NOT_REOPENABLE` and changes nothing (no change recorded, no notification).
- Reopening records a change to `in_progress` (every kind has it) at the store's current time, through `status.recordChange()`, adds 1 to the ticket's `reopenCount`, and returns the ticket. Every ticket `src/tickets.js` returns has `reopenCount` (0 until it is reopened).
- The ticket is open again, so it counts in its assignee's `openByAssignee()` again.
- **Each** reopen of an assigned ticket sends its assignee one notification of type `reopened` (`{ type: 'reopened', ticketId, to }` in `notifications.pending(store)`), even if that agent has been notified about this ticket before. Reopening an unassigned ticket notifies nobody.

## 5. Assignment notifications and handover (`src/tickets.js`, `src/notifications.js`)
- Every time a ticket's assignee changes to an agent, that agent gets one `assigned` notification, even if they or someone else was notified about this ticket before. Assigning a ticket to the agent it already has changes nothing and sends nothing.
- Add `tickets.reassignAll(store, from, to, { by })` for when an agent goes off shift: every **open** ticket assigned to `from` is assigned to `to`, exactly as `assign()` would (so `to` gets an `assigned` notification for each, and `openByAssignee()` moves with them). Tickets of `from` that are not open keep `from`. It returns the ids of the moved tickets in creation order. Both names are checked like any agent name (code `INVALID_AGENT`); `from === to` moves nothing and returns `[]`.
