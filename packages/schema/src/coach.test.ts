import { describe, expect, it } from "vitest";
import { type CoachFood, type CoachInput, coach } from "./coach";

const TODAY = "2026-12-02";

// Per 100 g: yoghurt 59 kcal, 10 g protein; cheese 400 kcal, 25 g protein;
// an apple per one counted, 95 kcal, no protein stated.
const yoghurt: CoachFood = {
  basis: { amount: 100, unit: "g" },
  nutrients: { energy: 59, protein: 10 },
  portions: [],
};
const SLICE = {
  id: "0190a000-0000-7000-8000-000000000001",
  name: "slice",
  plural: "slices",
  size: 20,
  isDefault: true,
};
const cheese: CoachFood = {
  basis: { amount: 100, unit: "g" },
  nutrients: { energy: 400, protein: 25 },
  portions: [SLICE],
};
const apple: CoachFood = {
  basis: { amount: 1, unit: "count", label: "apple", plural: "apples" },
  nutrients: { energy: 95 },
  portions: [],
};

const SHOWN = [
  { key: "protein", direction: "minimum" },
  { key: "carbs", direction: "target" },
  { key: "fat", direction: "target" },
  { key: "fiber", direction: "minimum" },
  { key: "sugars", direction: "maximum" },
  { key: "sodium", direction: "maximum" },
] as const;

/** Every minimum reached and no limit passed. */
const FED = { protein: 120, fiber: 30, sugars: 20, sodium: 1000 };

function day(over: Partial<CoachInput<CoachFood>> = {}): CoachInput<CoachFood> {
  return {
    date: TODAY,
    today: TODAY,
    entries: 3,
    eaten: { energy: 1200, protein: 60, carbs: 150, fat: 40, fiber: 15, sugars: 30, sodium: 1500 },
    target: 2000,
    goals: { protein: 120, carbs: 250, fat: 65, fiber: 30, sugars: 50, sodium: 2300 },
    shown: SHOWN,
    recent: [],
    ...over,
  };
}

describe("the coach's line", () => {
  it("says nothing with no target, no entries, or on a day after today", () => {
    expect(coach(day({ target: null }))).toBeNull();
    expect(coach(day({ entries: 0 }))).toBeNull();
    expect(coach(day({ date: "2026-12-03" }))).toBeNull();
  });

  it("finds energy over by more than 5%, and not at 5%", () => {
    // 2000 × 1.05 = 2100: 2100 is on target, 2101 over by 101.
    expect(coach(day({ eaten: { energy: 2101 } }))).toEqual({ kind: "energyOver", over: 101 });
    expect(coach(day({ eaten: { ...FED, energy: 2100 } }))).toEqual({ kind: "onTarget" });
  });

  it("puts energy over before a limit passed", () => {
    const finding = coach(day({ eaten: { energy: 2200, sodium: 3000 } }));
    expect(finding?.kind).toBe("energyOver");
  });

  it("names the limit furthest over as a share of it", () => {
    // Sugars 60 of 50 is 20% over; sodium 2645 of 2300 is 15% over.
    const finding = coach(day({ eaten: { energy: 1500, sugars: 60, sodium: 2645 } }));
    expect(finding).toEqual({ kind: "limitOver", nutrient: "sugars", over: 10 });
    // A limit not shown on Today is not looked at.
    const hidden = coach(
      day({
        eaten: { energy: 1500, sugars: 60 },
        shown: SHOWN.filter(({ key }) => key !== "sugars"),
      }),
    );
    expect(hidden?.kind).not.toBe("limitOver");
  });

  it("finds a minimum behind only from half the energy, by more than 10 points", () => {
    // Energy 1200 of 2000: 40% to go. Protein 60 of 120: 50% to go, 10 points: not behind.
    // Fibre 10 of 30: 66.7% to go, 26.7 points: behind by 20.
    const at = coach(day({ eaten: { energy: 1200, protein: 60, fiber: 10 } }));
    expect(at).toEqual({ kind: "behind", nutrient: "fiber", behind: 20, suggestion: null });
    // Protein 58 of 120: 51.7% to go, 11.7 points: behind by 62, and looked at first.
    const protein = coach(day({ eaten: { energy: 1200, protein: 58, fiber: 10 } }));
    expect(protein).toMatchObject({ kind: "behind", nutrient: "protein", behind: 62 });
    // Under half the energy (999 of 2000), nothing is behind yet.
    expect(coach(day({ eaten: { energy: 999, protein: 0, fiber: 0 } }))).toBeNull();
  });

  it("looks at protein first, then the others in the member's order", () => {
    const shown = [
      { key: "fiber", direction: "minimum" },
      { key: "potassium", direction: "minimum" },
      { key: "protein", direction: "minimum" },
    ] as const;
    const goals = { protein: 100, fiber: 30, potassium: 3000 };
    const both = coach(
      day({ shown, goals, eaten: { energy: 1500, protein: 10, fiber: 0, potassium: 0 } }),
    );
    expect(both).toMatchObject({ nutrient: "protein" });
    const notProtein = coach(
      day({ shown, goals, eaten: { energy: 1500, protein: 100, fiber: 0, potassium: 0 } }),
    );
    expect(notProtein).toMatchObject({ nutrient: "fiber" });
  });

  it("suggests the recent food giving the most for its energy that fits", () => {
    // Energy 1500 of 2000: 500 left. Protein 40 of 120: 80 behind, a quarter is 20.
    // Yoghurt 250 g: 147.5 kcal, 25 g (0.169 g/kcal); fits.
    // Cheese 3 slices (60 g): 240 kcal, 15 g: under a quarter of 80.
    // Cheese 5 slices (100 g): 400 kcal, 25 g (0.0625 g/kcal): fits, gives less for its energy.
    // An apple states no protein.
    const eaten = { energy: 1500, protein: 40 };
    const recent = [
      {
        food: cheese,
        quantity: 5,
        measure: { kind: "portion" as const, id: cheese.portions[0]?.id ?? "" },
      },
      { food: yoghurt, quantity: 250, measure: { kind: "unit" as const, unit: "g" as const } },
      { food: apple, quantity: 1, measure: { kind: "count" as const } },
    ];
    const finding = coach(day({ eaten, recent }));
    expect(finding).toMatchObject({ kind: "behind", nutrient: "protein", behind: 80 });
    if (finding?.kind !== "behind") throw new Error("not behind");
    expect(finding.suggestion?.food).toBe(yoghurt);
    expect(finding.suggestion?.gives).toBeCloseTo(25, 9);
    expect(finding.suggestion?.quantity).toBe(250);

    // A food over the energy left never fits: 1000 g of yoghurt is 590 kcal.
    const big = coach(
      day({
        eaten,
        recent: [{ food: yoghurt, quantity: 1000, measure: { kind: "unit", unit: "g" } }],
      }),
    );
    expect(big).toMatchObject({ kind: "behind", suggestion: null });
    // Too little never fits: 3 slices of cheese give 15 g, under 20.
    const small = coach(
      day({
        eaten,
        recent: [
          {
            food: cheese,
            quantity: 3,
            measure: { kind: "portion", id: cheese.portions[0]?.id ?? "" },
          },
        ],
      }),
    );
    expect(small).toMatchObject({ kind: "behind", suggestion: null });
  });

  it("gives no suggestion on a day before today", () => {
    const finding = coach(
      day({
        date: "2026-12-01",
        eaten: { energy: 1500, protein: 40 },
        recent: [{ food: yoghurt, quantity: 250, measure: { kind: "unit", unit: "g" } }],
      }),
    );
    expect(finding).toMatchObject({ kind: "behind", suggestion: null });
  });

  it("says on target within 5%, and nothing otherwise", () => {
    expect(coach(day({ eaten: { ...FED, energy: 1900 } }))).toEqual({ kind: "onTarget" });
    expect(coach(day({ eaten: { ...FED, energy: 1899 } }))).toBeNull();
  });
});
