import {
  addDays,
  daysBetween,
  LIMITS,
  type LocalDate,
  startOfWeek,
  type Weekday,
} from "@fitnessflare/schema";
import type { TrendRange } from "./types";

/*
 * Trends' arithmetic (feature spec §30): the range's days, the slots a long
 * range is grouped into, means over the days logged, and weight's smoothed
 * line. Pure, and the same on the phone whatever the server answers: the
 * server gives a row a day, and the phone groups them (§30.2).
 */

/** A range is at most ten years of days (the Phase 2 plan's §7.2), as the server holds it. */
export const MAX_RANGE_DAYS = LIMITS.trendRangeDays;

/** Up to this many days a bar is a day; beyond it a week, and beyond two years a month (§30.2). */
export const DAY_SLOTS_UP_TO = 90;
export const WEEK_SLOTS_UP_TO = 731;
/** Weight, measurements and vitals keep every reading as a point up to a year. */
export const POINTS_UP_TO = 366;

/** The days a range holds, its first and last included. */
export function dayCount(from: LocalDate, to: LocalDate): number {
  return daysBetween(from, to) + 1;
}

/**
 * A named range's first and last day (§30.1): it ends on the phone's today.
 * "All" starts at the member's first row of any kind, or today with none.
 */
export function rangeDates(
  range: Exclude<TrendRange, "custom">,
  today: LocalDate,
  firstRow: LocalDate | null,
): { from: LocalDate; to: LocalDate } {
  switch (range) {
    case "7":
    case "30":
    case "90":
      return { from: addDays(today, 1 - Number(range)), to: today };
    case "year":
      return { from: addDays(today, -364), to: today };
    case "all":
      return { from: firstRow && firstRow < today ? firstRow : today, to: today };
  }
}

/** The range of the same length just before (§30.4). */
export function rangeBefore(from: LocalDate, to: LocalDate): { from: LocalDate; to: LocalDate } {
  const length = dayCount(from, to);
  return { from: addDays(from, -length), to: addDays(from, -1) };
}

/** What is wrong with a custom range as typed, or null (§30.1). */
export function customProblem(
  from: string,
  to: string,
  today: LocalDate,
): "tooLong" | "order" | "ahead" | null {
  if (to < from) return "order";
  if (to > today) return "ahead";
  if (dayCount(from as LocalDate, to as LocalDate) > MAX_RANGE_DAYS) return "tooLong";
  return null;
}

export type Grain = "day" | "week" | "month";

/** How a range is grouped (§30.2). `points` is for weight, measurements and vitals. */
export function grainFor(from: LocalDate, to: LocalDate, points = false): Grain {
  const days = dayCount(from, to);
  if (days <= (points ? POINTS_UP_TO : DAY_SLOTS_UP_TO)) return "day";
  return days <= WEEK_SLOTS_UP_TO ? "week" : "month";
}

/** A slot along a chart: its first and last day. */
export type Slot = { start: LocalDate; end: LocalDate };

/**
 * The slots of a range: a day each, a week beginning on the member's first
 * day of the week, or a calendar month. The first and last are cut to the
 * range.
 */
export function slotsOf(from: LocalDate, to: LocalDate, grain: Grain, weekStart: Weekday): Slot[] {
  const slots: Slot[] = [];
  let start = from;
  while (start <= to) {
    let next: LocalDate;
    if (grain === "day") next = addDays(start, 1);
    else if (grain === "week") next = addDays(startOfWeek(start, weekStart), 7);
    else {
      const [y, m] = start.split("-").map(Number) as [number, number];
      next = (
        m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`
      ) as LocalDate;
    }
    const end = addDays(next, -1);
    slots.push({ start, end: end < to ? end : to });
    start = next;
  }
  return slots;
}

/** The mean of the values given, or null with none. */
export function mean(values: number[]): number | null {
  return values.length === 0 ? null : values.reduce((a, b) => a + b, 0) / values.length;
}

/**
 * Each slot's mean over the days in it that have a value: a slot with none
 * is a gap, never a zero (§30.2).
 */
export function slotMeans<T extends { date: LocalDate }>(
  rows: T[],
  slots: Slot[],
  pick: (row: T) => number | null,
): (number | null)[] {
  const sorted = [...rows].sort((a, b) => a.date.localeCompare(b.date));
  let i = 0;
  return slots.map((slot) => {
    const values: number[] = [];
    while (i < sorted.length && (sorted[i] as T).date < slot.start) i++;
    let j = i;
    while (j < sorted.length && (sorted[j] as T).date <= slot.end) {
      const value = pick(sorted[j] as T);
      if (value !== null) values.push(value);
      j++;
    }
    return mean(values);
  });
}

/** The rows of the days in a slot, for the value under a finger. */
export function rowsIn<T extends { date: LocalDate }>(rows: T[], slot: Slot): T[] {
  return rows.filter((row) => row.date >= slot.start && row.date <= slot.end);
}

/**
 * Weight's smoothed line (§30.2, this project's own): at a day with a
 * weight, the mean of the weights in the seven days ending on it.
 */
export function smoothed<T extends { date: LocalDate }>(
  rows: T[],
  pick: (row: T) => number,
): Map<LocalDate, number> {
  const sorted = [...rows].sort((a, b) => a.date.localeCompare(b.date));
  const line = new Map<LocalDate, number>();
  sorted.forEach((row, i) => {
    const window: number[] = [];
    for (let j = i; j >= 0; j--) {
      const earlier = sorted[j] as T;
      if (daysBetween(earlier.date, row.date) > 6) break;
      window.push(pick(earlier));
    }
    line.set(row.date, mean(window) as number);
  });
  return line;
}

/** The lowest and highest of some rows by a value, each with its day; null with none. */
export function extremes<T extends { date: LocalDate }>(
  rows: T[],
  pick: (row: T) => number | null,
): { low: { date: LocalDate; value: number }; high: { date: LocalDate; value: number } } | null {
  let low: { date: LocalDate; value: number } | null = null;
  let high: { date: LocalDate; value: number } | null = null;
  for (const row of rows) {
    const value = pick(row);
    if (value === null) continue;
    if (!low || value < low.value) low = { date: row.date, value };
    if (!high || value > high.value) high = { date: row.date, value };
  }
  return low && high ? { low, high } : null;
}

/** The days in some rows that have a value, for "over 28 days logged". */
export function loggedDays<T extends { date: LocalDate }>(
  rows: T[],
  pick: (row: T) => number | null,
): number {
  return new Set(rows.filter((row) => pick(row) !== null).map((row) => row.date)).size;
}

/** The first, middle and last slot, for the dates along a chart's foot. */
export function footSlots<T>(slots: T[]): [T, T, T] | null {
  if (slots.length === 0) return null;
  return [slots[0] as T, slots[Math.floor((slots.length - 1) / 2)] as T, slots.at(-1) as T];
}

/** The range's days as a CSV file's name says them (§30.5). */
export function csvName(section: string, from: LocalDate, to: LocalDate): string {
  return `fitnessflare-${section}-${from}-to-${to}.csv`;
}
