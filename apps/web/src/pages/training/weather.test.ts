import { describe, expect, it } from "vitest";
import { forecastOf, weatherLine } from "./weather";

// The weather in words (T3.27, feature spec §75.2): the member's units, whole
// numbers, this app's own words for the wind and the sky.

describe("weatherLine", () => {
  it("writes the spec's line in US units", () => {
    // 12.2 °C is 53.96 °F; 2.7 m/s is 6.04 mph, a light wind.
    expect(
      weatherLine(
        { temperatureC: 12.2, windMs: 2.7, code: 3 },
        { temperature: "f", distance: "mi" },
      ),
    ).toBe("54 °F · light wind, 6 mph · cloudy");
  });

  it("writes metric units, and zero as zero", () => {
    expect(
      weatherLine(
        { temperatureC: -0.3, windMs: 9, code: 61 },
        { temperature: "c", distance: "km" },
      ),
    ).toBe("0 °C · windy, 32 km/h · rain");
  });

  it("leaves out a code it has no word for", () => {
    expect(
      weatherLine({ temperatureC: 10, windMs: 1, code: 4 }, { temperature: "c", distance: "km" }),
    ).toBeNull();
  });
});

describe("forecastOf", () => {
  it("gives each hour in the member's zone", () => {
    const hours = forecastOf(
      [
        { at: "2026-12-25T14:00:00.000Z", temperatureC: 5, windMs: 0.2, code: 0 },
        { at: "2026-12-25T15:00:00.000Z", temperatureC: 6, windMs: 4, code: 4 },
        { at: "2026-12-25T16:00:00.000Z", temperatureC: 6, windMs: 4, code: 2 },
      ],
      { temperature: "f", distance: "mi" },
      "America/New_York",
    );
    expect(hours).toEqual([
      { time: "09:00", line: "41 °F · calm, 0 mph · clear" },
      { time: "11:00", line: "43 °F · breezy, 9 mph · partly cloudy" },
    ]);
  });
});
