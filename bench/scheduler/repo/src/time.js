'use strict';
// Time helpers. The scheduler works in whole minutes since 1970-01-01T00:00 UTC; the API takes and returns
// timestamps as 'YYYY-MM-DDTHH:MM' strings (UTC, no seconds, no zone suffix) and days as 'YYYY-MM-DD'.
const { rule } = require('./errors');

const MINUTE = 60000;
const DAY = 24 * 60;
const WEEK = 7 * DAY;

const STAMP = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;
const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const CLOCK = /^(\d{2}):(\d{2})$/;

const pad = (n) => String(n).padStart(2, '0');

// 'YYYY-MM-DDTHH:MM' → minutes. Rejects anything that does not round-trip (e.g. 2031-02-30).
function parse(s) {
  if (typeof s === 'number' && Number.isInteger(s)) return s;
  const m = STAMP.exec(String(s));
  if (!m) throw rule(`bad timestamp "${s}"`);
  const ms = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  const min = ms / MINUTE;
  if (format(min) !== s) throw rule(`bad timestamp "${s}"`);
  return min;
}

function format(min) {
  const d = new Date(min * MINUTE);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

// 'YYYY-MM-DD' → minutes at that day's midnight.
function parseDay(s) {
  const m = DATE.exec(String(s));
  if (!m) throw rule(`bad day "${s}"`);
  return parse(`${s}T00:00`);
}

function formatDay(min) {
  return format(dayStart(min)).slice(0, 10);
}

// 'HH:MM' → minutes after midnight. '24:00' means the end of the day.
function parseClock(s) {
  const m = CLOCK.exec(String(s));
  if (!m) throw rule(`bad clock time "${s}"`);
  const h = +m[1];
  const mm = +m[2];
  if (mm > 59 || h > 24 || (h === 24 && mm !== 0)) throw rule(`bad clock time "${s}"`);
  return h * 60 + mm;
}

const dayStart = (min) => Math.floor(min / DAY) * DAY;
const minuteOfDay = (min) => min - dayStart(min);
// 0 = Monday … 6 = Sunday. 1970-01-01 was a Thursday.
const weekday = (min) => (Math.floor(min / DAY) + 3) % 7;
// Monday 00:00 of the week that contains min.
const weekStart = (min) => dayStart(min) - weekday(min) * DAY;
const addDays = (min, n) => min + n * DAY;

// Half-open intervals [a0, a1) and [b0, b1): touching ends do not overlap.
const overlaps = (a0, a1, b0, b1) => a0 < b1 && b0 < a1;

module.exports = { DAY, WEEK, parse, format, parseDay, formatDay, parseClock, dayStart, minuteOfDay, weekday, weekStart, addDays, overlaps };
