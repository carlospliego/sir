# Room scheduler: buffers, quotas, all-or-nothing series, late cancellations

The scheduler (`src/scheduler.js` and the modules it wires together) books shared rooms, desks and equipment. It needs four changes before the next release. Read the module headers first: times are `'YYYY-MM-DDTHH:MM'` strings in UTC, days are `'YYYY-MM-DD'`, intervals are half-open (a booking from 09:00 to 10:00 and one from 10:00 to 11:00 do not overlap), and every refusal is a `SchedulingError` with a `code`.

Keep the existing conventions. A refused request changes nothing: no booking is created or changed, no resource is changed and no audit entry is written. Nothing that works today may change except as described below. Update the existing tests where the behaviour changes, and add tests for the new behaviour.

## 1. Turnaround buffers (`src/resources.js`, `src/bookings.js`, `src/availability.js`)
Some rooms need cleaning or resetting between bookings.
- A resource gets a `bufferMinutes` field. It defaults to `0` and must be a whole number, `0` or more, and a multiple of 15; anything else makes `addResource()` or `updateResource()` throw a `RULE` error. `scheduler.resource(id)` shows it.
- A booking holds its resource from its start until its end **plus** the resource's `bufferMinutes`. At no instant may more of these held spans cover a resource than its capacity. So with a 30-minute buffer, after a booking that ends at 10:00 the next one may start at 10:30 and not earlier, and a booking placed before one that starts at 14:00 must end by 13:30.
- The buffer only extends the hold. A booking's own `start` and `end`, the booking rules and the reports are unchanged; in particular the buffer may run past closing time, so a booking may still end exactly at closing time.
- This holds for every operation that places or changes a booking: `book`, `move` and `restore`. `updateResource()` must refuse with `CONFLICT`, changing nothing, a new `bufferMinutes` (or a lower `capacity`, as today) that would leave the resource's active bookings over capacity.
- With `bufferMinutes: 0` everything behaves exactly as today; back-to-back bookings still fit.
- `freeSlots()` and `nextFree()` in `src/availability.js` must honour buffers. A free slot is where a new booking would fit as far as the other bookings go: it starts when the previous booking's buffer ends and ends `bufferMinutes` before the next booking starts. A slot that runs to closing time is not shortened. `minMinutes` applies to the slot as returned.
- `utilization()` in `src/reports.js` keeps counting booked minutes only, never buffer minutes.

## 2. Weekly quota (`src/rules.js`, `src/bookings.js`, `src/reports.js`)
One person must not hog the rooms.
- New policy setting `weeklyQuotaMinutes`, default `600`, validated like the other policy settings.
- A user's usage for a week is the total length, in minutes, of their bookings, across all resources, that **start** in that week. A week runs from Monday 00:00 UTC to the next Monday 00:00 UTC; a booking counts entirely toward the week its start falls in.
- What counts: active bookings, and bookings that were cancelled late (see 4). A booking cancelled in time does not count.
- A request that would take the user's usage for a week above the quota is refused with code `QUOTA`. Reaching the quota exactly is allowed.
- The quota is checked by `book`, `move` (including a move into another week), `restore`, and for every occurrence of a series (see 3). The booking being moved or restored never counts against itself.
- Add and export `weeklyUsage(scheduler, user, day)` in `src/reports.js`: the user's usage for the week that contains `day` (`'YYYY-MM-DD'`), the same number the quota check uses.

## 3. All-or-nothing series (`src/recurrence.js`)
Today `bookSeries()` stops at the first occurrence that cannot be booked and leaves the earlier ones booked. People end up with half a series.
- `bookSeries()` books every occurrence or none. If any occurrence cannot be booked, it throws that occurrence's `SchedulingError` (with the code it would have had on its own: `RULE`, `CONFLICT` or `QUOTA`), with an extra field `occurrence` holding the 0-based index of the first occurrence that cannot be booked. Nothing of the series is left behind: `scheduler.list({ includeCancelled: true })` and `scheduler.audit.list()` are exactly as they were before the call.
- The occurrences of one series count toward the quota together: a daily series can exceed the week's quota on its own.
- When every occurrence fits, the result is as today.
- `cancelSeries(scheduler, seriesId, { from, by })` gains an optional `from` timestamp. It cancels the active occurrences that start at or after `from` (an occurrence starting exactly at `from` is cancelled) and have not started yet. Occurrences that have already started are left as they are, without an error. Without `from`, every active occurrence that has not started is cancelled. It returns the ids it cancelled, in time order. Each cancellation is an ordinary cancel, so the late-cancellation rule in 4 applies to it.

## 4. Late cancellations (`src/bookings.js`, `src/reports.js`)
- New policy setting `lateCancelMinutes`, default `120`, validated like the other policy settings.
- Every booking record gets a `lateCancel` field, `false` when the booking is made. `cancel()` sets it to `true` when the cancellation happens less than `lateCancelMinutes` before the booking's start, and to `false` otherwise. Cancelling exactly `lateCancelMinutes` before the start is not late.
- A booking that has started (the current time is at or after its start) can no longer be cancelled: `cancel()` throws a `STATE` error and changes nothing.
- A late-cancelled booking no longer holds its resource, like any cancelled booking, but it still counts toward its user's weekly quota.
- `restore()` sets `lateCancel` back to `false`.
- `userSummary()` in `src/reports.js` gains `lateCancellations`: how many of the user's cancelled bookings have `lateCancel: true`. Its other fields are unchanged.
