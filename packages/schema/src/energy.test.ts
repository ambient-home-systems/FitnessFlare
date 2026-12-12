import { describe, expect, it } from "vitest";
import { ageOn } from "./dates";
import {
  type CalculationSettings,
  cunningham,
  DEFAULT_CALCULATION_SETTINGS,
  type EnergyInput,
  energyTarget,
  harrisBenedictRevised,
  katchMcArdle,
  macroGrams,
  mifflinStJeor,
  oxfordHenry,
  settingsNotOffered,
} from "./energy";

// Every expected number below is worked by hand from the publication's
// equation, the working in the comment beside it.

describe("resting energy, each formula from its publication", () => {
  it("Mifflin-St Jeor (1990)", () => {
    // 10 × 80 + 6.25 × 180 − 5 × 30 + 5 = 800 + 1125 − 150 + 5
    expect(mifflinStJeor(80, 180, 30, "male")).toBe(1780);
    // 10 × 60 + 6.25 × 165 − 5 × 40 − 161 = 600 + 1031.25 − 200 − 161
    expect(mifflinStJeor(60, 165, 40, "female")).toBe(1270.25);
  });

  it("Harris-Benedict as revised by Roza and Shizgal (1984)", () => {
    // 88.362 + 13.397 × 80 + 4.799 × 180 − 5.677 × 30 = 88.362 + 1071.76 + 863.82 − 170.31
    expect(harrisBenedictRevised(80, 180, 30, "male")).toBeCloseTo(1853.632, 9);
    // 447.593 + 9.247 × 60 + 3.098 × 165 − 4.33 × 40 = 447.593 + 554.82 + 511.17 − 173.2
    expect(harrisBenedictRevised(60, 165, 40, "female")).toBeCloseTo(1340.383, 9);
  });

  it("Oxford (Henry 2005), at the edges of every age band", () => {
    // Men of 70 kg.
    const men: [number, number | null][] = [
      [9, null], // under 10: no formula target
      [10, 1869], // 18.4 × 70 + 581 = 1288 + 581
      [17, 1869],
      [18, 1665], // 16.0 × 70 + 545 = 1120 + 545
      [29, 1665],
      [30, 1587], // 14.2 × 70 + 593 = 994 + 593
      [59, 1587],
      [60, 1459], // 13.5 × 70 + 514 = 945 + 514
      [95, 1459],
    ];
    for (const [age, kcal] of men) {
      const got = oxfordHenry(70, age, "male");
      if (kcal === null) expect(got).toBeNull();
      else expect(got).toBeCloseTo(kcal, 9);
    }
    // Women of 55 kg.
    const women: [number, number | null][] = [
      [9, null],
      [10, 1371.5], // 11.1 × 55 + 761 = 610.5 + 761
      [17, 1371.5],
      [18, 1278.5], // 13.1 × 55 + 558 = 720.5 + 558
      [29, 1278.5],
      [30, 1229.7], // 9.74 × 55 + 694 = 535.7 + 694
      [59, 1229.7],
      [60, 1124.5], // 10.1 × 55 + 569 = 555.5 + 569
      [95, 1124.5],
    ];
    for (const [age, kcal] of women) {
      const got = oxfordHenry(55, age, "female");
      if (kcal === null) expect(got).toBeNull();
      else expect(got).toBeCloseTo(kcal, 9);
    }
  });

  it("Katch-McArdle and Cunningham (1980), from lean mass", () => {
    // 370 + 21.6 × 64 = 370 + 1382.4
    expect(katchMcArdle(64)).toBeCloseTo(1752.4, 9);
    // 500 + 22 × 64 = 500 + 1408
    expect(cunningham(64)).toBe(1908);
  });
});

describe("age", () => {
  it("counts whole years, turning over on the birthday", () => {
    expect(ageOn("2008-12-03", "2026-12-02")).toBe(17);
    expect(ageOn("2008-12-03", "2026-12-03")).toBe(18);
    expect(ageOn("2008-02-29", "2026-02-28")).toBe(17);
    expect(ageOn("2008-02-29", "2026-03-01")).toBe(18);
  });
});

const DAY = "2026-12-02";

/** A man of 30 on DAY: 80 kg, 180 cm. Mifflin-St Jeor gives 1,780. */
const him = (settings: Partial<CalculationSettings> = {}, more: Partial<EnergyInput> = {}) =>
  energyTarget({
    day: DAY,
    birthDate: "1996-06-15",
    sex: "male",
    heightCm: 180,
    weightKg: 80,
    bodyFatPercent: null,
    settings: { ...DEFAULT_CALCULATION_SETTINGS, ...settings },
    ...more,
  });

/** A woman of 40 on DAY: 60 kg, 165 cm. Mifflin-St Jeor gives 1,270.25. */
const her = (settings: Partial<CalculationSettings> = {}, more: Partial<EnergyInput> = {}) =>
  energyTarget({
    day: DAY,
    birthDate: "1986-01-10",
    sex: "female",
    heightCm: 165,
    weightKg: 60,
    bodyFatPercent: null,
    settings: { ...DEFAULT_CALCULATION_SETTINGS, ...settings },
    ...more,
  });

function calculated(result: ReturnType<typeof energyTarget>) {
  if (result.calculation.kind !== "calculated") throw new Error("expected a calculation");
  return result.calculation;
}

describe("the target, step by step", () => {
  it("is resting energy times the activity multiplier for a new member", () => {
    const result = him();
    expect(result.age).toBe(30);
    expect(calculated(result).resting).toEqual({
      formula: "mifflin",
      weightKg: 80,
      heightCm: 180,
      age: 30,
      leanKg: null,
      kcal: 1780,
      measured: null,
    });
    // 1780 × 1.2
    expect(calculated(result).activity).toEqual({ level: "sitting", multiplier: 1.2, kcal: 2136 });
    expect(result.target).toBe(2136);
    expect(result.setBy).toBe("goal");
  });

  it("applies each goal mode to the expenditure", () => {
    // Active: 1780 × 1.55 = 2759.
    const cases: [Partial<CalculationSettings>, number][] = [
      [{ mode: "maintain" }, 2759],
      [{ mode: "loseGently" }, 2483.1], // 2759 − 275.9
      [{ mode: "loseSteadily" }, 2207.2], // 2759 − 551.8
      [{ mode: "gainGently" }, 2896.95], // 2759 + 137.95
      [{ mode: "gainSteadily" }, 3034.9], // 2759 + 275.9
      [{ mode: "custom", customPercent: -25 }, 2069.25], // 2759 − 689.75
      [{ mode: "custom", customPercent: 15 }, 3172.85], // 2759 + 413.85
      [{ mode: "weekly", weeklyKg: 0.5 }, 3309], // 2759 + 0.5 × 7700 / 7 = 2759 + 550
      [{ mode: "weekly", weeklyKg: -0.5 }, 2209], // 2759 − 550
    ];
    for (const [settings, kcal] of cases) {
      const result = him({ activity: "active", ...settings });
      expect(result.target).toBeCloseTo(kcal, 9);
      expect(result.setBy).toBe("goal");
    }
    // A weekly change says what percentage it comes to: 550 / 2759.
    const weekly = calculated(him({ activity: "active", mode: "weekly", weeklyKg: 0.5 }));
    expect(weekly.goal.changeKcal).toBe(550);
    expect(weekly.goal.percent).toBeCloseTo((550 / 2759) * 100, 9);
  });

  it("uses each activity multiplier", () => {
    const expected = { sitting: 2136, light: 2447.5, active: 2759, very: 3070.5, extreme: 3382 };
    for (const [activity, kcal] of Object.entries(expected)) {
      expect(him({ activity: activity as CalculationSettings["activity"] }).target).toBeCloseTo(
        kcal,
        9,
      );
    }
  });
});

describe("the safety floor", () => {
  // Her losing steadily: 1270.25 × 1.2 = 1524.3; less 20% is 1219.44.
  it("standard: raises the target to resting energy when that is the higher", () => {
    const result = her({ mode: "loseSteadily" });
    expect(calculated(result).floor).toEqual({
      setting: "standard",
      kcal: 1270.25,
      moved: { from: expect.closeTo(1219.44, 9), to: 1270.25, by: "resting" },
    });
    expect(result.target).toBe(1270.25);
    expect(result.setBy).toBe("floor");
  });

  it("standard: raises it to the fixed minimum when that is the higher", () => {
    // A woman of 60 on DAY, 45 kg, 150 cm: 450 + 937.5 − 300 − 161 = 926.5;
    // × 1.2 = 1111.8, under 1,200.
    const result = energyTarget({
      day: DAY,
      birthDate: "1966-06-01",
      sex: "female",
      heightCm: 150,
      weightKg: 45,
      bodyFatPercent: null,
      settings: DEFAULT_CALCULATION_SETTINGS,
    });
    expect(calculated(result).floor.moved).toEqual({
      from: expect.closeTo(1111.8, 9),
      to: 1200,
      by: "minimum",
    });
    expect(result.standardFloor).toEqual({ kcal: 1200, by: "minimum" });
    expect(result.setBy).toBe("floor");
  });

  it("gives a member with no sex the lower minimum", () => {
    // Katch-McArdle needs no sex: 50 kg at 30% fat is 35 kg lean; 370 + 21.6 × 35 = 1126;
    // × 1.2 = 1351.2; less 20% is 1080.96, raised to 1,200.
    const result = energyTarget({
      day: DAY,
      birthDate: null,
      sex: null,
      heightCm: null,
      weightKg: 50,
      bodyFatPercent: 30,
      settings: { ...DEFAULT_CALCULATION_SETTINGS, formula: "katch", mode: "loseSteadily" },
    });
    expect(calculated(result).resting).toMatchObject({ leanKg: 35, kcal: expect.closeTo(1126, 9) });
    expect(calculated(result).floor.moved).toEqual({
      from: expect.closeTo(1080.96, 9),
      to: 1200,
      by: "minimum",
    });
  });

  it("custom: raises the target to the member's number, and keeps the standard figure", () => {
    const result = her({ mode: "loseSteadily", floor: "custom", floorKcal: 1300 });
    expect(calculated(result).floor.moved).toEqual({
      from: expect.closeTo(1219.44, 9),
      to: 1300,
      by: "custom",
    });
    expect(result.target).toBe(1300);
    expect(result.standardFloor).toEqual({ kcal: 1270.25, by: "resting" });
  });

  it("off: leaves the target where the goal mode put it, and keeps the standard figure", () => {
    const result = her({ mode: "loseSteadily", floor: "off" });
    expect(calculated(result).floor).toEqual({ setting: "off", kcal: null, moved: null });
    expect(result.target).toBeCloseTo(1219.44, 9);
    expect(result.setBy).toBe("goal");
    expect(result.standardFloor).toEqual({ kcal: 1270.25, by: "resting" });
  });

  it("does not move a target already above it", () => {
    expect(calculated(her()).floor.moved).toBeNull();
  });
});

describe("what is missing", () => {
  it("names each input a formula needs and the member has not given, and gives no number", () => {
    const noHeight = him({}, { heightCm: null });
    expect(noHeight.calculation).toEqual({
      kind: "missing",
      formula: "mifflin",
      missing: ["height"],
    });
    expect(noHeight.target).toBeNull();
    expect(noHeight.setBy).toBeNull();

    expect(him({ formula: "harris" }, { birthDate: null, sex: null }).calculation).toEqual({
      kind: "missing",
      formula: "harris",
      missing: ["birthDate", "sex"],
    });
    expect(him({ formula: "oxford" }, { weightKg: null }).calculation).toMatchObject({
      missing: ["weight"],
    });
    expect(him({ formula: "cunningham" }).calculation).toMatchObject({ missing: ["bodyFat"] });
  });

  it("uses Katch-McArdle and Cunningham once body fat is given", () => {
    // 80 kg at 20% is 64 kg lean.
    expect(him({ formula: "katch" }, { bodyFatPercent: 20 }).target).toBeCloseTo(1752.4 * 1.2, 9);
    expect(him({ formula: "cunningham" }, { bodyFatPercent: 20 }).target).toBeCloseTo(
      1908 * 1.2,
      9,
    );
  });

  it("standard floor is the minimum alone with no resting energy", () => {
    expect(him({}, { heightCm: null }).standardFloor).toEqual({ kcal: 1500, by: "minimum" });
  });
});

describe("a typed goal", () => {
  it("is used as typed and skips the calculation, which stays for comparison", () => {
    const result = him({}, { energy: { kind: "typed", kcal: 2500 } });
    expect(result.target).toBe(2500);
    expect(result.setBy).toBe("typed");
    expect(result.typed).toEqual({ kcal: 2500, underFloor: false, raisedTo: null });
    expect(calculated(result).calculated).toBe(2136);
  });

  it("is not changed under the floor at 18 or over, and says so", () => {
    const result = her({}, { energy: { kind: "typed", kcal: 1000 } });
    expect(result.target).toBe(1000);
    expect(result.typed).toEqual({ kcal: 1000, underFloor: true, raisedTo: null });
    expect(result.setBy).toBe("typed");
  });

  it("gives a target even when the calculation has what it needs missing", () => {
    expect(him({}, { heightCm: null, energy: { kind: "typed", kcal: 2200 } }).target).toBe(2200);
  });
});

describe("a member under 18", () => {
  // A boy of 16 on DAY, 60 kg, 175 cm. Oxford 10 to 18: 18.4 × 60 + 581 = 1685.
  const boy = (settings: Partial<CalculationSettings> = {}, more: Partial<EnergyInput> = {}) =>
    energyTarget({
      day: DAY,
      birthDate: "2010-06-01",
      sex: "male",
      heightCm: 175,
      weightKg: 60,
      bodyFatPercent: null,
      settings: { ...DEFAULT_CALCULATION_SETTINGS, ...settings },
      ...more,
    });

  it("uses Oxford (Henry), no loss and the standard floor, whatever was saved", () => {
    const result = boy({ formula: "mifflin", mode: "loseSteadily", floor: "off" });
    expect(result.under18).toBe(true);
    expect(result.held).toEqual(["formula", "mode", "floor"]);
    const calc = calculated(result);
    expect(calc.resting).toMatchObject({ formula: "oxford", heightCm: null, kcal: 1685 });
    expect(calc.goal).toMatchObject({ mode: "maintain", changeKcal: 0 });
    expect(calc.floor.setting).toBe("standard");
    expect(result.target).toBe(2022); // 1685 × 1.2
  });

  it("holds a custom or weekly loss, and allows a gain", () => {
    expect(boy({ formula: "oxford", mode: "custom", customPercent: -5 }).held).toEqual(["mode"]);
    expect(boy({ formula: "oxford", mode: "weekly", weeklyKg: -0.25 }).held).toEqual(["mode"]);
    const gain = boy({ formula: "oxford", mode: "custom", customPercent: 10 });
    expect(gain.held).toEqual([]);
    expect(gain.target).toBeCloseTo(2022 * 1.1, 9);
  });

  it("raises a typed goal under the floor to it", () => {
    const result = boy({ formula: "oxford" }, { energy: { kind: "typed", kcal: 1500 } });
    expect(result.typed).toEqual({ kcal: 1500, underFloor: true, raisedTo: 1685 });
    expect(result.target).toBe(1685);
    expect(result.setBy).toBe("floor");
  });

  it("opens the choices on the 18th birthday, and not the day before", () => {
    const born = "2008-12-02";
    const on = (day: string) =>
      energyTarget({
        day,
        birthDate: born,
        sex: "male",
        heightCm: 175,
        weightKg: 60,
        bodyFatPercent: null,
        settings: { ...DEFAULT_CALCULATION_SETTINGS, mode: "loseGently" },
      });
    expect(on("2026-12-01").held).toEqual(["formula", "mode"]);
    const eighteen = on("2026-12-02");
    expect(eighteen.held).toEqual([]);
    // 10 × 60 + 6.25 × 175 − 5 × 18 + 5 = 600 + 1093.75 − 90 + 5 = 1608.75; × 1.2 × 0.9
    expect(eighteen.target).toBeCloseTo(1608.75 * 1.2 * 0.9, 9);
  });

  it("gives no formula target under 10, and uses a typed goal as typed", () => {
    const child = energyTarget({
      day: DAY,
      birthDate: "2018-01-01",
      sex: "female",
      heightCm: 125,
      weightKg: 25,
      bodyFatPercent: null,
      settings: { ...DEFAULT_CALCULATION_SETTINGS, formula: "oxford" },
    });
    expect(child.calculation).toEqual({ kind: "tooYoung" });
    expect(child.target).toBeNull();
    const typed = energyTarget({
      day: DAY,
      birthDate: "2018-01-01",
      sex: "female",
      heightCm: 125,
      weightKg: 25,
      bodyFatPercent: null,
      settings: { ...DEFAULT_CALCULATION_SETTINGS, formula: "oxford" },
      energy: { kind: "typed", kcal: 1100 },
    });
    expect(typed.typed).toEqual({ kcal: 1100, underFloor: false, raisedTo: null });
    expect(typed.target).toBe(1100);
    expect(typed.setBy).toBe("typed");
  });

  it("refuses saving what is not offered, and allows it at 18 or with no birth date", () => {
    const settings = {
      ...DEFAULT_CALCULATION_SETTINGS,
      mode: "loseGently" as const,
      floor: "off" as const,
    };
    expect(settingsNotOffered(settings, 17)).toEqual(["formula", "mode", "floor"]);
    expect(settingsNotOffered({ ...settings, formula: "oxford" }, 17)).toEqual(["mode", "floor"]);
    expect(settingsNotOffered(settings, 18)).toEqual([]);
    expect(settingsNotOffered(settings, null)).toEqual([]);
  });
});

describe("macros", () => {
  it("from percentages, at 4, 4 and 9 kcal a gram of the target", () => {
    const goal = { macroMode: "percent" as const, macros: { protein: 20, carbs: 50, fat: 30 } };
    // 2000 × 20% / 4, 2000 × 50% / 4, 2000 × 30% / 9
    expect(macroGrams(goal, 2000)).toEqual({ protein: 100, carbs: 250, fat: 600 / 9 });
    expect(macroGrams(goal, null)).toBeNull();
  });

  it("in grams, as entered, with or without a target", () => {
    const goal = { macroMode: "grams" as const, macros: { protein: 150, carbs: 200, fat: 70 } };
    expect(macroGrams(goal, 2000)).toEqual(goal.macros);
    expect(macroGrams(goal, null)).toEqual(goal.macros);
  });
});

describe("purity", () => {
  it("reads nothing but its input, and changes none of it", () => {
    const input: EnergyInput = Object.freeze({
      day: DAY,
      birthDate: "1996-06-15",
      sex: "male",
      heightCm: 180,
      weightKg: 80,
      bodyFatPercent: null,
      settings: Object.freeze({ ...DEFAULT_CALCULATION_SETTINGS, mode: "loseGently" }),
    });
    expect(energyTarget(input)).toEqual(energyTarget(input));
  });
});
