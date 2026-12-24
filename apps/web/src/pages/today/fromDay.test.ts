import {
  addDays,
  type DayGoal,
  type DayResponse,
  DEFAULT_CALCULATION_SETTINGS,
  DEFAULT_SETTINGS,
  type DiaryEntry,
  type EnergyTarget,
  energyTarget,
  NEW_MEMBER_GOAL,
} from "@fitnessflare/schema";
import { describe, expect, it } from "vitest";
import { FOODS, MOCK_DAYS } from "../../mock/today";
import { breakdownFrom, breakdownOf, coachFor, mealsOf, todayDay } from "./fromDay";

// T1.15: the day view as Today draws it.

const yoghurtLast = {
  food: FOODS.yoghurt,
  quantity: 250,
  measure: { kind: "unit", unit: "g" },
} as const;

describe("the coach on Today", () => {
  // The mock days' findings were worked out by hand from feature spec §3.3 (T1.2).
  it.each(Object.entries(MOCK_DAYS))("gives the finding worked out by hand: %s", (name, day) => {
    const recent = name === "middayNoSuggestion" ? [] : [yoghurtLast];
    const { coach: expected, ...rest } = day;
    // Nothing logged: the line is not drawn, whatever the rules would say.
    const found = coachFor(rest, recent);
    expect(found).toEqual(day.meals.every((m) => m.items.length === 0) ? null : expected);
  });
});

const T = "2026-11-30T12:00:00.000Z";
const id = (n: number) => `0190b000-0000-7000-8000-${String(n).padStart(12, "0")}`;
const type = (n: number, name: string, sort: number, hidden = false) => ({
  id: id(n),
  name,
  systemKey: null,
  defaultTime: null,
  sort,
  hidden,
  version: 1,
  createdAt: T,
  updatedAt: T,
});

function entry(n: number, mealTypeId: string, fields: Partial<DiaryEntry> = {}): DiaryEntry {
  return {
    id: id(100 + n),
    localDate: "2026-11-30",
    mealTypeId,
    sort: n,
    foodId: id(200 + n),
    mealLogId: null,
    meal: null,
    name: `Food ${n}`,
    brand: null,
    quantity: 100,
    measure: { kind: "unit", unit: "g" },
    factor: 1,
    snapshot: {
      basis: { amount: 100, unit: "g" },
      nutrients: { energy: 100, protein: 5 },
      portions: [],
    },
    totals: { energy: 100, protein: 5 },
    note: null,
    loggedAt: T,
    version: 1,
    createdAt: T,
    updatedAt: T,
    ...fields,
  };
}

const energy = (fields: Partial<EnergyTarget>): EnergyTarget => ({
  age: 41,
  under18: false,
  held: [],
  standardFloor: { kcal: 1800, by: "resting" },
  calculation: {
    kind: "calculated",
    resting: {
      formula: "mifflin",
      weightKg: 80,
      heightCm: 178,
      age: 41,
      leanKg: null,
      kcal: 1800,
      measured: null,
    },
    activity: { level: "light", multiplier: 1.375, kcal: 2475 },
    adaptive: null,
    expenditure: 2475,
    goal: { mode: "loseGently", percent: -10, changeKcal: -247.5, kcal: 2227.5 },
    exercise: {
      setting: "none",
      items: [],
      totalKcal: 0,
      addedKcal: 0,
      notApplied: null,
      kcal: 2227.5,
    },
    shift: { weekday: "monday", percent: 0, changeKcal: 0, notApplied: null, kcal: 2227.5 },
    floor: { setting: "standard", kcal: 1800, moved: null },
    calculated: 2227.5,
  },
  typed: null,
  target: 2227.5,
  setBy: "goal",
  ...fields,
});

const goal = (fields: Partial<DayGoal> = {}): DayGoal => ({
  values: NEW_MEMBER_GOAL,
  source: { kind: "usual", since: null },
  energy: energy({}),
  macros: { protein: 111, carbs: 278, fat: 74 },
  ...fields,
});

describe("the day view on Today", () => {
  const breakfast = type(1, "Breakfast", 0);
  const lunch = type(2, "Lunch", 1);
  const supper = type(3, "Supper", 2, true);
  const brunch = type(4, "Brunch", 3, true);
  const logId = id(900);

  const day: DayResponse = {
    date: "2026-11-30",
    mealTypes: [lunch, supper, breakfast, brunch],
    entries: [
      entry(1, breakfast.id),
      entry(2, lunch.id, { mealLogId: logId, meal: { id: null, name: "Lunch box", servings: 1 } }),
      entry(3, lunch.id),
      entry(4, lunch.id, { mealLogId: logId, meal: { id: null, name: "Lunch box", servings: 1 } }),
      entry(5, supper.id),
    ],
    water: {
      entries: [
        {
          id: id(50),
          profileId: id(0),
          localDate: "2026-11-30",
          amountMl: 450,
          containerId: id(60),
          loggedAt: T,
          createdByMemberId: id(0),
          version: 1,
          createdAt: T,
          updatedAt: T,
        },
      ],
      totalMl: 450,
      containers: [
        {
          id: id(60),
          name: "Bottle",
          volumeMl: 500,
          hydrationFactor: 0.9,
          sort: 0,
          version: 1,
          createdAt: T,
          updatedAt: T,
        },
      ],
    },
    totals: { energy: 500, protein: 25 },
    goal: goal({
      values: {
        ...NEW_MEMBER_GOAL,
        others: [{ key: `custom:${id(70)}`, amount: 250 }],
        waterMl: 2000,
      },
    }),
    customNutrients: [
      {
        id: id(70),
        key: `custom:${id(70)}`,
        name: "Omega-3",
        unit: "mg",
        sort: 0,
        version: 1,
        createdAt: T,
        updatedAt: T,
      },
    ],
  };

  it("draws a card per meal type in order, a hidden one only with entries, a logged meal as one row", () => {
    const meals = mealsOf(day);
    expect(meals.map((m) => m.name)).toEqual(["Breakfast", "Lunch", "Supper"]);
    const lunchItems = meals[1]?.items ?? [];
    expect(lunchItems.map((i) => i.kind)).toEqual(["meal", "entry"]);
    const box = lunchItems[0];
    expect(box?.kind === "meal" ? [box.name, box.entries.length] : null).toEqual(["Lunch box", 2]);
  });

  it("gives the target, the goals in their units, the water and its containers", () => {
    const shaped = todayDay({
      day,
      settings: {
        ...DEFAULT_SETTINGS,
        shown: ["protein", "fiber", `custom:${id(70)}`, `custom:${id(71)}`],
      },
      today: "2026-11-30",
      timeZone: "America/New_York",
      recent: [],
    });
    expect(shaped.target).toBe(2227.5);
    expect(shaped.goals).toEqual({ protein: 111, carbs: 278, fat: 74, [`custom:${id(70)}`]: 250 });
    // The macros are always on the card; a deleted custom nutrient is not shown.
    expect(shaped.shown).toEqual(["fiber", `custom:${id(70)}`]);
    expect(shaped.nutrients.at(-1)).toMatchObject({
      name: "Omega-3",
      group: "custom",
      direction: "minimum",
    });
    expect(shaped.water).toEqual({
      entries: [{ id: id(50), loggedAt: T, amountMl: 450, container: "Bottle" }],
      goalMl: 2000,
      containers: [{ id: id(60), name: "Bottle", sizeMl: 500, countsAs: 0.9 }],
    });
    expect(shaped.units).toEqual(DEFAULT_SETTINGS.units);
  });

  it("follows the member's directions", () => {
    const shaped = todayDay({
      day,
      settings: { ...DEFAULT_SETTINGS, directions: { protein: "target" } },
      today: "2026-11-30",
      timeZone: "UTC",
      recent: [],
    });
    expect(shaped.nutrients.find((n) => n.key === "protein")?.direction).toBe("target");
  });
});

describe("the breakdown", () => {
  it("is the calculation when the goal's energy is calculated, whatever set the goal", () => {
    expect(breakdownOf(goal({ source: { kind: "day" } }), "2026-11-30", "UTC")?.source).toEqual({
      kind: "calculated",
    });
  });

  it("names what set the target when energy was typed", () => {
    const typed = { ...NEW_MEMBER_GOAL, energy: { kind: "typed" as const, kcal: 2000 } };
    expect(breakdownOf(goal({ values: typed }), "2026-11-30", "UTC")?.source).toEqual({
      kind: "typed",
    });
    expect(
      breakdownOf(goal({ values: typed, source: { kind: "day" } }), "2026-11-30", "UTC")?.source,
    ).toEqual({
      kind: "day",
    });
    expect(
      breakdownOf(
        goal({ values: typed, source: { kind: "weekly", presetId: id(5), name: "Training" } }),
        "2026-11-30",
        "UTC",
      )?.source,
    ).toEqual({ kind: "weekly", preset: "Training" });
  });

  it("is absent with nothing calculated", () => {
    expect(
      breakdownOf(
        goal({ energy: energy({ calculation: { kind: "tooYoung" }, target: null }) }),
        "2026-11-30",
        "UTC",
      ),
    ).toBeNull();
  });
});

describe("the adaptive lines of the breakdown (T2.21)", () => {
  const DAY = "2026-12-12";
  const target = (
    settings: Partial<typeof DEFAULT_CALCULATION_SETTINGS>,
    measuredResting: { date: string; kcal: number } | null = null,
  ) =>
    energyTarget({
      day: DAY,
      birthDate: "1985-04-02",
      sex: "male",
      heightCm: 178,
      weightKg: 80,
      bodyFatPercent: null,
      settings: { ...DEFAULT_CALCULATION_SETTINGS, ...settings },
      adaptive: {
        days: Array.from({ length: 28 }, (_, i) => ({ date: addDays(DAY, -28 + i), kcal: 2300 })),
        weights: Array.from({ length: 10 }, (_, i) => ({
          date: addDays(DAY, -28 + 3 * i),
          kg: 82 - 0.1 * i,
        })),
      },
      measuredResting,
    });

  it("words a loss as a negative trend, the estimate the mean less it", () => {
    const b = breakdownFrom(target({ expenditure: "adaptive" }), DAY, "UTC");
    const e = b?.expenditure;
    if (e?.kind !== "estimate") throw new Error("expected an estimate");
    expect(e.before).toBe(DAY);
    expect(e.kgPerWeek).toBeLessThan(0);
    expect(e.trendKcal).toBeLessThan(0);
    expect(e.estimateKcal).toBeCloseTo(e.meanKcal - e.trendKcal, 9);
    expect(e.have).toEqual({ days: 28, weights: 10, spanDays: 27 });
  });

  it("leaves both out with the formula and the switch off", () => {
    const b = breakdownFrom(target({}), DAY, "UTC");
    expect(b?.expenditure).toBeUndefined();
    expect(b?.measured).toBeUndefined();
  });

  it("gives a measured reading used, run out, or none yet", () => {
    const used = breakdownFrom(
      target({ measuredResting: true }, { date: "2026-12-01", kcal: 1700 }),
      DAY,
      "UTC",
    );
    expect(used?.measured).toMatchObject({ kind: "used", kcal: 1700, date: "2026-12-01" });
    const old = breakdownFrom(
      target({ measuredResting: true }, { date: "2026-08-01", kcal: 1700 }),
      DAY,
      "UTC",
    );
    expect(old?.measured).toEqual({ kind: "ranOut", date: "2026-08-01" });
    const none = breakdownFrom(target({ measuredResting: true }), DAY, "UTC");
    expect(none?.measured).toEqual({ kind: "none" });
  });
});

describe("the exercise and weekday lines of the breakdown (T3.25)", () => {
  const DAY = "2026-12-14"; // a Monday
  const target = (
    settings: Partial<typeof DEFAULT_CALCULATION_SETTINGS>,
    extra: { typed?: number; fromPreset?: boolean } = {},
  ) =>
    energyTarget({
      day: DAY,
      birthDate: "1985-04-02",
      sex: "male",
      heightCm: 178,
      weightKg: 80,
      bodyFatPercent: null,
      settings: { ...DEFAULT_CALCULATION_SETTINGS, ...settings },
      energy: extra.typed === undefined ? undefined : { kind: "typed", kcal: extra.typed },
      fromPreset: extra.fromPreset,
      exercise: {
        activities: [
          {
            id: id(1),
            name: null,
            sport: "run",
            startedAt: "2026-12-14T12:00:00Z",
            movingS: 1800,
            energyKcal: null,
            energySource: null,
          },
          {
            id: id(2),
            name: "Ride to work",
            sport: "ride",
            startedAt: "2026-12-14T15:00:00Z",
            movingS: 1800,
            energyKcal: 300,
            energySource: "device",
          },
        ],
        workouts: [],
      },
    });

  it("lists each item with its kind, names an unnamed one for its part of the day, and adds half", () => {
    const b = breakdownFrom(target({ exercise: "half" }), DAY, "America/New_York");
    expect(b?.exercise?.choice).toBe("half");
    expect(b?.exercise?.items.map((item) => [item.name, item.kind])).toEqual([
      ["Morning run", "estimated"],
      ["Ride to work", "device"],
    ]);
    const day = b?.exercise?.dayKcal ?? 0;
    expect(day).toBeGreaterThan(300);
    expect(b?.exercise?.addedKcal).toBeCloseTo(day / 2, 9);
    expect(b?.kept).toBeUndefined();
  });

  it("draws the shift as the day's percentage and the target after it", () => {
    const b = breakdownFrom(target({ weekdayShift: [-10, 0, 0, 0, 0, 0, 10] }), DAY, "UTC");
    expect(b?.exercise).toBeUndefined();
    expect(b?.shift?.weekday).toBe("monday");
    expect(b?.shift?.percent).toBe(-10);
    expect(b?.shift?.kcal).toBeCloseTo((b?.goal.kcal ?? 0) * 0.9, 9);
  });

  it("draws neither on a typed goal or a preset's day, and says they were kept out", () => {
    for (const extra of [{ typed: 2000 }, { fromPreset: true }]) {
      const b = breakdownFrom(
        target({ exercise: "all", weekdayShift: [-10, 0, 0, 0, 0, 0, 10] }, extra),
        DAY,
        "UTC",
      );
      expect(b?.exercise).toBeUndefined();
      expect(b?.shift).toBeUndefined();
      expect(b?.kept).toBe(true);
    }
  });
});
