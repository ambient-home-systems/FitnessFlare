import { describe, expect, it } from "vitest";
import type { Context } from "./sections";
import { longestRun, trainingModel } from "./trainingSections";
import { trainingDaysTable } from "./trainingTables";
import type { TrainingTrendsView } from "./trainingTypes";

const ctx = (from: string, to: string): Context =>
  ({
    range: "30",
    from,
    to,
    units: {} as Context["units"],
    weekStart: "sunday",
    compare: false,
  }) as Context;

const day = (date: string, workouts = 1) => ({ date, workouts, activities: 0, minutes: 45 });

describe("Training in Trends (§72)", () => {
  it("counts the most weeks in a row with training", () => {
    expect(longestRun([])).toBe(0);
    expect(longestRun([true, true, false, true, true, true, false])).toBe(3);
  });

  it("lists every day of the range in the Training days table, trained or not", () => {
    const table = trainingDaysTable(
      [day("2026-11-02"), day("2026-11-03"), day("2026-11-17")],
      ctx("2026-11-01", "2026-11-21"),
    );
    expect(table.rows).toHaveLength(21);
    expect(table.rows[0]?.date).toBe("2026-11-21");
    expect(table.foot?.slice(0, 3)).toEqual([
      "Days trained: 3",
      "Weeks with one: 2",
      "Most weeks in a row: 1",
    ]);
    expect(table.downloads?.map((d) => d.key)).toEqual(["workouts", "activities"]);
  });

  it("draws the strip up to 90 days and a bar a week past them", () => {
    const view = (days: ReturnType<typeof day>[]): TrainingTrendsView => ({
      sections: {
        trainingDays: { days, before: null },
        strength: { days: [], before: null },
        distance: { days: [], before: null },
        zones: { days: [], before: null },
      },
      first: true,
      sport: null,
      exercise: null,
      distanceUnit: "mi",
      liftUnit: "lb",
    });
    const short = trainingModel(
      "trainingDays",
      view([day("2026-11-02")]),
      ctx("2026-11-01", "2026-11-30"),
    );
    expect(short && typeof short === "object" && short.strip?.model.trained.size).toBe(1);
    const long = trainingModel(
      "trainingDays",
      view([day("2026-11-02")]),
      ctx("2025-12-01", "2026-11-30"),
    );
    expect(long && typeof long === "object" && long.strip).toBeUndefined();
    expect(trainingModel("strength", view([]), ctx("2026-11-01", "2026-11-30"))).toBeNull();
  });
});
