import { describe, expect, it } from "vitest";
import { addedText, clockText, distanceText, liftText, setText, volumeText } from "./format";
import { suggestionText } from "./suggestions";

const LB = 0.45359237;
const units = { weight: "lb", distance: "mi" } as const;

describe("a workout's numbers (feature spec §38.3)", () => {
  it("shows a weight with the decimals it has, up to two, as typed in its unit", () => {
    expect(liftText(225 * LB, "lb")).toBe("225 lb");
    expect(liftText(102.5, "kg")).toBe("102.5 kg");
    expect(liftText(1.25, "kg")).toBe("1.25 kg");
  });

  it("shows volume whole", () => {
    expect(volumeText(12_450.4 * LB, "lb")).toBe("12,450 lb");
  });

  it("shows a time as minutes and seconds, and hours above an hour", () => {
    expect(clockText(90)).toBe("1:30");
    expect(clockText(3725)).toBe("1:02:05");
  });

  it("shows a set's distance in yards or miles, metres or kilometres", () => {
    expect(distanceText(2000, "mi")).toBe("1.24 mi");
    expect(distanceText(100, "mi")).toBe("109.36 yd");
    expect(distanceText(800, "km")).toBe("800 m");
    expect(distanceText(5000, "km")).toBe("5 km");
  });

  it("never asks for a minus sign: weight added and assisted are said in words and signs", () => {
    expect(addedText(20 * LB, "lb")).toBe("+20 lb");
    expect(addedText(-30 * LB, "lb")).toBe("−30 lb");
    expect(addedText(null, "lb")).toBe("Bodyweight");
    expect(
      setText(
        { weightKg: 20 * LB, reps: 8, durationS: null, distanceM: null },
        "weighted_reps",
        units,
      ),
    ).toBe("+20 lb × 8");
  });
});

describe("a suggestion's line (feature spec §45)", () => {
  it("says each case as one sentence with its numbers", () => {
    expect(suggestionText({ kind: "all_reached", sets: 3, reps: 8, stepKg: 5 * LB }, units)).toBe(
      "All 3 sets reached 8 last time: up 5 lb.",
    );
    expect(suggestionText({ kind: "fell_short", done: [8, 7, 6], target: 8 }, units)).toBe(
      "8, 7 and 6 of 8 last time: same weight.",
    );
    expect(suggestionText({ kind: "ease_off", target: 8, weightKg: 165 * LB }, units)).toBe(
      "Short of 8 three times running: down to 165 lb.",
    );
    expect(suggestionText({ kind: "needs_connection" }, units)).toBe(
      "Last time needs a connection.",
    );
  });
});

describe("reading what was typed (§38.3)", () => {
  it("reads weights in the member's unit, reps, times and distances", async () => {
    const { readLift, readReps, readClock, readDistance } = await import("./format");
    expect(readLift("225", "lb")).toBeCloseTo(102.0583, 3);
    expect(readLift("102,5", "kg")).toBe(102.5);
    expect(readLift("ten", "kg")).toBeNull();
    expect(readReps("8")).toBe(8);
    expect(readReps("8.5")).toBeNull();
    expect(readClock("1:30")).toBe(90);
    expect(readClock("90")).toBe(90);
    expect(readClock("1:02:05")).toBe(3725);
    expect(readClock("0")).toBeNull();
    expect(readDistance("2", "km")).toBe(2000);
    expect(readDistance("1", "mi")).toBeCloseTo(1609.344);
  });
});
