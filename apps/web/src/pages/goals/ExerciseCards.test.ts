import { describe, expect, it } from "vitest";
import { NO_SHIFT, shiftOk, shiftSum, spreadShift } from "./ExerciseCards";

describe("different days of the week (§73)", () => {
  it("spreads a shift over the other days so the week sums to nothing", () => {
    const shift = spreadShift(["saturday"], 12);
    if (!shift) throw new Error("expected a shift");
    expect(shift.saturday).toBe(12);
    // The shared helper's rounding: −12 over six days is −2 each.
    expect(shift.monday).toBe(-2);
    expect(shiftSum(shift)).toBe(0);
    expect(shiftOk(shift)).toBe(true);
  });

  it("gives nothing where it cannot be done", () => {
    expect(spreadShift([], 10)).toBeNull();
    expect(
      spreadShift(["monday", "tuesday", "wednesday", "thursday", "friday", "saturday"], 10),
    ).toBeNull();
  });

  it("refuses a week that does not sum to nothing, or a day past 25%", () => {
    expect(shiftOk({ ...NO_SHIFT, monday: 5 })).toBe(false);
    expect(shiftOk({ ...NO_SHIFT, monday: 30, tuesday: -30 })).toBe(false);
    expect(shiftOk(null)).toBe(true);
  });
});
