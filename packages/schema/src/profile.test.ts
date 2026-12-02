import { describe, expect, it } from "vitest";
import { newId } from "./id";
import { CreateWeightEntryRequest, DEFAULT_SETTINGS, PutProfileRequest, Settings } from "./profile";

describe("settings", () => {
  it("start as the US set, and fit their own schema", () => {
    expect(Settings.parse(DEFAULT_SETTINGS).units).toEqual({
      weight: "lb",
      height: "ftin",
      water: "floz",
      energy: "kcal",
    });
    expect(DEFAULT_SETTINGS.shown).toEqual(["fiber", "sugars", "sodium"]);
  });

  it.each([
    ["an energy unit it does not know", { units: { ...DEFAULT_SETTINGS.units, energy: "cal" } }],
    ["a nutrient it does not know", { shown: ["vitaminQ"] }],
    ["a direction it does not know", { directions: { fiber: "sideways" } }],
    ["a setting it does not know", { theme: "dark" }],
  ])("refuse %s", (_, change) => {
    expect(Settings.safeParse({ ...DEFAULT_SETTINGS, ...change }).success).toBe(false);
  });
});

describe("the profile and weight", () => {
  it("take every field empty", () => {
    expect(
      PutProfileRequest.safeParse({
        id: newId(),
        effectiveFrom: "2026-12-02",
        birthDate: null,
        sex: null,
        heightCm: null,
        goalWeightKg: null,
      }).success,
    ).toBe(true);
  });

  it("refuse a height or a weight out of range", () => {
    const profile = {
      id: newId(),
      effectiveFrom: "2026-12-02",
      birthDate: null,
      sex: null,
      goalWeightKg: null,
    };
    expect(PutProfileRequest.safeParse({ ...profile, heightCm: 49 }).success).toBe(false);
    expect(PutProfileRequest.safeParse({ ...profile, heightCm: 272 }).success).toBe(true);
    expect(
      CreateWeightEntryRequest.safeParse({ id: newId(), localDate: "2026-12-02", weightKg: 19 })
        .success,
    ).toBe(false);
    expect(
      CreateWeightEntryRequest.safeParse({ id: newId(), localDate: "2026-12-02", weightKg: 500 })
        .success,
    ).toBe(true);
  });
});
