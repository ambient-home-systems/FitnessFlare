import { describe, expect, it } from "vitest";
import { SPORTS } from "./activities";
import { activityEnergy, estimateKcal, exerciseKcal, METS, workoutEnergy } from "./activityEnergy";

describe("the estimate", () => {
  it("is hours times kilograms times the equivalent less one: a 70 kg member's 30-minute run is 227.5 kcal", () => {
    expect(exerciseKcal(7.0, 1800, 70)).toBeCloseTo(210, 9);
    expect(estimateKcal("run", 1800, 70)).toBeCloseTo(227.5, 9);
  });

  it("uses the 2024 Adult Compendium's equivalent for each sport and kind of workout", () => {
    expect(
      Object.fromEntries(Object.entries(METS).map(([k, v]) => [k, v && [v.met, v.code]])),
    ).toEqual({
      run: [7.5, "12020"],
      walk: [3.8, "17190"],
      hike: [6.0, "17080"],
      ride: [7.0, "01014"],
      swim: [6.0, "18310"],
      strength: [3.5, "02054"],
      timed: [7.5, "02040"],
      other: null,
    });
    for (const sport of SPORTS) expect(sport in METS).toBe(true);
  });

  it("works out each by hand", () => {
    // An hour's walk at 80 kg: 2.8 × 80 = 224. Two hours' ride at 60 kg: 6 × 60 × 2 = 720.
    // Twenty minutes' circuit at 75 kg: 6.5 × 75 ÷ 3 = 162.5.
    expect(estimateKcal("walk", 3600, 80)).toBeCloseTo(224, 9);
    expect(estimateKcal("ride", 7200, 60)).toBeCloseTo(720, 9);
    expect(estimateKcal("timed", 1200, 75)).toBeCloseTo(162.5, 9);
  });

  it("makes none for other, with no weight, or with no time", () => {
    expect(estimateKcal("other", 3600, 70)).toBeNull();
    expect(estimateKcal("run", 3600, null)).toBeNull();
    expect(estimateKcal("run", null, 70)).toBeNull();
    expect(estimateKcal("run", 0, 70)).toBeNull();
  });
});

describe("an activity's energy", () => {
  const run = { sport: "run" as const, movingS: 1800 };

  it("is the device's figure or the member's, as it is", () => {
    expect(activityEnergy({ ...run, energyKcal: 321, energySource: "device" }, 70)).toEqual({
      kcal: 321,
      source: "device",
    });
    expect(activityEnergy({ ...run, energyKcal: 250, energySource: "typed" }, null)).toEqual({
      kcal: 250,
      source: "typed",
    });
  });

  it("is otherwise the estimate, worked out when read from the day's weight and the sport", () => {
    expect(activityEnergy({ ...run, energyKcal: null, energySource: null }, 70)).toEqual({
      kcal: expect.closeTo(227.5, 9),
      source: "estimate",
    });
    expect(
      activityEnergy({ ...run, energyKcal: 999, energySource: "estimate" }, 80)?.kcal,
    ).toBeCloseTo(260, 9);
    expect(
      activityEnergy({ ...run, sport: "other", energyKcal: null, energySource: null }, 70),
    ).toBeNull();
  });
});

describe("a workout's energy", () => {
  it("is the estimate from its length", () => {
    expect(workoutEnergy({ kind: "strength", durationS: 3600 }, 80)).toBeCloseTo(200, 9);
    expect(workoutEnergy({ kind: "strength", durationS: null }, 80)).toBeNull();
  });
});
