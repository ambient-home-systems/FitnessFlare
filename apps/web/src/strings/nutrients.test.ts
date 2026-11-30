import { BUILT_IN_NUTRIENT_KEYS, UNIT_IDS } from "@fitnessflare/schema";
import { describe, expect, it } from "vitest";
import { strings } from ".";

describe("nutrient and unit strings", () => {
  it("name every built-in nutrient", () => {
    for (const key of BUILT_IN_NUTRIENT_KEYS) expect(strings.nutrients[key]).toMatch(/\S/);
    expect(Object.keys(strings.nutrients).sort()).toEqual([...BUILT_IN_NUTRIENT_KEYS].sort());
  });

  it("give every unit a symbol", () => {
    for (const unit of UNIT_IDS) expect(strings.units[unit]).toMatch(/\S/);
    expect(Object.keys(strings.units).sort()).toEqual([...UNIT_IDS].sort());
  });
});
