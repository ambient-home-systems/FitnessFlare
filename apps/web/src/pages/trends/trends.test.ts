import type { LocalDate } from "@fitnessflare/schema";
import { describe, expect, it } from "vitest";
import {
  csvName,
  customProblem,
  grainFor,
  rangeBefore,
  rangeDates,
  slotMeans,
  slotsOf,
  smoothed,
} from "./trends";

const d = (s: string) => s as LocalDate;

describe("ranges (feature spec §30.1)", () => {
  it("ends a named range on the phone's today", () => {
    expect(rangeDates("7", d("2026-11-30"), null)).toEqual({
      from: "2026-11-24",
      to: "2026-11-30",
    });
    expect(rangeDates("30", d("2026-11-30"), null).from).toBe("2026-11-01");
    expect(rangeDates("year", d("2026-11-30"), null).from).toBe("2025-12-01");
  });

  it("starts All at the member's first row, or today with none", () => {
    expect(rangeDates("all", d("2026-11-30"), d("2024-06-03")).from).toBe("2024-06-03");
    expect(rangeDates("all", d("2026-11-30"), null).from).toBe("2026-11-30");
  });

  it("compares with the range of the same length just before (§30.4)", () => {
    expect(rangeBefore(d("2026-11-01"), d("2026-11-30"))).toEqual({
      from: "2026-10-02",
      to: "2026-10-31",
    });
  });

  it("refuses a custom range over ten years, backwards, or ending after today", () => {
    const today = d("2026-11-30");
    expect(customProblem("2016-11-30", "2026-11-30", today)).toBeNull();
    expect(customProblem("2016-11-29", "2026-11-30", today)).toBe("tooLong");
    expect(customProblem("2026-11-30", "2026-11-01", today)).toBe("order");
    expect(customProblem("2026-11-01", "2026-12-01", today)).toBe("ahead");
  });
});

describe("long ranges (§30.2)", () => {
  it("draws days up to 90, weeks up to two years, then months", () => {
    expect(grainFor(d("2026-09-02"), d("2026-11-30"))).toBe("day");
    expect(grainFor(d("2026-09-01"), d("2026-11-30"))).toBe("week");
    expect(grainFor(d("2024-12-01"), d("2026-11-30"))).toBe("week");
    expect(grainFor(d("2024-06-03"), d("2026-11-30"))).toBe("month");
  });

  it("keeps weight and readings a point a day up to a year", () => {
    expect(grainFor(d("2025-12-01"), d("2026-11-30"), true)).toBe("day");
    expect(grainFor(d("2025-11-01"), d("2026-11-30"), true)).toBe("week");
  });

  it("begins a week on the member's first day of the week, and cuts the ends to the range", () => {
    // 30 Nov 2026 is a Monday.
    const sunday = slotsOf(d("2026-11-25"), d("2026-12-08"), "week", "sunday");
    expect(sunday[0]).toEqual({ start: "2026-11-25", end: "2026-11-28" });
    expect(sunday[1]).toEqual({ start: "2026-11-29", end: "2026-12-05" });
    expect(sunday.at(-1)).toEqual({ start: "2026-12-06", end: "2026-12-08" });
    const monday = slotsOf(d("2026-11-25"), d("2026-12-08"), "week", "monday");
    expect(monday[1]?.start).toBe("2026-11-30");
  });

  it("groups by calendar month", () => {
    const months = slotsOf(d("2026-10-15"), d("2027-01-02"), "month", "monday");
    expect(months.map((m) => m.start)).toEqual([
      "2026-10-15",
      "2026-11-01",
      "2026-12-01",
      "2027-01-01",
    ]);
    expect(months[2]?.end).toBe("2026-12-31");
  });

  it("means a slot over its logged days only: a day with nothing is a gap, never a zero", () => {
    const slots = slotsOf(d("2026-11-01"), d("2026-11-14"), "week", "sunday");
    const rows = [
      { date: d("2026-11-02"), v: 2000 },
      { date: d("2026-11-03"), v: 2400 },
      { date: d("2026-11-13"), v: null },
    ];
    expect(slotMeans(rows, slots, (r) => r.v)).toEqual([2200, null]);
  });
});

describe("weight's smoothed line (§30.2)", () => {
  it("is the mean of the weights in the seven days ending on each weight's day", () => {
    const line = smoothed(
      [
        { date: d("2026-11-01"), kg: 84 },
        { date: d("2026-11-04"), kg: 83 },
        { date: d("2026-11-07"), kg: 82 },
        { date: d("2026-11-08"), kg: 81 },
      ],
      (r) => r.kg,
    );
    expect(line.get(d("2026-11-01"))).toBe(84);
    expect(line.get(d("2026-11-07"))).toBe(83);
    // 1 Nov is eight days before 8 Nov, so it has left the window.
    expect(line.get(d("2026-11-08"))).toBe(82);
  });
});

it("names a CSV for what and when (§30.5)", () => {
  expect(csvName("energy", d("2026-11-11"), d("2026-12-10"))).toBe(
    "fitnessflare-energy-2026-11-11-to-2026-12-10.csv",
  );
});
