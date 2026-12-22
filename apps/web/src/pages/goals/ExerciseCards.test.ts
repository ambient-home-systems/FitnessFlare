import { describe, expect, it } from "vitest";
import { NO_SHIFT, shiftOk, shiftSum, spreadShift } from "./ExerciseCards";

describe("different days of the week (§73)", () => {
  it("spreads a shift over the other days so the week sums to nothing", () => {
    const shift = spreadShift(["saturday"], 12);
    expect(shift.saturday).toBe(12);
    expect(shiftSum(shift)).toBe(0);
    expect(shiftOk(shift)).toBe(true);
  });

  it("refuses a week that does not sum to nothing, or a day past 25%", () => {
    expect(shiftOk({ ...NO_SHIFT, monday: 5 })).toBe(false);
    expect(shiftOk({ ...NO_SHIFT, monday: 30, tuesday: -30 })).toBe(false);
    expect(shiftOk(null)).toBe(true);
  });
});
