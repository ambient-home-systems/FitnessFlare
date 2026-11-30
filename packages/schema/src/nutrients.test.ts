import { describe, expect, it } from "vitest";
import { newId } from "./id";
import {
  BUILT_IN_NUTRIENT_KEYS,
  COLUMN_NUTRIENTS,
  customNutrientKey,
  DEFAULT_SHOWN_NUTRIENTS,
  GoalDirection,
  KCAL_PER_GRAM,
  NUTRIENTS,
  NutrientAmounts,
  NutrientKey,
  NutrientUnit,
  nutrient,
} from "./nutrients";
import { kindOf } from "./units";

describe("NUTRIENTS", () => {
  it("lists each key once", () => {
    expect(new Set(BUILT_IN_NUTRIENT_KEYS).size).toBe(NUTRIENTS.length);
  });

  it("gives every nutrient a unit and a default goal direction", () => {
    for (const definition of NUTRIENTS) {
      expect(NutrientUnit.options).toContain(definition.unit);
      expect(GoalDirection.options).toContain(definition.direction);
    }
  });

  it("measures energy in kilocalories and everything else by mass", () => {
    expect(nutrient("energy").unit).toBe("kcal");
    for (const definition of NUTRIENTS.filter((n) => n.key !== "energy")) {
      expect(kindOf(definition.unit)).toBe("mass");
    }
  });

  it("starts with the four nutrients kept in columns", () => {
    expect(BUILT_IN_NUTRIENT_KEYS.slice(0, 4)).toEqual([...COLUMN_NUTRIENTS]);
    expect(nutrient("protein")).toMatchObject({ unit: "g", direction: "minimum" });
  });

  it("reads limits as limits", () => {
    for (const key of ["sodium", "saturatedFat", "transFat", "addedSugars", "sugars"] as const) {
      expect(nutrient(key).direction).toBe("maximum");
    }
    expect(nutrient("fiber").direction).toBe("minimum");
  });

  it("shows only nutrients it knows by default", () => {
    for (const key of DEFAULT_SHOWN_NUTRIENTS) expect(BUILT_IN_NUTRIENT_KEYS).toContain(key);
  });

  it("uses the Atwater general factors", () => {
    expect(KCAL_PER_GRAM).toEqual({ protein: 4, carbs: 4, fat: 9, alcohol: 7 });
    // 150 g carbs, 100 g protein and 70 g fat come to 1,630 kcal, worked by hand.
    expect(150 * KCAL_PER_GRAM.carbs + 100 * KCAL_PER_GRAM.protein + 70 * KCAL_PER_GRAM.fat).toBe(
      1630,
    );
  });
});

describe("NutrientKey", () => {
  it("takes a built-in key and a member's own", () => {
    expect(NutrientKey.parse("sodium")).toBe("sodium");
    const own = customNutrientKey(newId());
    expect(NutrientKey.parse(own)).toBe(own);
  });

  it.each(["Sodium", "salt", "custom:", "custom:12", `custom:${newId()}x`, ""])(
    "refuses %j",
    (key) => {
      expect(NutrientKey.safeParse(key).success).toBe(false);
    },
  );
});

describe("NutrientAmounts", () => {
  it("takes amounts, unrounded, and leaves out what is not known", () => {
    const amounts = { energy: 212.4, fat: 0.35, [customNutrientKey(newId())]: 3 };
    expect(NutrientAmounts.parse(amounts)).toEqual(amounts);
    expect(NutrientAmounts.parse({})).toEqual({});
  });

  it.each([
    ["an unknown nutrient", { salt: 1 }],
    ["a negative amount", { fat: -1 }],
    ["an amount that is not a number", { fat: "1" }],
    ["infinity", { fat: Number.POSITIVE_INFINITY }],
  ])("refuses %s", (_, amounts) => {
    expect(NutrientAmounts.safeParse(amounts).success).toBe(false);
  });
});
