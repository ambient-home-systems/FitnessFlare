import { DEFAULT_CALCULATION_SETTINGS, energyTarget } from "@fitnessflare/schema";
import { describe, expect, it } from "vitest";
import {
  ageOn,
  formulaOffered,
  macroGrams,
  missingFor,
  modeOffered,
  NEW_MEMBER_GOAL,
  weeklyDailyKcal,
  within,
} from "./goals";

describe("age", () => {
  it("counts whole years, turning over on the birthday", () => {
    expect(ageOn("2008-12-03", "2026-12-02")).toBe(17);
    expect(ageOn("2008-12-03", "2026-12-03")).toBe(18);
    expect(ageOn("2008-02-29", "2026-02-28")).toBe(17);
    expect(ageOn("2008-02-29", "2026-03-01")).toBe(18);
  });
});

describe("under 18", () => {
  it("offers Oxford (Henry) alone, and no losing", () => {
    expect(
      ["mifflin", "harris", "oxford"].map((f) => formulaOffered(f as "mifflin", true)),
    ).toEqual([false, false, true]);
    expect(modeOffered("loseGently", true)).toBe(false);
    expect(modeOffered("gainSteadily", true)).toBe(true);
    expect(modeOffered("custom", true, 0, -5)).toBe(false);
    expect(modeOffered("weekly", true, 0.25)).toBe(true);
    expect(modeOffered("loseSteadily", false)).toBe(true);
  });
});

describe("what a formula needs", () => {
  const profile = { birthDate: "1985-03-14", sex: null, heightCm: 178, timeZone: "UTC" } as const;

  it("names what is missing, and body fat until Phase 2", () => {
    expect(missingFor("mifflin", profile, true)).toEqual(["sex"]);
    expect(missingFor("oxford", { ...profile, sex: "female" }, false)).toEqual(["weight"]);
    expect(missingFor("katch", { ...profile, sex: "male" }, true)).toEqual(["bodyFat"]);
    expect(missingFor("katch", { ...profile, sex: "male" }, true, true)).toEqual([]);
  });
});

describe("macros as percentages", () => {
  it("come to grams at 4, 4 and 9 kcal a gram of the target", () => {
    expect(macroGrams(NEW_MEMBER_GOAL, 2000)).toEqual({
      protein: 100,
      carbs: 250,
      fat: (2000 * 0.3) / 9,
    });
  });

  it("have no grams with no target", () => {
    expect(macroGrams(NEW_MEMBER_GOAL, null)).toBeNull();
  });
});

describe("a weekly change", () => {
  it("is 7,700 kcal a kilogram, over seven days", () => {
    expect(weeklyDailyKcal(-0.5)).toBe(-550);
    expect(weeklyDailyKcal(0.5)).toBe(550);
  });
});

describe("ranges", () => {
  it("include both ends", () => {
    expect([-1, -1.01, 0.5, 0.51].map((v) => within(v, [-1, 0.5]))).toEqual([
      true,
      false,
      true,
      false,
    ]);
  });
});

describe("the energy target in the browser", () => {
  it("runs the shared function the server runs, with the same answer", () => {
    // Mifflin-St Jeor: 10 × 80 + 6.25 × 180 − 5 × 30 + 5 = 1780; × 1.2 = 2136.
    const result = energyTarget({
      day: "2026-12-02",
      birthDate: "1996-06-15",
      sex: "male",
      heightCm: 180,
      weightKg: 80,
      bodyFatPercent: null,
      settings: DEFAULT_CALCULATION_SETTINGS,
    });
    expect(result.target).toBe(2136);
    expect(typeof window).toBe("object");
  });
});
