import { describe, expect, it } from "vitest";
import { DEFAULT_CHECK_IN_SETTINGS } from "./checkInSettings";
import { newId } from "./id";
import { CreateWeightEntryRequest, DEFAULT_SETTINGS, PutProfileRequest, Settings } from "./profile";

describe("settings", () => {
  it("start as the US set, and fit their own schema", () => {
    expect(Settings.parse(DEFAULT_SETTINGS).units).toEqual({
      weight: "lb",
      height: "ftin",
      water: "floz",
      energy: "kcal",
      tape: "in",
      temperature: "f",
      glucose: "mgdl",
      distance: "mi",
    });
    expect(DEFAULT_SETTINGS.checkIn.on).toEqual(["weight"]);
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

  it("read a row saved before T2.18 as the US units and a new member's Check-in (and T3.4's miles)", () => {
    const { checkIn: _, ...before } = DEFAULT_SETTINGS;
    const old = {
      ...before,
      units: { weight: "kg", height: "cm", water: "ml", energy: "kj" },
    };
    const read = Settings.parse(JSON.parse(JSON.stringify(old)));
    expect(read.units).toEqual({
      weight: "kg",
      height: "cm",
      water: "ml",
      energy: "kj",
      tape: "in",
      temperature: "f",
      glucose: "mgdl",
      distance: "mi",
    });
    expect(read.checkIn).toEqual(DEFAULT_CHECK_IN_SETTINGS);
    // A default is a fresh copy each time: changing one member's leaves the next.
    read.checkIn.on.push("vitals");
    expect(Settings.parse(old).checkIn.on).toEqual(["weight"]);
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
