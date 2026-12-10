import { describe, expect, it } from "vitest";
import { fixtureId } from "./fixtures";
import {
  BUILT_IN_MEASUREMENT_KINDS,
  categoryIdOf,
  checkCustomReading,
  checkReading,
  customMeasurementKind,
  isMeasurementKind,
  MEASUREMENT_KINDS,
  MeasurementKind,
  measurementKind,
  onceKey,
} from "./measurements";

const none = { value: null, value2: null, text: null, method: null };

describe("the kinds", () => {
  it("are the plan's list: tape, composition and steps once a day, vitals several times", () => {
    const once = MEASUREMENT_KINDS.filter((k) => k.perDay === "one").map((k) => k.key);
    const many = MEASUREMENT_KINDS.filter((k) => k.perDay === "many").map((k) => k.key);
    expect(once).toEqual([
      "neck",
      "waist",
      "hips",
      "chest",
      "upperArm",
      "thigh",
      "bodyFat",
      "bodyWater",
      "muscleMass",
      "boneMass",
      "restingEnergy",
      "steps",
    ]);
    expect(many).toEqual([
      "restingHeartRate",
      "bloodPressure",
      "bloodGlucose",
      "oxygenSaturation",
      "bodyTemperature",
    ]);
    expect(new Set(BUILT_IN_MEASUREMENT_KINDS).size).toBe(BUILT_IN_MEASUREMENT_KINDS.length);
  });

  it("store each in the plan's stored unit, with the feature spec's range (§18.7)", () => {
    expect(measurementKind("steps").range).toEqual([0, 200_000]);
    expect(measurementKind("bodyTemperature").range).toEqual([25, 45]);
    expect(measurementKind("boneMass").range).toEqual([0.1, 20]);
    expect(measurementKind("waist").storedUnit).toBe("cm");
    expect(measurementKind("muscleMass").storedUnit).toBe("kg");
    expect(measurementKind("bodyTemperature").storedUnit).toBe("c");
    expect(measurementKind("bloodGlucose").storedUnit).toBe("mgdl");
    for (const kind of MEASUREMENT_KINDS) expect(kind.range[0]).toBeLessThan(kind.range[1]);
  });

  it("make blood pressure the one pair", () => {
    expect(MEASUREMENT_KINDS.filter((k) => k.pair).map((k) => k.key)).toEqual(["bloodPressure"]);
  });
});

describe("MeasurementKind", () => {
  const category = fixtureId(9, 1);

  it("takes a built-in key or custom: and a category's ID", () => {
    expect(MeasurementKind.parse("waist")).toBe("waist");
    expect(MeasurementKind.parse(customMeasurementKind(category))).toBe(`custom:${category}`);
    expect(categoryIdOf(`custom:${category}`)).toBe(category);
    expect(categoryIdOf("waist")).toBeNull();
  });

  it.each(["Waist", "weight", "height", "custom:", "custom:not-an-id", ""])(
    "refuses %j",
    (value) => {
      expect(isMeasurementKind(value)).toBe(false);
    },
  );
});

describe("onceKey", () => {
  it("is the kind for a once-a-day kind, so a second save replaces the first", () => {
    expect(onceKey("waist")).toBe("waist");
    expect(onceKey("steps")).toBe("steps");
  });

  it("is null for a kind taken several times a day", () => {
    expect(onceKey("bloodPressure")).toBeNull();
  });

  it("follows a custom category's choice, which it must be given", () => {
    const kind = customMeasurementKind(fixtureId(9, 2));
    expect(onceKey(kind, "one")).toBe(kind);
    expect(onceKey(kind, "many")).toBeNull();
    expect(() => onceKey(kind)).toThrow(RangeError);
  });
});

describe("checkReading", () => {
  it("takes a value in range, at either end", () => {
    expect(checkReading("waist", { ...none, value: 1 })).toEqual([]);
    expect(checkReading("waist", { ...none, value: 300 })).toEqual([]);
    expect(checkReading("waist", { ...none, value: 0.9 })).toEqual(["valueOutOfRange"]);
    expect(checkReading("waist", { ...none, value: 300.1 })).toEqual(["valueOutOfRange"]);
    expect(checkReading("waist", none)).toEqual(["valueNeeded"]);
  });

  it("leaves out both ends of a percentage of the body: more than 0 and under 100", () => {
    expect(checkReading("bodyFat", { ...none, value: 0.1 })).toEqual([]);
    expect(checkReading("bodyFat", { ...none, value: 99.9 })).toEqual([]);
    expect(checkReading("bodyFat", { ...none, value: 0 })).toEqual(["valueOutOfRange"]);
    expect(checkReading("bodyWater", { ...none, value: 100 })).toEqual(["valueOutOfRange"]);
    expect(checkReading("oxygenSaturation", { ...none, value: 100 })).toEqual([]);
  });

  it("checks blood pressure's two numbers against their own ranges", () => {
    expect(checkReading("bloodPressure", { ...none, value: 40, value2: 20 })).toEqual([]);
    expect(checkReading("bloodPressure", { ...none, value: 39, value2: 20 })).toEqual([
      "valueOutOfRange",
    ]);
    expect(checkReading("bloodPressure", { ...none, value: 300, value2: 201 })).toEqual([
      "value2OutOfRange",
    ]);
  });

  it("needs whole numbers where a kind counts", () => {
    expect(checkReading("steps", { ...none, value: 0 })).toEqual([]);
    expect(checkReading("steps", { ...none, value: 1.5 })).toEqual(["wholeNumber"]);
    expect(checkReading("restingHeartRate", { ...none, value: 61.2 })).toEqual(["wholeNumber"]);
  });

  it("needs both numbers of blood pressure, systolic first and higher", () => {
    expect(checkReading("bloodPressure", { ...none, value: 118, value2: 76 })).toEqual([]);
    expect(checkReading("bloodPressure", { ...none, value: 118 })).toEqual(["value2Needed"]);
    expect(checkReading("bloodPressure", { ...none, value: 76, value2: 118 })).toEqual([
      "pairOrder",
    ]);
    expect(checkReading("bloodPressure", { ...none, value: 118, value2: 5 })).toEqual([
      "value2OutOfRange",
    ]);
    expect(checkReading("waist", { ...none, value: 80, value2: 1 })).toEqual(["value2NotTaken"]);
  });

  it("takes a method only on body fat, and only a known one", () => {
    expect(checkReading("bodyFat", { ...none, value: 22, method: "deurenberg" })).toEqual([]);
    expect(checkReading("bodyFat", { ...none, value: 22, method: "calipers" })).toEqual([
      "methodNotTaken",
    ]);
    expect(checkReading("waist", { ...none, value: 80, method: "deurenberg" })).toEqual([
      "methodNotTaken",
    ]);
  });

  it("takes no text on a built-in kind, and refuses a number that is not finite", () => {
    expect(checkReading("waist", { ...none, value: 80, text: "x" })).toEqual(["textNotTaken"]);
    expect(checkReading("waist", { ...none, value: Number.NaN })).toEqual(["valueOutOfRange"]);
  });
});

describe("checkCustomReading", () => {
  it("takes a number in a number category, and a text in a text one", () => {
    expect(checkCustomReading("number", { ...none, value: -3.5 })).toEqual([]);
    expect(checkCustomReading("text", { ...none, text: "Fine" })).toEqual([]);
  });

  it("refuses the other, an empty text, and a pair or a method", () => {
    expect(checkCustomReading("number", { ...none, text: "Fine" })).toEqual([
      "valueNeeded",
      "textNotTaken",
    ]);
    expect(checkCustomReading("text", { ...none, text: "  " })).toEqual(["textNeeded"]);
    expect(checkCustomReading("number", { ...none, value: 1, value2: 2, method: "x" })).toEqual([
      "value2NotTaken",
      "methodNotTaken",
    ]);
    expect(checkCustomReading("number", { ...none, value: 1_000_001 })).toEqual([
      "valueOutOfRange",
    ]);
    expect(checkCustomReading("number", { ...none, value: -1_000_000 })).toEqual([]);
    expect(checkCustomReading("text", { ...none, text: "x".repeat(201) })).toEqual(["textTooLong"]);
  });
});
