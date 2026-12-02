import { z } from "zod";

/*
 * Days and times (implementation plan §3). A day is a `local_date`, chosen by
 * the client in the member's own time zone. The server never works out a
 * diary's "today" from a UTC clock.
 *
 * Every function here works on the calendar date itself, through UTC
 * arithmetic on a date with no time of day, so the result never depends on
 * the time zone of the machine running it. The one exception is
 * `localDateOf()`, whose job is to read the device's own calendar.
 */

const DAY_MS = 86_400_000;

/** The parts of a `YYYY-MM-DD` string, or null if it is not one. */
function parts(value: string): [number, number, number] | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

/** Milliseconds at midnight UTC of a calendar day, or NaN if it is not a real day. */
function dayNumber(value: string): number {
  const p = parts(value);
  if (!p) return Number.NaN;
  const [year, month, day] = p;
  // setUTCFullYear, because Date.UTC reads years 0 to 99 as 1900 to 1999.
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return Number.NaN;
  }
  return date.getTime();
}

function pad(value: number, width = 2): string {
  return String(value).padStart(width, "0");
}

/** A calendar day as `YYYY-MM-DD` from its year, month (1 to 12) and day. */
function format(year: number, month: number, day: number): string {
  return `${pad(year, 4)}-${pad(month)}-${pad(day)}`;
}

/** The `YYYY-MM-DD` of a UTC midnight. */
function fromDayNumber(ms: number): string {
  const date = new Date(ms);
  return format(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
}

function requireDay(value: string): number {
  const ms = dayNumber(value);
  if (Number.isNaN(ms)) throw new RangeError(`Not a date: ${value}`);
  return ms;
}

/**
 * A day as the member sees it: `YYYY-MM-DD`, a real calendar day. Two local
 * dates compare correctly as strings, so `a < b` means a is the earlier day.
 */
export const LocalDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Not a date")
  .refine((value) => !Number.isNaN(dayNumber(value)), "Not a date");
export type LocalDate = z.infer<typeof LocalDate>;

/** A time of day on the member's clock, `HH:MM` from 00:00 to 23:59. A meal type's usual time. */
export const LocalTime = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, "Not a time");
export type LocalTime = z.infer<typeof LocalTime>;

/** True when the runtime knows the IANA time zone, such as `Europe/London` or `UTC`. */
export function isTimeZone(value: string): boolean {
  if (value.length === 0) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

/** An IANA time zone the runtime knows. A member's, for jobs that must know their day. */
export const TimeZone = z.string().refine(isTimeZone, "Not a time zone");
export type TimeZone = z.infer<typeof TimeZone>;

/**
 * The day it is in `timeZone` at `instant`: `YYYY-MM-DD`. For the server's
 * few jobs that must know a member's day (from Phase 2, sync and reminders).
 * A zone the runtime does not know counts as UTC, so a bad stored value
 * never stops a request.
 */
export function localDateIn(timeZone: string, instant: Date): LocalDate {
  let found: Intl.DateTimeFormatPart[];
  try {
    found = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(instant);
  } catch {
    return instant.toISOString().slice(0, 10);
  }
  const part = (type: string) => Number(found.find((p) => p.type === type)?.value);
  return format(part("year"), part("month"), part("day"));
}

/**
 * The day it is on this device at `instant`, by the device's own clock and
 * zone: what the app means by "today". Never `toISOString()`, which gives the
 * day in UTC and is wrong for anyone far from Greenwich in the evening.
 */
export function localDateOf(instant: Date): LocalDate {
  return format(instant.getFullYear(), instant.getMonth() + 1, instant.getDate());
}

/** The day `days` after `date` (before, when negative). */
export function addDays(date: LocalDate, days: number): LocalDate {
  if (!Number.isInteger(days)) throw new RangeError(`Not a whole number of days: ${days}`);
  return fromDayNumber(requireDay(date) + days * DAY_MS);
}

/** How many days from `from` to `to`: 1 from one day to the next, negative going back. */
export function daysBetween(from: LocalDate, to: LocalDate): number {
  return Math.round((requireDay(to) - requireDay(from)) / DAY_MS);
}

/** The days of the week, Monday first, as a weekly plan lists them. */
export const WEEKDAYS = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
] as const;
export const Weekday = z.enum(WEEKDAYS);
export type Weekday = z.infer<typeof Weekday>;

/** Which day of the week `date` is. */
export function weekdayOf(date: LocalDate): Weekday {
  // getUTCDay() counts from Sunday as 0; WEEKDAYS starts on Monday.
  const sundayFirst = new Date(requireDay(date)).getUTCDay();
  return WEEKDAYS[(sundayFirst + 6) % 7] as Weekday;
}

/** The first day of the week holding `date`, for a member whose week starts on `firstDay`. */
export function startOfWeek(date: LocalDate, firstDay: Weekday): LocalDate {
  const back = (WEEKDAYS.indexOf(weekdayOf(date)) - WEEKDAYS.indexOf(firstDay) + 7) % 7;
  return addDays(date, -back);
}

/**
 * Whole years from a birth date to a day, turning over on the birthday. One
 * born on 29 February turns a year older on 1 March in a year with no 29th.
 */
export function ageOn(birthDate: LocalDate, day: LocalDate): number {
  const [by, bm, bd] = birthDate.split("-").map(Number) as [number, number, number];
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  return y - by - (m < bm || (m === bm && d < bd) ? 1 : 0);
}
