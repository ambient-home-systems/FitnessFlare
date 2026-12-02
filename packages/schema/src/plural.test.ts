import { describe, expect, it } from "vitest";
import { basisWithPlural, withPlurals } from "./food";
import { countedName, pluralOf } from "./plural";

describe("pluralOf, the editor's first guess", () => {
  it("adds the ending English gives", () => {
    expect(pluralOf("slice")).toBe("slices");
    expect(pluralOf("glass")).toBe("glasses");
    expect(pluralOf("box")).toBe("boxes");
    expect(pluralOf("sandwich")).toBe("sandwiches");
    expect(pluralOf("berry")).toBe("berries");
    expect(pluralOf("tray")).toBe("trays");
  });

  it("knows the common irregular ones, and keeps a capital", () => {
    expect(pluralOf("loaf")).toBe("loaves");
    expect(pluralOf("half")).toBe("halves");
    expect(pluralOf("potato")).toBe("potatoes");
    expect(pluralOf("Leaf")).toBe("Leaves");
  });

  it("puts the ending on the thing counted, not on what follows it", () => {
    expect(pluralOf("slice of bread")).toBe("slices of bread");
    expect(pluralOf("cup (chopped)")).toBe("cups (chopped)");
    expect(pluralOf("large egg")).toBe("large eggs");
    expect(pluralOf("bag, small")).toBe("bags, small");
  });

  it("leaves empty and numbers alone", () => {
    expect(pluralOf("  ")).toBe("");
    expect(pluralOf("100")).toBe("100");
  });
});

describe("countedName", () => {
  const slice = { name: "slice", plural: "slices" };

  it("is singular for one or less, plural for more", () => {
    expect(countedName(0.5, slice)).toBe("slice");
    expect(countedName(1, slice)).toBe("slice");
    expect(countedName(1.5, slice)).toBe("slices");
    expect(countedName(2, slice)).toBe("slices");
  });

  it("uses the plural as stored, even where the guess would differ", () => {
    expect(countedName(2, { name: "medium", plural: "medium" })).toBe("medium");
  });

  it("guesses when the plural is empty", () => {
    expect(countedName(3, { name: "wrap", plural: "" })).toBe("wraps");
  });
});

describe("reading what was stored before plurals", () => {
  it("gives each portion and a counted basis the guess", () => {
    expect(withPlurals([{ id: "a", name: "bar", size: 1, isDefault: false }])[0]?.plural).toBe(
      "bars",
    );
    expect(
      withPlurals([{ id: "a", name: "medium", plural: "medium", size: 1, isDefault: false }])[0]
        ?.plural,
    ).toBe("medium");
    expect(basisWithPlural({ amount: 1, unit: "count", label: "oatcake" })).toEqual({
      amount: 1,
      unit: "count",
      label: "oatcake",
      plural: "oatcakes",
    });
    expect(basisWithPlural({ amount: 100, unit: "g" })).toEqual({ amount: 100, unit: "g" });
  });
});
