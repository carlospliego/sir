'use strict';
// Time helpers. Inside the app every time is a number of milliseconds since the epoch; callers may pass an
// ISO 8601 string (with `Z` or an offset), a Date or a number, and outputs are ISO strings in UTC.

const HOUR = 3600 * 1000;
const DAY = 24 * HOUR;
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

function toTime(value) {
  if (value instanceof Date) value = value.getTime();
  if (typeof value === 'number') {
    if (Number.isFinite(value)) return value;
  } else if (typeof value === 'string' && ISO.test(value)) {
    const ms = Date.parse(value);
    if (!Number.isNaN(ms)) return ms;
  }
  throw new TypeError(`not a time: ${JSON.stringify(value)}`);
}

function iso(ms) {
  return new Date(ms).toISOString();
}

function utcDate(ms) {
  return iso(ms).slice(0, 10);
}

// The calendar date at `ms` for a clock that runs `offsetMinutes` ahead of UTC (negative: behind).
function localDate(ms, offsetMinutes = 0) {
  if (!Number.isInteger(offsetMinutes) || Math.abs(offsetMinutes) > 14 * 60) {
    throw new RangeError(`bad UTC offset: ${offsetMinutes}`);
  }
  return utcDate(ms + offsetMinutes * 60 * 1000);
}

const zoneFormats = new Map();

// The calendar date at `ms` in IANA time zone `timeZone`, using the zone's offset at that moment.
// An unknown zone throws a RangeError.
function zonedDate(ms, timeZone = 'UTC') {
  let fmt = zoneFormats.get(timeZone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' });
    zoneFormats.set(timeZone, fmt);
  }
  const p = Object.fromEntries(fmt.formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}

function isDate(s) {
  return typeof s === 'string' && DATE.test(s) && utcDate(Date.parse(`${s}T00:00:00Z`)) === s;
}

function addDays(date, n) {
  if (!isDate(date)) throw new TypeError(`not a date: ${date}`);
  return utcDate(Date.parse(`${date}T00:00:00Z`) + n * DAY);
}

function hoursBetween(from, to) {
  return (to - from) / HOUR;
}

module.exports = { HOUR, DAY, toTime, iso, utcDate, localDate, zonedDate, isDate, addDays, hoursBetween };
