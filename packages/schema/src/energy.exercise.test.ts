import { describe, expect, it } from "vitest";
import { METS } from "./activityEnergy";
import { addDays, type LocalDate, WEEKDAYS, weekdayOf } from "./dates";
import {
  CalculationSettings,
  type DayExercise,
  DEFAULT_CALCULATION_SETTINGS,
  type EnergyInput,
  energyTarget,
  exerciseItems,
  exerciseWithAdaptive,
  settingsNotOffered,
  spreadShift,
  WeekdayShift,
} from "./energy";

// Exercise in the energy target (T3.20; Phase 3 plan §11.2, feature spec
// §73). Every expected number is worked by hand in the comment beside it.
//
// The member: a man of 36 (born 1 Jan 1990), 180 cm, 80 kg, Mifflin-St Jeor,
// mostly sitting. Resting energy 10 × 80 + 6.25 × 180 − 5 × 36 + 5 =
// 800 + 1125 − 180 + 5 = 1750; times 1.2 = 2100. The standard floor is the
// higher of 1750 and 1500: 1750.

/** A Wednesday: 1 Jan 2026 is a Thursday, and 4 Mar is the 63rd day, 62 days (8 weeks and 6 days) on. */
const WEDNESDAY = "2026-03-04";
const MONDAY = "2026-03-02";

const activity = (
  over: Partial<DayExercise["activities"][number]> = {},
): DayExercise["activities"][number] => ({
  id: "01900000-0000-7000-8000-000000000001",
  name: null,
  sport: "ride",
  startedAt: `${WEDNESDAY}T07:00:00.000Z`,
  movingS: 3600,
  energyKcal: 300,
  energySource: "device",
  ...over,
});

/** A device's 300 kcal ride and a 100 kcal walk the member typed: 400 kcal. */
const DAY_OF_400: DayExercise = {
  activities: [
    activity(),
    activity({
      id: "01900000-0000-7000-8000-000000000002",
      sport: "walk",
      startedAt: `${WEDNESDAY}T18:00:00.000Z`,
      energyKcal: 100,
      energySource: "typed",
    }),
  ],
  workouts: [],
};

function input(over: Partial<EnergyInput> = {}, settings: Partial<CalculationSettings> = {}) {
  return {
    day: WEDNESDAY,
    birthDate: "1990-01-01",
    sex: "male",
    heightCm: 180,
    weightKg: 80,
    bodyFatPercent: null,
    settings: { ...DEFAULT_CALCULATION_SETTINGS, ...settings },
    ...over,
  } satisfies EnergyInput;
}

function calculated(over: Partial<EnergyInput> = {}, settings: Partial<CalculationSettings> = {}) {
  const target = energyTarget(input(over, settings));
  if (target.calculation.kind !== "calculated") throw new Error("expected a calculation");
  return { target, calc: target.calculation };
}

describe("the day's exercise energy", () => {
  it("is each activity's own figure where there is one, and the estimate otherwise", () => {
    const items = exerciseItems(
      {
        activities: [
          activity(),
          // An estimate: 30 minutes of running at 80 kg.
          activity({
            id: "01900000-0000-7000-8000-000000000003",
            sport: "run",
            movingS: 1800,
            energyKcal: null,
            energySource: "estimate",
            startedAt: `${WEDNESDAY}T06:00:00.000Z`,
          }),
          // "Other" with no figure has no estimate and counts nothing.
          activity({
            id: "01900000-0000-7000-8000-000000000004",
            sport: "other",
            energyKcal: null,
            energySource: "estimate",
            startedAt: `${WEDNESDAY}T20:00:00.000Z`,
          }),
        ],
        workouts: [
          {
            id: "01900000-0000-7000-8000-000000000005",
            name: "Upper body",
            kind: "strength",
            startedAt: `${WEDNESDAY}T12:00:00.000Z`,
            durationS: 2700,
          },
        ],
      },
      80,
    );
    // In the order they were done.
    expect(items.map((item) => [item.kind, item.of, item.source])).toEqual([
      ["activity", "run", "estimate"],
      ["activity", "ride", "device"],
      ["workout", "strength", "estimate"],
      ["activity", "other", null],
    ]);
    // (equivalent − 1) × 80 kg × hours, with the equivalent the shared table holds.
    const run = METS.run?.met ?? 0;
    const strength = METS.strength?.met ?? 0;
    expect(items[0]?.kcal).toBeCloseTo((run - 1) * 80 * 0.5, 9);
    expect(items[1]?.kcal).toBe(300);
    expect(items[2]?.kcal).toBeCloseTo((strength - 1) * 80 * 0.75, 9);
    expect(items[3]?.kcal).toBeNull();
  });

  it("estimates nothing with no weight, and keeps a device's or a typed figure", () => {
    const items = exerciseItems(
      {
        activities: [activity({ energyKcal: null, energySource: "estimate" }), activity()],
        workouts: [],
      },
      null,
    );
    expect(items.map((item) => item.kcal)).toEqual([null, 300]);
  });
});

describe("earning it back", () => {
  it("adds nothing by default, and lists the day's training for the breakdown", () => {
    const { target, calc } = calculated({ exercise: DAY_OF_400 });
    expect(calc.exercise).toMatchObject({
      setting: "none",
      totalKcal: 400,
      addedKcal: 0,
      notApplied: null,
      kcal: 2100,
    });
    expect(calc.exercise.items).toHaveLength(2);
    expect(target.target).toBe(2100);
  });

  it("adds half: 2100 + 400 ÷ 2 = 2300", () => {
    const { target, calc } = calculated({ exercise: DAY_OF_400 }, { exercise: "half" });
    expect(calc.exercise.addedKcal).toBe(200);
    expect(target.target).toBe(2300);
    expect(target.setBy).toBe("goal");
  });

  it("adds all: 2100 + 400 = 2500", () => {
    expect(calculated({ exercise: DAY_OF_400 }, { exercise: "all" }).target.target).toBe(2500);
  });

  it("comes after the goal mode: losing gently is 2100 − 210 = 1890, then + 400 = 2290", () => {
    const { target, calc } = calculated(
      { exercise: DAY_OF_400 },
      { exercise: "all", mode: "loseGently" },
    );
    expect(calc.goal.kcal).toBe(1890);
    expect(calc.exercise.kcal).toBe(2290);
    expect(target.target).toBe(2290);
  });

  it("comes before the floor: losing steadily is 1680, + 200 is 1880, over the floor of 1750", () => {
    const { target, calc } = calculated(
      { exercise: DAY_OF_400 },
      { exercise: "half", mode: "loseSteadily" },
    );
    expect(calc.floor.moved).toBeNull();
    expect(target.target).toBe(1880);
    // With nothing logged the floor raises 1680 to 1750.
    const none = calculated({}, { exercise: "half", mode: "loseSteadily" });
    expect(none.calc.exercise).toMatchObject({ items: [], totalKcal: 0, addedKcal: 0 });
    expect(none.calc.floor.moved).toEqual({ from: 1680, to: 1750, by: "resting" });
    expect(none.target.target).toBe(1750);
  });

  it("does not change a typed goal, and says so", () => {
    const target = energyTarget(
      input({ exercise: DAY_OF_400, energy: { kind: "typed", kcal: 2000 } }, { exercise: "all" }),
    );
    expect(target.target).toBe(2000);
    const calc = target.calculation;
    if (calc.kind !== "calculated") throw new Error("expected a calculation");
    expect(calc.exercise).toMatchObject({ addedKcal: 0, notApplied: "typed", totalKcal: 400 });
  });

  it("does not change a preset's day from the weekly plan, and says so", () => {
    const { target, calc } = calculated(
      { exercise: DAY_OF_400, fromPreset: true },
      { exercise: "all" },
    );
    expect(target.target).toBe(2100);
    expect(calc.exercise.notApplied).toBe("preset");
  });

  it("is not added to the adaptive figure, and the two are refused together", () => {
    const settings = { ...DEFAULT_CALCULATION_SETTINGS, exercise: "all", expenditure: "adaptive" };
    expect(exerciseWithAdaptive(CalculationSettings.parse(settings))).toBe(true);
    expect(exerciseWithAdaptive({ ...DEFAULT_CALCULATION_SETTINGS, exercise: "all" })).toBe(false);
    expect(exerciseWithAdaptive({ ...DEFAULT_CALCULATION_SETTINGS, expenditure: "adaptive" })).toBe(
      false,
    );
    const { calc } = calculated(
      { exercise: DAY_OF_400 },
      { exercise: "all", expenditure: "adaptive" },
    );
    expect(calc.exercise).toMatchObject({ addedKcal: 0, notApplied: "adaptive" });
  });

  it("is offered under 18, since it only raises: Oxford's 1869 × 1.2 = 2242.8, + 300 = 2542.8", () => {
    // A boy of 17 (born 1 Jan 2009), 70 kg: Oxford is 18.4 × 70 + 581 = 1869.
    const settings = {
      ...DEFAULT_CALCULATION_SETTINGS,
      formula: "oxford",
      exercise: "all",
    } as const;
    expect(settingsNotOffered(settings, 17)).toEqual([]);
    const target = energyTarget({
      ...input({
        birthDate: "2009-01-01",
        weightKg: 70,
        exercise: { ...DAY_OF_400, activities: [activity()] },
      }),
      settings,
    });
    expect(target.under18).toBe(true);
    expect(target.target).toBeCloseTo(2542.8, 9);
  });

  it("reads as none in settings saved before it", () => {
    const { exercise, weekdayShift, ...before } = DEFAULT_CALCULATION_SETTINGS;
    const read = CalculationSettings.parse(before);
    expect(read.exercise).toBe("none");
    expect(read.weekdayShift).toEqual([0, 0, 0, 0, 0, 0, 0]);
    expect(exercise).toBe("none");
    expect(weekdayShift).toEqual([0, 0, 0, 0, 0, 0, 0]);
  });
});

describe("different days of the week", () => {
  const SHIFT = [-5, -5, 10, 0, 0, 0, 0];

  it("moves the day by its percentage of the target after the goal mode: 2100 + 10% = 2310", () => {
    const { target, calc } = calculated({}, { weekdayShift: SHIFT });
    expect(calc.shift).toMatchObject({ weekday: "wednesday", percent: 10, notApplied: null });
    expect(calc.shift.changeKcal).toBeCloseTo(210, 9);
    expect(target.target).toBeCloseTo(2310, 9);
  });

  it("does not shift exercise: 2100 + 200 + 210 = 2510", () => {
    const { target } = calculated(
      { exercise: DAY_OF_400 },
      { weekdayShift: SHIFT, exercise: "half" },
    );
    expect(target.target).toBeCloseTo(2510, 9);
  });

  it("leaves the week's total unchanged", () => {
    const shift = [10, 10, -5, -5, -5, -5, 0];
    let shifted = 0;
    let plain = 0;
    for (let i = 0; i < 7; i++) {
      const day = addDays(MONDAY, i);
      // The day is each weekday in turn, Monday first.
      expect(weekdayOf(day)).toBe(WEEKDAYS[i]);
      shifted += energyTarget(input({ day }, { weekdayShift: shift, mode: "loseGently" }))
        .target as number;
      plain += energyTarget(input({ day }, { mode: "loseGently" })).target as number;
    }
    // Seven days of 1890.
    expect(plain).toBe(13230);
    expect(shifted).toBeCloseTo(13230, 9);
  });

  it("leaves the week's total unchanged with exercise on some days", () => {
    // No day goes under the floor of 1750: the lowest is 2100 − 10% = 1890.
    const shift = [10, -10, 5, -5, 5, -5, 0];
    let shifted = 0;
    let plain = 0;
    for (let i = 0; i < 7; i++) {
      const day = addDays(MONDAY, i);
      const exercise = i % 2 === 0 ? DAY_OF_400 : null;
      shifted += energyTarget(input({ day, exercise }, { weekdayShift: shift, exercise: "all" }))
        .target as number;
      plain += energyTarget(input({ day, exercise }, { exercise: "all" })).target as number;
    }
    // 7 × 2100 + 4 × 400.
    expect(plain).toBe(16300);
    expect(shifted).toBeCloseTo(16300, 9);
  });

  it("still holds the floor on every day, so the week can come to more", () => {
    // Losing gently, 1890 a day; Monday and Tuesday at −25% are 1417.5, raised to 1750.
    const shift = [-25, -25, 10, 10, 10, 10, 10];
    let total = 0;
    for (let i = 0; i < 7; i++) {
      const day = addDays(MONDAY, i);
      const target = energyTarget(input({ day }, { weekdayShift: shift, mode: "loseGently" }));
      const calc = target.calculation;
      if (calc.kind !== "calculated") throw new Error("expected a calculation");
      expect(target.target as number, day).toBeGreaterThanOrEqual(1750);
      if (i < 2) {
        expect(calc.floor.moved).toEqual({ from: 1417.5, to: 1750, by: "resting" });
        expect(target.setBy).toBe("floor");
      }
      total += target.target as number;
    }
    // 2 × 1750 + 5 × (1890 + 189) = 3500 + 10395 = 13895, over 13230.
    expect(total).toBeCloseTo(13895, 9);
  });

  it("does not shift a typed goal or a preset's day", () => {
    const typed = energyTarget(
      input({ energy: { kind: "typed", kcal: 2000 } }, { weekdayShift: SHIFT }),
    );
    expect(typed.target).toBe(2000);
    const { target, calc } = calculated({ fromPreset: true }, { weekdayShift: SHIFT });
    expect(target.target).toBe(2100);
    expect(calc.shift).toMatchObject({ percent: 10, changeKcal: 0, notApplied: "preset" });
  });

  it("works with the adaptive figure: it moves days and adds nothing", () => {
    const { calc } = calculated({}, { weekdayShift: SHIFT, expenditure: "adaptive" });
    expect(calc.shift.notApplied).toBeNull();
    expect(calc.shift.changeKcal).toBeCloseTo(calc.goal.kcal * 0.1, 9);
  });

  it("is refused under 18 and not applied on such a day", () => {
    const settings = {
      ...DEFAULT_CALCULATION_SETTINGS,
      formula: "oxford",
      weekdayShift: SHIFT,
    } as const;
    expect(settingsNotOffered(settings, 17)).toEqual(["shift"]);
    expect(settingsNotOffered(settings, 18)).toEqual([]);
    expect(settingsNotOffered({ ...settings, weekdayShift: [0, 0, 0, 0, 0, 0, 0] }, 17)).toEqual(
      [],
    );
    const target = energyTarget({
      ...input({ birthDate: "2009-01-01", weightKg: 70 }),
      settings,
    });
    expect(target.held).toEqual(["shift"]);
    expect(target.target).toBeCloseTo(2242.8, 9);
    const calc = target.calculation;
    if (calc.kind !== "calculated") throw new Error("expected a calculation");
    expect(calc.shift).toMatchObject({ changeKcal: 0, notApplied: "under18" });
  });

  it("checks the seven: whole, within a quarter, summing to zero", () => {
    expect(WeekdayShift.safeParse(SHIFT).success).toBe(true);
    expect(WeekdayShift.safeParse([5, 0, 0, 0, 0, 0, 0]).success).toBe(false);
    expect(WeekdayShift.safeParse([26, -26, 0, 0, 0, 0, 0]).success).toBe(false);
    expect(WeekdayShift.safeParse([2.5, -2.5, 0, 0, 0, 0, 0]).success).toBe(false);
    expect(WeekdayShift.safeParse([0, 0, 0, 0, 0, 0]).success).toBe(false);
  });
});

describe("the helper, higher on these days", () => {
  it("spreads the opposite evenly, the rounding from Monday on", () => {
    // 10 spread over six days: 1 each and 4 left, so Monday, Tuesday, Thursday and Friday take 2.
    expect(spreadShift(["wednesday"], 10)).toEqual([-2, -2, 10, -2, -2, -1, -1]);
    // 2 × 15 = 30 over five days: 6 each.
    expect(spreadShift(["saturday", "sunday"], 15)).toEqual([-6, -6, -6, -6, -6, 15, 15]);
    // Lower on a day: +10 over six, in whole percent rounded down, is 2 each, 2 too many,
    // taken back a percent at a time from Monday on.
    expect(spreadShift(["sunday"], -10)).toEqual([1, 1, 2, 2, 2, 2, -10]);
  });

  it("answers nothing it cannot do", () => {
    expect(spreadShift([], 10)).toBeNull();
    expect(spreadShift([...WEEKDAYS], 10)).toBeNull();
    expect(spreadShift(["monday"], 2.5)).toBeNull();
    // Six days at 25 leave −150 for Sunday.
    expect(spreadShift(WEEKDAYS.slice(0, 6), 25)).toBeNull();
    expect(spreadShift(["monday"], 30)).toBeNull();
  });

  it("always gives seven that may be saved", () => {
    for (let n = 1; n < 7; n++) {
      for (let percent = -25; percent <= 25; percent++) {
        const out = spreadShift(WEEKDAYS.slice(0, n), percent);
        if (out !== null) expect(WeekdayShift.safeParse(out).success).toBe(true);
      }
    }
  });
});

describe("a past day", () => {
  it("uses the training it holds now", () => {
    const day: LocalDate = WEDNESDAY;
    const before = calculated({ day, exercise: DAY_OF_400 }, { exercise: "all" }).target.target;
    const after = calculated(
      { day, exercise: { ...DAY_OF_400, activities: [activity()] } },
      { exercise: "all" },
    ).target.target;
    expect([before, after]).toEqual([2500, 2400]);
  });
});
