import { describe, expect, it } from "vitest";
import type { CheckInUnits } from "../check-in/types";
import { type Context, fastingSection, footDates, sleepSection } from "./sections";

// What the gate's week on staging showed (21 Dec 2026): a night with a total
// and no stages drew as an empty bar with "0 h" on every tick, and a range
// with one fast said its date three times along the foot.

const ctx = (from: string, to: string): Context => ({
  range: "7",
  from,
  to,
  units: {} as CheckInUnits,
  weekStart: "monday",
  compare: false,
});

describe("Trends' sections", () => {
  it("draws a night with no stages by its total, ticked in whole hours", () => {
    const section = sleepSection(
      {
        days: [
          { date: "2026-12-15", minutes: 450, stages: null },
          { date: "2026-12-16", minutes: 470, stages: null },
        ],
        before: null,
      },
      ctx("2026-12-15", "2026-12-21"),
    );
    const chart = section?.charts[0];
    if (chart?.series.kind !== "stack") throw new Error("Sleep is a stack");
    expect(chart.series.stacks[0]).toEqual({ total: 7.5 });
    expect(chart.tick(8)).toBe("8 h");
    expect(chart.tick(0.5)).not.toBe(chart.tick(0));
  });

  it("says a single fast's day once, under its bar", () => {
    const section = fastingSection(
      { days: [{ id: "a", date: "2026-12-18", minutes: 960, targetMinutes: 960 }], before: null },
      ctx("2026-12-15", "2026-12-21"),
    );
    const dates = section?.charts[0]?.dates ?? [];
    expect(dates[0]).toBe("");
    expect(dates[1]).not.toBe("");
    expect(dates[2]).toBe("");
  });

  it("does not repeat a date along the foot", () => {
    const two = footDates(
      [
        { start: "2026-12-15", end: "2026-12-15" },
        { start: "2026-12-16", end: "2026-12-16" },
      ],
      "day",
    );
    expect(two[1]).toBe("");
    expect(two[0]).not.toBe(two[2]);
    const sameDay = footDates(
      [
        { start: "2026-12-18", end: "2026-12-18" },
        { start: "2026-12-18", end: "2026-12-18" },
        { start: "2026-12-20", end: "2026-12-20" },
      ],
      "fast",
    );
    expect(sameDay[1]).toBe("");
    const week = footDates(
      ["15", "16", "17", "18", "19", "20", "21"].map((d) => ({
        start: `2026-12-${d}`,
        end: `2026-12-${d}`,
      })),
      "day",
    );
    expect(new Set(week).size).toBe(3);
  });
});
