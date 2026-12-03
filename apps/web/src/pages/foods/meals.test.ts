import { convert } from "@fitnessflare/schema";
import { describe, expect, it } from "vitest";
import type { FoodSnapshot } from "../today/types";
import { cannotAdd, energyCheck, mealDepth, mealLeaves, mealTotals, readDraft } from "./meals";
import type { FoodDraft, Meal, MealItem } from "./types";

const oats: FoodSnapshot = {
  name: "Oats",
  brand: null,
  basis: { amount: 100, unit: "g" },
  nutrients: { energy: 400, protein: 10 },
  portions: [],
};

const food = (id: string, grams: number, f: FoodSnapshot | null = oats): MealItem => ({
  kind: "food",
  id,
  foodId: `food-${id}`,
  name: "Oats",
  food: f,
  quantity: grams,
  measure: { kind: "unit", unit: "g" },
});

const meal = (id: string, items: MealItem[]): Meal => ({
  id,
  name: id,
  note: null,
  mark: "yours",
  favourite: false,
  version: 1,
  items,
});

const inner = (id: string, m: Meal, quantity = 1): MealItem => ({
  kind: "meal",
  id,
  mealId: m.id,
  name: m.name,
  meal: m,
  quantity,
});

const one = meal("one", [food("a", 50)]);
const two = meal("two", [inner("b", one), food("c", 100)]);
const three = meal("three", [inner("d", two, 2)]);

describe("a meal's totals", () => {
  it("are worked out from its items, inner meals' included, at any number of servings", () => {
    expect(mealTotals(one)).toEqual({ energy: 200, protein: 5 });
    expect(mealTotals(two).energy).toBe(600);
    expect(mealTotals(three).energy).toBe(1200);
    expect(mealTotals(three, 0.5).energy).toBe(600);
  });

  it("logs every food once, inner meals' included, each at its share", () => {
    expect(mealLeaves(three, 0.5).map((leaf) => [leaf.item.id, leaf.quantity])).toEqual([
      ["a", 50],
      ["c", 100],
    ]);
  });

  it("skips an item that is no longer available, and it adds nothing", () => {
    const gone = meal("gone", [food("a", 100), food("x", 100, null)]);
    expect(mealLeaves(gone)).toHaveLength(1);
    expect(mealTotals(gone).energy).toBe(400);
  });
});

describe("a meal inside a meal", () => {
  it("counts levels", () => {
    expect([one, two, three].map(mealDepth)).toEqual([1, 2, 3]);
  });

  it("is refused when it would hold itself, directly or through another", () => {
    expect(cannotAdd(one, one)).toBe("itself");
    expect(cannotAdd(one, two)).toBe("itself");
  });

  it("is refused past three levels", () => {
    const host = meal("host", []);
    expect(cannotAdd(host, two)).toBeNull();
    expect(cannotAdd(host, three)).toBe("depth");
    expect(cannotAdd(host, one, 1)).toBeNull();
    expect(cannotAdd(host, two, 1)).toBe("depth");
  });
});

describe("the energy check", () => {
  it("speaks when energy differs from the macros by more than a fifth and 20 kcal", () => {
    // 10 g protein, 50 g carbs, 5 g fat come to 285 kcal.
    const macros = { protein: 10, carbs: 50, fat: 5 };
    expect(energyCheck({ ...macros, energy: 200 })).toBe(285);
    expect(energyCheck({ ...macros, energy: 240 })).toBeNull();
    // Far off as a share, but only 17 kcal: labels round small numbers.
    expect(energyCheck({ protein: 1, carbs: 1, fat: 0, energy: 25 })).toBeNull();
  });

  it("says nothing until energy and all three macros are typed", () => {
    expect(energyCheck({ energy: 900, protein: 1, carbs: 1 })).toBeNull();
  });
});

describe("a food as typed", () => {
  const draft: FoodDraft = {
    name: "Oats",
    brand: "",
    barcode: "",
    basisAmount: "100",
    basisUnit: "g",
    basisLabel: "",
    basisPlural: "",
    nutrients: { energy: "1600", protein: "13", fat: "" },
    portions: [],
    defaultPortion: null,
    note: "",
    private: false,
  };

  it("keeps a blank nutrient unknown, and stores energy in kilocalories unrounded", () => {
    const { problems, nutrients } = readDraft(draft, "kj");
    expect(problems).toEqual([]);
    expect(nutrients).toEqual({ energy: convert(1600, "kj", "kcal"), protein: 13 });
    expect("fat" in nutrients).toBe(false);
  });

  it("names each field that is wrong, in the order the editor shows them", () => {
    const { problems } = readDraft(
      {
        ...draft,
        name: " ",
        barcode: "12a",
        basisUnit: "count",
        nutrients: { energy: "", protein: "-1" },
        portions: [{ id: "p", name: "slice", plural: "", size: "" }],
      },
      "kcal",
    );
    expect(problems).toEqual([
      ["name", "required"],
      ["barcode", "digits"],
      ["basisLabel", "required"],
      ["nutrient:energy", "required"],
      ["nutrient:protein", "negative"],
      ["portionSize:p", "notMore"],
    ]);
  });

  it("shows a portion's missing name and its missing size each on its own field", () => {
    const { problems } = readDraft(
      {
        ...draft,
        nutrients: { energy: "100" },
        portions: [{ id: "p", name: "", plural: "", size: "0" }],
      },
      "kcal",
    );
    expect(problems).toEqual([
      ["portion:p", "required"],
      ["portionSize:p", "notMore"],
    ]);
  });
});
