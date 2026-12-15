import { DEFAULT_SETTINGS, type MeasurementCategory } from "@fitnessflare/schema";
import { describe, expect, it } from "vitest";
import { US_CHECK_IN_UNITS } from "../../mock/checkIn";
import { measureChoiceOf, nutrientOptions } from "./fromServer";
import type { Context } from "./sections";
import { weightSection } from "./sections";
import { weightTable } from "./tables";

const category: MeasurementCategory = {
  id: "0190a000-0000-7000-8000-000000000001",
  name: "Grip",
  unit: "kg",
  valueType: "number",
  perDay: "one",
  archived: false,
  sort: 0,
  version: 1,
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-01T00:00:00.000Z",
} as MeasurementCategory;

describe("Trends' answers on the screens (T2.20)", () => {
  it("names a server kind as the picker and the histories key it", () => {
    expect(measureChoiceOf("waist", [])).toMatchObject({ key: "waist", kind: "measurement" });
    expect(measureChoiceOf("bloodPressure", [])).toEqual({
      key: "bloodPressure",
      kind: "vital",
      vital: "bloodPressure",
    });
    expect(measureChoiceOf(`custom:${category.id}`, [category])).toMatchObject({
      key: category.id,
      kind: "measurement",
    });
    // A category no longer the member's is not offered.
    expect(measureChoiceOf(`custom:${category.id}`, [])).toBeNull();
  });

  it("offers the nutrients shown on Today, never energy or a macro", () => {
    const options = nutrientOptions({ ...DEFAULT_SETTINGS, shown: ["fiber", "sodium"] }, []);
    expect(options.map((n) => n.key)).toEqual(["fiber", "sodium"]);
    const all = nutrientOptions({ ...DEFAULT_SETTINGS, shown: [] }, []);
    expect(all.some((n) => ["energy", "protein", "carbs", "fat"].includes(n.key))).toBe(false);
    expect(all.length).toBeGreaterThan(5);
  });

  it("reads the six days before the range into weight's smoothed line", () => {
    const ctx: Context = {
      range: "7",
      from: "2026-12-05",
      to: "2026-12-11",
      units: { ...US_CHECK_IN_UNITS, weight: "kg" },
      weekStart: "sunday",
      compare: false,
    };
    const days = [{ date: "2026-12-05" as const, kg: 80 }];
    const leadIn = [{ date: "2026-12-01" as const, kg: 82 }];
    // The first day's smoothed weight is the mean of 82 and 80, not 80 alone.
    const table = weightTable(days, ctx, leadIn);
    expect(table.rows[0]?.cells[1]).toContain("81.0");
    expect(weightTable(days, ctx).rows[0]?.cells[1]).toContain("80.0");
    expect(weightSection({ days, before: null, goalKg: null, leadIn }, ctx)).not.toBeNull();
  });

  it("labels each line up weight's axis with its own number, a half-pound apart too (T2.22)", () => {
    const ctx: Context = {
      range: "7",
      from: "2026-12-05",
      to: "2026-12-11",
      units: { ...US_CHECK_IN_UNITS, weight: "lb" },
      weekStart: "sunday",
      compare: false,
    };
    // 181.3 lb down to 180.1 lb: the axis's round numbers are half a pound apart.
    const days = [0, 1, 2, 3, 4, 5, 6].map((n) => ({
      date: `2026-12-${String(5 + n).padStart(2, "0")}` as "2026-12-05",
      kg: (181.3 - n * 0.2) * 0.45359237,
    }));
    const chart = weightSection({ days, before: null, goalKg: null }, ctx)?.charts[0];
    expect(chart).toBeDefined();
    const labels = [180, 180.5, 181, 181.5].map((v) => chart?.tick(v));
    expect(labels).toEqual(["180", "180.5", "181", "181.5"]);
  });
});
