import { Id } from "@fitnessflare/schema";
import { describe, expect, it } from "vitest";
import { draftOf } from "./FoodEditorScreen";
import { foodFields, idMaker, mealFields } from "./fromServer";
import type { FoodDraft, MealItem } from "./types";

const draft = (fields: Partial<FoodDraft>): FoodDraft => ({
  ...draftOf(null, {}, "kcal"),
  name: " Flapjack ",
  ...fields,
});

describe("what saving a food sends", () => {
  it("stores energy typed in kilojoules in kilocalories, unrounded, and leaves blanks unknown", () => {
    const fields = foodFields(
      draft({ nutrients: { energy: "1000", protein: "", fat: "4,5" } }),
      "kj",
      idMaker(),
    );
    expect(fields.nutrients.energy).toBeCloseTo(1000 / 4.184, 10);
    expect(fields.nutrients).not.toHaveProperty("protein");
    expect(fields.nutrients.fat).toBe(4.5);
    expect(fields.name).toBe("Flapjack");
    expect(fields).toMatchObject({ brand: null, barcode: null, note: null });
  });

  it("names a counted basis, with the guessed plural when none was typed", () => {
    const fields = foodFields(
      draft({
        basisAmount: "1",
        basisUnit: "count",
        basisLabel: "loaf",
        nutrients: { energy: "1" },
      }),
      "kcal",
      idMaker(),
    );
    expect(fields.basis).toEqual({ amount: 1, unit: "count", label: "loaf", plural: "loaves" });
  });

  it("gives each new portion an ID of the server's kind, the same each time it is sent", () => {
    const idFor = idMaker();
    const typed = draft({
      nutrients: { energy: "1" },
      portions: [{ id: "new-0-1", name: "bar", plural: "", size: "30" }],
      defaultPortion: "new-0-1",
    });
    const first = foodFields(typed, "kcal", idFor).portions[0];
    const again = foodFields(typed, "kcal", idFor).portions[0];
    expect(Id.safeParse(first?.id).success).toBe(true);
    expect(again?.id).toBe(first?.id);
    expect(first).toMatchObject({ name: "bar", plural: "bars", size: 30, isDefault: true });
  });
});

describe("what saving a meal sends", () => {
  it("never sends two items with one ID", () => {
    const item = (id: string): MealItem => ({
      kind: "food",
      id,
      foodId: "0190a4c0-0000-7000-8000-000000000001",
      name: "Oats",
      food: null,
      quantity: 40,
      measure: { kind: "unit", unit: "g" },
    });
    const { items } = mealFields(
      { name: "Oats twice", note: " ", private: true, items: [item("item-a-1"), item("item-a-1")] },
      idMaker(),
    );
    expect(new Set(items.map((i) => i.id)).size).toBe(2);
    const fields = mealFields({ name: "x", note: " ", private: true, items: [] }, idMaker());
    expect(fields).toMatchObject({ note: null, visibility: "private" });
  });
});
