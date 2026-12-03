import type { Food, Meal, MealType } from "@fitnessflare/schema";
import { FIXTURE_TIME, fixtureId } from "@fitnessflare/schema/fixtures";
import { describe, expect, it } from "vitest";
import {
  foodChoice,
  mealEnergy,
  mealOptions,
  measureOnSaved,
  providerAnswer,
  RECENT_MOST,
  recentChoices,
  searchChoices,
} from "./fromLibrary";

const T = FIXTURE_TIME;

function food(n: number, fields: Partial<Food> = {}): Food {
  return {
    id: fixtureId(0x90, n),
    mine: true,
    visibility: "household",
    name: `Food ${n}`,
    brand: null,
    barcode: null,
    source: "custom",
    sourceId: null,
    basis: { amount: 100, unit: "g" },
    nutrients: { energy: 200 },
    portions: [],
    note: null,
    favourite: false,
    version: 1,
    createdAt: T,
    updatedAt: T,
    ...fields,
  };
}

function meal(n: number, name: string, items: Meal["items"]): Meal {
  return {
    id: fixtureId(0x91, n),
    mine: false,
    visibility: "household",
    name,
    note: null,
    items,
    favourite: false,
    version: 1,
    createdAt: T,
    updatedAt: T,
  };
}

const at = (minute: number) => `2026-11-30T10:${String(minute).padStart(2, "0")}:00.000Z`;

describe("the library as Add food draws it", () => {
  it("marks a food by whose it is, with its default portion", () => {
    const bowl = {
      id: fixtureId(0x92, 1),
      name: "bowl",
      plural: "bowls",
      size: 45,
      isDefault: true,
    };
    expect(foodChoice(food(1, { portions: [bowl] }))).toMatchObject({
      mark: "yours",
      defaultPortion: bowl.id,
      last: null,
    });
    expect(foodChoice(food(2, { visibility: "private" })).mark).toBe("private");
    expect(foodChoice(food(3, { mine: false })).mark).toBe("household");
  });

  it("puts recent foods and meals in one order, newest first, at most 50", () => {
    const foods = Array.from({ length: 40 }, (_, i) => ({
      food: food(i),
      last: {
        quantity: 1,
        measure: { kind: "unit" as const, unit: "g" as const },
        loggedAt: at(i),
      },
    }));
    const meals = Array.from({ length: 20 }, (_, i) => ({
      meal: meal(i, `Meal ${i}`, []),
      last: { loggedAt: at(i + 40) },
    }));
    const recent = recentChoices(foods, meals);
    expect(recent).toHaveLength(RECENT_MOST);
    expect(recent[0]).toMatchObject({ kind: "meal", name: "Meal 19" });
    expect(recent[20]).toMatchObject({ kind: "food", food: { name: "Food 39" } });
    expect(recent[20]).toMatchObject({ last: { quantity: 1 } });
  });

  it("works out a meal's energy through its inner meals, skipping a food no longer there", () => {
    const oats = food(1, { nutrients: { energy: 380 } });
    const inner = meal(1, "Topping", [
      {
        id: fixtureId(0x93, 1),
        kind: "food",
        foodId: oats.id,
        quantity: 50,
        measure: { kind: "unit", unit: "g" },
        name: "Oats",
        food: oats,
      },
      {
        id: fixtureId(0x93, 2),
        kind: "food",
        foodId: fixtureId(0x90, 99),
        quantity: 10,
        measure: { kind: "unit", unit: "g" },
        name: "Gone",
        food: null,
      },
    ]);
    const outer = meal(2, "Breakfast bowl", [
      {
        id: fixtureId(0x93, 3),
        kind: "meal",
        mealId: inner.id,
        quantity: 2,
        name: "Topping",
        meal: inner,
      },
    ]);
    // 50 g of oats at 380 per 100 g is 190; two servings is 380.
    expect(mealEnergy(outer)).toBeCloseTo(380);
  });

  it("finds meals by every word typed, after the foods", () => {
    const meals = [meal(1, "Chicken stir fry", []), meal(2, "Fried rice", [])];
    const found = searchChoices([food(1)], meals, "stir CHICK");
    expect(found.map((c) => (c.kind === "food" ? c.food.name : c.name))).toEqual([
      "Food 1",
      "Chicken stir fry",
    ]);
  });

  it("offers meal types in order, a hidden one only when asked for", () => {
    const type = (n: number, hidden: boolean): MealType => ({
      id: fixtureId(0x94, n),
      name: `Type ${n}`,
      systemKey: null,
      defaultTime: null,
      sort: 3 - n,
      hidden,
      version: 1,
      createdAt: T,
      updatedAt: T,
    });
    const types = [type(1, false), type(2, true), type(3, false)];
    expect(mealOptions(types).map((m) => m.name)).toEqual(["Type 3", "Type 1"]);
    expect(mealOptions(types, fixtureId(0x94, 2)).map((m) => m.name)).toEqual([
      "Type 3",
      "Type 2",
      "Type 1",
    ]);
  });

  it("reads a provider that did not answer as failed, alone", () => {
    expect(providerAnswer({ isError: false })).toBe("loading");
    expect(providerAnswer({ isError: true })).toBe("failed");
    expect(
      providerAnswer({
        isError: false,
        data: { provider: "usda", status: "unavailable", foods: [] },
      }),
    ).toBe("failed");
  });
});

describe("an amount on a provider's food, once saved", () => {
  const glass = {
    id: fixtureId(0x95, 1),
    name: "glass",
    plural: "glasses",
    size: 250,
    isDefault: true,
  };
  const provider = { portions: [glass] };

  it("keeps a portion saved with the food", () => {
    const saved = { basis: { amount: 100, unit: "ml" as const }, portions: [glass] };
    expect(measureOnSaved(provider, saved, 2, { kind: "portion", id: glass.id })).toEqual({
      quantity: 2,
      measure: { kind: "portion", id: glass.id },
    });
  });

  it("finds the portion again by name and size on a food saved before", () => {
    const before = { ...glass, id: fixtureId(0x95, 2) };
    const saved = { basis: { amount: 100, unit: "ml" as const }, portions: [before] };
    expect(measureOnSaved(provider, saved, 2, { kind: "portion", id: glass.id })).toEqual({
      quantity: 2,
      measure: { kind: "portion", id: before.id },
    });
  });

  it("logs the same amount in the basis unit when the portion is not there", () => {
    const saved = { basis: { amount: 100, unit: "ml" as const }, portions: [] };
    expect(measureOnSaved(provider, saved, 2, { kind: "portion", id: glass.id })).toEqual({
      quantity: 500,
      measure: { kind: "unit", unit: "ml" },
    });
    expect(measureOnSaved(provider, saved, 30, { kind: "unit", unit: "floz" })).toEqual({
      quantity: 30,
      measure: { kind: "unit", unit: "floz" },
    });
  });
});
