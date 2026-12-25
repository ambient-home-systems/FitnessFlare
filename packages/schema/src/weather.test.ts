import { describe, expect, it } from "vitest";
import { defaultTrainingSettings, TrainingSettings } from "./training";
import { ActivityWeather, roundPlace, SKY_CODES, skyOf, Weather, windOf } from "./weather";

describe("roundPlace", () => {
  it("keeps two decimals of a degree, about a kilometre", () => {
    expect(roundPlace(40.712776, -74.005974)).toEqual({ lat: 40.71, lon: -74.01 });
    expect(roundPlace(51.50449, -0.00449)).toEqual({ lat: 51.5, lon: 0 });
  });

  it("writes zero the same either side of it", () => {
    expect(Object.is(roundPlace(-0.001, -0.004)?.lon, 0)).toBe(true);
    expect(Object.is(roundPlace(-0.001, -0.004)?.lat, 0)).toBe(true);
  });

  it("refuses what is not a place", () => {
    expect(roundPlace(91, 0)).toBeNull();
    expect(roundPlace(0, 181)).toBeNull();
    expect(roundPlace(Number.NaN, 0)).toBeNull();
  });
});

describe("the sky's word", () => {
  it("has a word for each code it lists, and each code once", () => {
    const codes = Object.values(SKY_CODES).flat();
    expect(new Set(codes).size).toBe(codes.length);
    for (const [sky, list] of Object.entries(SKY_CODES)) {
      for (const code of list) expect(skyOf(code)).toBe(sky);
    }
  });

  it("has none for a code it does not list, and the weather is then refused", () => {
    expect(skyOf(4)).toBeNull();
    expect(Weather.safeParse({ temperatureC: 10, windMs: 2, code: 4 }).success).toBe(false);
    expect(Weather.safeParse({ temperatureC: 10, windMs: 2, code: 61 }).success).toBe(true);
  });
});

describe("the wind's word", () => {
  it("follows the Beaufort bounds, each from its own lower bound", () => {
    expect(windOf(0)).toBe("calm");
    expect(windOf(0.49)).toBe("calm");
    expect(windOf(0.5)).toBe("light");
    expect(windOf(3.39)).toBe("light");
    expect(windOf(3.4)).toBe("breezy");
    expect(windOf(8)).toBe("windy");
    expect(windOf(13.9)).toBe("strong");
    expect(windOf(40)).toBe("strong");
  });
});

describe("weather in the settings and on an activity", () => {
  it("reads a member's switch as on in settings saved before it", () => {
    const { weather: _, ...before } = defaultTrainingSettings("lb");
    expect(TrainingSettings.parse(before).weather).toBe(true);
    expect(defaultTrainingSettings("kg").weather).toBe(true);
  });

  it("keeps the hour it was asked for", () => {
    const kept = { at: "2026-12-20T14:00:00.000Z", temperatureC: 3.2, windMs: 4.1, code: 2 };
    expect(ActivityWeather.parse(kept)).toEqual(kept);
    expect(ActivityWeather.safeParse({ ...kept, place: "x" }).success).toBe(false);
  });
});
