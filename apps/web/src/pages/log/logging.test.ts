import { describe, expect, it } from "vitest";
import type { FoodSnapshot } from "../today/types";
import {
  comparable,
  firstAmount,
  formatBarcode,
  isFoodBarcode,
  suggestedMeal,
  upcEToA,
} from "./logging";
import type { FoodChoice, MealOption } from "./types";

const meals: MealOption[] = [
  { id: "snack", name: "Snack", time: null },
  { id: "breakfast", name: "Breakfast", time: "06:00" },
  { id: "dinner", name: "Dinner", time: "17:00" },
  { id: "lunch", name: "Lunch", time: "11:00" },
];

const food: FoodSnapshot = {
  name: "Oats",
  brand: null,
  basis: { amount: 50, unit: "g" },
  nutrients: { energy: 190, protein: 6.5 },
  portions: [{ id: "bowl", name: "bowl", plural: "bowls", size: 45 }],
};

const choice = (fields: Partial<FoodChoice> = {}): FoodChoice => ({
  kind: "food",
  id: "f",
  food,
  mark: "yours",
  favourite: false,
  note: null,
  defaultPortion: null,
  last: null,
  ...fields,
});

describe("the suggested meal", () => {
  it("is the one whose usual time is the latest not after now", () => {
    expect(suggestedMeal(meals, "12:30")).toBe("lunch");
    expect(suggestedMeal(meals, "11:00")).toBe("lunch");
    expect(suggestedMeal(meals, "23:59")).toBe("dinner");
  });

  it("is the earliest before any usual time, and never a meal with no time", () => {
    expect(suggestedMeal(meals, "04:15")).toBe("breakfast");
    expect(suggestedMeal([{ id: "snack", name: "Snack", time: null }], "12:00")).toBe("snack");
  });
});

describe("the amount the log sheet opens with", () => {
  it("is what was last logged", () => {
    const last = { quantity: 2, measure: { kind: "portion", id: "bowl" } } as const;
    expect(firstAmount(choice({ last, defaultPortion: "bowl" }))).toEqual(last);
  });

  it("else one of the default portion, else the basis amount", () => {
    expect(firstAmount(choice({ defaultPortion: "bowl" }))).toEqual({
      quantity: 1,
      measure: { kind: "portion", id: "bowl" },
    });
    expect(firstAmount(choice())).toEqual({ quantity: 50, measure: { kind: "unit", unit: "g" } });
    expect(
      firstAmount(
        choice({
          food: { ...food, basis: { amount: 1, unit: "count", label: "bar", plural: "bars" } },
        }),
      ),
    ).toEqual({ quantity: 1, measure: { kind: "count" } });
  });
});

describe("comparing sources", () => {
  it("states a mass or a volume per 100, and leaves what is not stated unknown", () => {
    expect(comparable(choice())).toEqual({ per: "100g", nutrients: { energy: 380, protein: 13 } });
    const drink = choice({
      food: { ...food, basis: { amount: 250, unit: "ml" }, nutrients: { energy: 100 } },
    });
    expect(comparable(drink)).toEqual({ per: "100ml", nutrients: { energy: 40 } });
  });

  it("keeps a counted food on its own basis", () => {
    const bar = choice({
      food: { ...food, basis: { amount: 1, unit: "count", label: "bar", plural: "bars" } },
    });
    expect(comparable(bar).per).toBe("basis");
  });
});

describe("barcodes", () => {
  it("takes the lengths found on food", () => {
    expect(["12345670", "012345678905", "5012345678900"].map(isFoodBarcode)).toEqual([
      true,
      true,
      true,
    ]);
    expect(["1234567", "12345678901", "50123456789001", "50123A678900"].map(isFoodBarcode)).toEqual(
      [false, false, false, false],
    );
  });

  it("prints them as they are printed under the bars", () => {
    expect(formatBarcode("012345678905")).toBe("0 12345 67890 5");
    expect(formatBarcode("5012345678900")).toBe("5 012345 678900");
    expect(formatBarcode("12345670")).toBe("1234 5670");
  });
});

describe("a UPC-E widened to its UPC-A", () => {
  it("puts the zeros where the sixth digit says, keeping the check digit", () => {
    // Worked by hand from the GS1 rule; each result's check digit is the UPC-A's own.
    expect(upcEToA("04252614")).toBe("042100005264");
    expect(upcEToA("01234505")).toBe("012000003455");
    expect(upcEToA("01234531")).toBe("012300000451");
    expect(upcEToA("01234543")).toBe("012340000053");
    expect(upcEToA("01234565")).toBe("012345000065");
  });

  it("is null for anything not a UPC-E", () => {
    expect(upcEToA("24252614")).toBeNull();
    expect(upcEToA("0425261")).toBeNull();
    expect(upcEToA("042526144")).toBeNull();
  });
});
