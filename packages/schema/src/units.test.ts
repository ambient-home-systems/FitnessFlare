import { describe, expect, it } from "vitest";
import {
  convert,
  convertGlucose,
  convertTemperature,
  displayDecimals,
  formatAmount,
  formatReading,
  fromFeetAndInches,
  fromStonesAndPounds,
  kindOf,
  MGDL_PER_MMOLL,
  ROUND_TRIP_TOLERANCE,
  roundForDisplay,
  roundTo,
  STORED_UNITS,
  toFeetAndInches,
  toStonesAndPounds,
  UNIT_IDS,
  UNIT_KINDS,
  type Unit,
  unitsOf,
} from "./units";

/** Values from a crumb to a large day, awkward decimals included. */
const VALUES = [0, 0.001, 0.4, 1, 1.005, 7.3, 12.5, 81.6466266, 237.5, 1000, 2_000, 123_456.789];

function close(actual: number, expected: number) {
  expect(Math.abs(actual - expected)).toBeLessThanOrEqual(
    ROUND_TRIP_TOLERANCE * Math.max(1, Math.abs(expected)),
  );
}

describe("convert", () => {
  it("matches hand-worked values", () => {
    close(convert(1, "lb", "g"), 453.59237);
    close(convert(1, "oz", "g"), 28.349523125);
    close(convert(1, "st", "lb"), 14);
    close(convert(180, "lb", "kg"), 81.6466266);
    close(convert(1, "cup", "ml"), 236.5882365);
    close(convert(1, "cup", "floz"), 8);
    close(convert(1, "tbsp", "tsp"), 3);
    close(convert(1, "floz", "tbsp"), 2);
    close(convert(1, "in", "cm"), 2.54);
    close(convert(1, "ft", "in"), 12);
    close(convert(1, "mi", "km"), 1.609344);
    close(convert(1, "kcal", "kj"), 4.184);
    close(convert(2000, "kcal", "kj"), 8368);
    close(convert(1, "g", "mg"), 1000);
    close(convert(1, "mg", "ug"), 1000);
  });

  it("round-trips every pair of units in a kind within the tolerance", () => {
    for (const kind of UNIT_KINDS) {
      for (const from of unitsOf(kind)) {
        for (const to of unitsOf(kind)) {
          for (const value of [...VALUES, ...VALUES.map((v) => -v)]) {
            const there = convert(value, from as Unit, to as never);
            close(convert(there, to as Unit, from as never), value);
          }
        }
      }
    }
  });

  it("never converts across kinds", () => {
    // @ts-expect-error mass is not volume: the app does not know densities.
    expect(() => convert(100, "g", "ml")).toThrow(RangeError);
    // @ts-expect-error energy is not mass.
    expect(() => convert(100, "kcal", "g")).toThrow(RangeError);
  });

  it("gives every unit a kind, and each kind its stored unit", () => {
    for (const unit of UNIT_IDS) expect(UNIT_KINDS).toContain(kindOf(unit));
    expect(kindOf(STORED_UNITS.mass)).toBe("mass");
    expect(kindOf(STORED_UNITS.bodyWeight)).toBe("mass");
    expect(kindOf(STORED_UNITS.volume)).toBe("volume");
    expect(kindOf(STORED_UNITS.length)).toBe("length");
    expect(kindOf(STORED_UNITS.distance)).toBe("length");
    expect(kindOf(STORED_UNITS.energy)).toBe("energy");
  });
});

describe("roundTo", () => {
  it.each([
    [2.5, 0, 3],
    [-2.5, 0, -3],
    [1.005, 2, 1.01],
    [1.045, 2, 1.05],
    [0.15, 1, 0.2],
    [123_456.789, 1, 123_456.8],
    [1e-7, 1, 0],
    [1e21, 1, 1e21],
    [-0.04, 1, 0],
  ])("rounds %d to %d places as %d", (value, places, expected) => {
    expect(roundTo(value, places)).toBe(expected);
  });

  it("never gives -0", () => {
    expect(Object.is(roundTo(-0.04, 1), 0)).toBe(true);
    expect(Object.is(roundTo(-0, 0), 0)).toBe(true);
  });
});

describe("display", () => {
  it.each([
    [0.44, "g", "0.4"],
    [12.46, "g", "12"],
    [1234.5, "g", "1,235"],
    [81.6466, "kg", "81.6"],
    [80, "kg", "80"],
    [1849.6, "kcal", "1,850"],
    [8368.4, "kj", "8,368"],
    [2.4, "kcal", "2"],
    [1.333333, "cup", "1.33"],
    [170.18, "cm", "170.2"],
    [0.04, "g", "0"],
    [-0.75, "kg", "-0.8"],
  ] as const)("shows %d %s as %s", (value, unit, shown) => {
    expect(formatAmount(value, unit)).toBe(shown);
  });

  it("keeps a typed value: what a member enters in any unit is shown back unchanged", () => {
    for (const unit of UNIT_IDS) {
      const kind = kindOf(unit);
      const stored = unitsOf(kind)[0] as Unit;
      // Every value a member could type at this unit's precision, from 0 to 300.
      for (let tenths = 0; tenths <= 3000; tenths++) {
        const typed = roundForDisplay(tenths / 10, unit);
        const kept = convert(typed, unit, stored as never);
        expect(roundForDisplay(convert(kept, stored, unit as never), unit)).toBe(typed);
      }
    }
  });

  it("keeps a stored value within half a shown step", () => {
    for (const unit of UNIT_IDS) {
      const stored = unitsOf(kindOf(unit))[0] as Unit;
      for (const value of VALUES) {
        const inUnit = convert(value, stored, unit as never);
        const shown = roundForDisplay(inUnit, unit);
        const halfStep = convert(0.5 * 10 ** -displayDecimals(inUnit, unit), unit, stored as never);
        const back = convert(shown, unit, stored as never);
        expect(Math.abs(back - value)).toBeLessThanOrEqual(halfStep * (1 + ROUND_TRIP_TOLERANCE));
      }
    }
  });
});

describe("compound units", () => {
  it("shows a height in feet and inches, carrying a rounded-up foot", () => {
    expect(toFeetAndInches(177.8)).toEqual({ feet: 5, inches: 10 });
    expect(toFeetAndInches(182.5)).toEqual({ feet: 6, inches: 0 });
    expect(toFeetAndInches(152.4)).toEqual({ feet: 5, inches: 0 });
    expect(toFeetAndInches(170.18, 1)).toEqual({ feet: 5, inches: 7 });
    expect(toFeetAndInches(0)).toEqual({ feet: 0, inches: 0 });
  });

  it("shows a weight in stones and pounds, carrying a rounded-up stone", () => {
    expect(toStonesAndPounds(fromStonesAndPounds(11, 4))).toEqual({ stones: 11, pounds: 4 });
    expect(toStonesAndPounds(convert(167.98, "lb", "kg"))).toEqual({ stones: 12, pounds: 0 });
    expect(toStonesAndPounds(convert(167.98, "lb", "kg"), 2)).toEqual({
      stones: 11,
      pounds: 13.98,
    });
  });

  it("stores what a member types back unrounded", () => {
    close(fromFeetAndInches(5, 10), 177.8);
    close(fromStonesAndPounds(12, 0), 76.20351816);
    for (let feet = 3; feet <= 7; feet++) {
      for (let inches = 0; inches < 12; inches++) {
        expect(toFeetAndInches(fromFeetAndInches(feet, inches))).toEqual({ feet, inches });
      }
    }
  });

  it("refuses a negative length or weight", () => {
    expect(() => toFeetAndInches(-1)).toThrow(RangeError);
    expect(() => toStonesAndPounds(Number.NaN)).toThrow(RangeError);
  });
});

describe("temperature", () => {
  it("converts Celsius and Fahrenheit both ways, exactly at the fixed points", () => {
    expect(convertTemperature(0, "c", "f")).toBe(32);
    expect(convertTemperature(100, "c", "f")).toBe(212);
    expect(convertTemperature(37, "c", "f")).toBeCloseTo(98.6, 10);
    expect(convertTemperature(98.6, "f", "c")).toBeCloseTo(37, 10);
    expect(convertTemperature(-40, "f", "c")).toBe(-40);
    expect(convertTemperature(36.6, "c", "c")).toBe(36.6);
  });

  it("round-trips", () => {
    for (const value of [30, 35.55, 36.8, 41.2, 45]) {
      const back = convertTemperature(convertTemperature(value, "c", "f"), "f", "c");
      expect(Math.abs(back - value)).toBeLessThan(ROUND_TRIP_TOLERANCE);
    }
  });
});

describe("blood glucose", () => {
  it("converts by glucose's molar mass: 5.5 mmol/L is 99.09 mg/dL", () => {
    expect(MGDL_PER_MMOLL).toBe(18.0156);
    expect(convertGlucose(5.5, "mmoll", "mgdl")).toBeCloseTo(99.0858, 10);
    expect(convertGlucose(90, "mgdl", "mmoll")).toBeCloseTo(4.99567, 5);
    expect(convertGlucose(90, "mgdl", "mgdl")).toBe(90);
  });
});

describe("formatReading", () => {
  it("shows a temperature and mmol/L to one place, mg/dL to none", () => {
    expect(formatReading(36.84, "c")).toBe("36.8");
    expect(formatReading(98.25, "f")).toBe("98.3");
    expect(formatReading(103.6, "mgdl")).toBe("104");
    expect(formatReading(5.75, "mmoll")).toBe("5.8");
  });
});
