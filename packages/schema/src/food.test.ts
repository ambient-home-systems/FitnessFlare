import { describe, expect, it } from "vitest";
import { basisFactor, CreateFoodRequest, measureSize, scaleNutrients } from "./food";
import { newId } from "./id";
import { convert } from "./units";

const grams = { amount: 100, unit: "g" } as const;
const portion = { id: newId(), name: "bowl", plural: "bowls", size: 45, isDefault: true };

describe("an amount against a food's basis", () => {
  it("counts grams, ounces, portions and counted things", () => {
    expect(basisFactor(grams, [], 60, { kind: "unit", unit: "g" })).toBeCloseTo(0.6);
    expect(basisFactor(grams, [], 1, { kind: "unit", unit: "oz" })).toBeCloseTo(
      convert(1, "oz", "g") / 100,
    );
    expect(basisFactor(grams, [portion], 2, { kind: "portion", id: portion.id })).toBeCloseTo(0.9);
    expect(
      basisFactor({ amount: 1, unit: "count", label: "bar", plural: "bars" }, [], 3, {
        kind: "count",
      }),
    ).toBe(3);
  });

  it("never turns a mass into a volume, or a portion the food lacks into anything", () => {
    expect(measureSize(grams, [], { kind: "unit", unit: "cup" })).toBeNaN();
    expect(measureSize({ amount: 250, unit: "ml" }, [], { kind: "unit", unit: "g" })).toBeNaN();
    expect(measureSize(grams, [], { kind: "portion", id: newId() })).toBeNaN();
    expect(measureSize(grams, [], { kind: "count" })).toBeNaN();
  });

  it("scales what is stated and leaves the unknown out", () => {
    expect(scaleNutrients({ energy: 380, protein: 13 }, 0.5)).toEqual({
      energy: 190,
      protein: 6.5,
    });
  });
});

describe("CreateFoodRequest", () => {
  const body = {
    id: newId(),
    name: "Oats",
    brand: null,
    barcode: null,
    basis: grams,
    nutrients: { energy: 380 },
    portions: [portion],
    note: null,
    visibility: "household",
    source: "custom",
    sourceId: null,
  };

  it("takes a member's own food with energy alone", () => {
    expect(CreateFoodRequest.safeParse(body).success).toBe(true);
  });

  it.each([
    ["no energy", { nutrients: { protein: 1 } }],
    ["two default portions", { portions: [portion, { ...portion, id: newId() }] }],
    ["a provider's food with no ID there", { source: "off", sourceId: null }],
    ["a member's own food with a provider's ID", { sourceId: "123" }],
    ["a barcode with letters", { barcode: "50123A" }],
    ["a basis of nothing", { basis: { amount: 0, unit: "g" } }],
    ["a counted basis with no name for what is counted", { basis: { amount: 1, unit: "count" } }],
    ["an owner", { ownerMemberId: newId() }],
  ])("refuses %s", (_, change) => {
    expect(CreateFoodRequest.safeParse({ ...body, ...change }).success).toBe(false);
  });
});
