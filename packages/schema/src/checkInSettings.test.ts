import { describe, expect, it } from "vitest";
import {
  CHECK_IN_THINGS,
  CheckInSettings,
  DEFAULT_CHECK_IN_SETTINGS,
  SHEET_MEASUREMENT_KINDS,
  VITAL_KINDS,
} from "./checkInSettings";
import { newId } from "./id";

describe("Check-in's settings", () => {
  it("start with Weight alone, every thing in its order, and the ten tags", () => {
    const parsed = CheckInSettings.parse(DEFAULT_CHECK_IN_SETTINGS);
    expect(parsed.order).toEqual([...CHECK_IN_THINGS]);
    expect(parsed.on).toEqual(["weight"]);
    expect(parsed.fastTargetHours).toBe(16);
    expect(parsed.moodTags).toHaveLength(10);
  });

  it("list every kind taken once a day on the sheet, and the five vitals apart", () => {
    expect(SHEET_MEASUREMENT_KINDS).toContain("waist");
    expect(SHEET_MEASUREMENT_KINDS).toContain("steps");
    expect(SHEET_MEASUREMENT_KINDS).not.toContain("bloodPressure");
    expect(VITAL_KINDS).toEqual([
      "restingHeartRate",
      "bloodPressure",
      "bloodGlucose",
      "oxygenSaturation",
      "bodyTemperature",
    ]);
  });

  it("take a category of the member's own, and No target", () => {
    const own = `custom:${newId()}`;
    const parsed = CheckInSettings.safeParse({
      ...DEFAULT_CHECK_IN_SETTINGS,
      measurements: ["waist", own],
      vitals: ["bloodPressure"],
      fastTargetHours: null,
    });
    expect(parsed.success).toBe(true);
  });

  it.each([
    ["an order missing a thing", { order: CHECK_IN_THINGS.slice(1) }],
    ["an order with a thing twice", { order: [...CHECK_IN_THINGS.slice(1), "mood"] }],
    ["a thing it does not know", { on: ["weight", "steps"] }],
    ["a vital on the measurements sheet", { measurements: ["bloodPressure"] }],
    ["a measurement among the vitals", { vitals: ["waist"] }],
    ["a kind twice", { measurements: ["waist", "waist"] }],
    ["a fast target past a week", { fastTargetHours: 169 }],
    ["a tag twice in another case", { moodTags: ["Work", "work"] }],
    ["a setting it does not know", { reminders: true }],
  ])("refuse %s", (_, change) => {
    expect(CheckInSettings.safeParse({ ...DEFAULT_CHECK_IN_SETTINGS, ...change }).success).toBe(
      false,
    );
  });
});
