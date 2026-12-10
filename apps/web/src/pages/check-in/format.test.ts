import { convert } from "@fitnessflare/schema";
import { describe, expect, it } from "vitest";
import { CHECK_IN_DAYS, METRIC_CHECK_IN_UNITS, US_CHECK_IN_UNITS } from "../../mock/checkIn";
import {
  duration,
  fastMinutes,
  measurementValue,
  rowsOf,
  rowValue,
  vitalValue,
  weightChange,
} from "./format";
import { measurementInRange, measurementStored, vitalStored } from "./ranges";
import type { VitalReading } from "./types";

const reading = (fields: Partial<VitalReading>): VitalReading => ({
  id: "r",
  version: 1,
  vital: "restingHeartRate",
  date: "2026-11-30",
  time: "07:00",
  value: 60,
  note: null,
  ...fields,
});

describe("lengths of time", () => {
  it("are hours and minutes, never a decimal", () => {
    expect(duration(460)).toBe("7 h 40 min");
    expect(duration(15)).toBe("15 min");
    expect(duration(16 * 60)).toBe("16 h");
    expect(duration(0)).toBe("0 min");
  });

  it("count a fast to now while it is under way, and to its end after", () => {
    const fast = { startedAt: "2026-11-30T04:20:00Z", endedAt: null, targetHours: 16 };
    expect(fastMinutes(fast, "2026-11-30T17:40:00Z")).toBe(13 * 60 + 20);
    expect(fastMinutes({ ...fast, endedAt: "2026-11-30T20:20:00Z" }, "2026-12-01T00:00:00Z")).toBe(
      16 * 60,
    );
  });
});

describe("values in the member's units", () => {
  it("shows a change as a plain signed number", () => {
    const kg = (lb: number) => convert(lb, "lb", "kg");
    expect(weightChange(kg(183), kg(182.4), "lb")).toBe("−0.6 lb");
    expect(weightChange(kg(182.4), kg(183), "lb")).toBe("+0.6 lb");
    expect(weightChange(kg(182.4), kg(182.4), "lb")).toBe("0.0 lb");
  });

  it("converts tape, temperature and glucose only for display", () => {
    const waist = { kind: "builtIn", key: "waist" } as const;
    expect(measurementValue(waist, convert(36.5, "in", "cm"), US_CHECK_IN_UNITS)).toBe("36.5 in");
    expect(measurementValue(waist, 92.71, METRIC_CHECK_IN_UNITS)).toBe("92.7 cm");
    const temperature = reading({ vital: "bodyTemperature", value: 37 });
    expect(vitalValue(temperature, US_CHECK_IN_UNITS)).toBe("98.6 °F");
    expect(vitalValue(temperature, METRIC_CHECK_IN_UNITS)).toBe("37.0 °C");
    const glucose = reading({ vital: "bloodGlucose", value: 90.08 });
    expect(vitalValue(glucose, US_CHECK_IN_UNITS)).toBe("90 mg/dL");
    expect(vitalValue(glucose, METRIC_CHECK_IN_UNITS)).toBe("5.0 mmol/L");
    expect(
      vitalValue(reading({ vital: "bloodPressure", value: 118, second: 76 }), US_CHECK_IN_UNITS),
    ).toBe("118/76 mmHg");
  });

  it("stores what is typed in the stored unit, and checks the range there", () => {
    const waist = { kind: "builtIn", key: "waist" } as const;
    expect(measurementStored(waist, 10, US_CHECK_IN_UNITS)).toBeCloseTo(25.4);
    expect(measurementInRange(waist, measurementStored(waist, 3.65, US_CHECK_IN_UNITS))).toBe(true);
    expect(measurementInRange(waist, measurementStored(waist, 0.2, US_CHECK_IN_UNITS))).toBe(false);
    const fat = { kind: "builtIn", key: "bodyFat" } as const;
    expect(measurementInRange(fat, 0)).toBe(false);
    expect(measurementInRange(fat, 100)).toBe(false);
    expect(vitalStored("bodyTemperature", 98.6, US_CHECK_IN_UNITS)).toBeCloseTo(37);
    expect(vitalStored("bloodGlucose", 5, METRIC_CHECK_IN_UNITS)).toBeCloseTo(90.08);
  });
});

describe("Today's Check-in rows", () => {
  it("names up to three measurements, then the first two and how many more", () => {
    expect(rowValue(CHECK_IN_DAYS.full, "measurements")).toBe("Waist, hips and 2 more");
  });

  it("shows the latest vital with its time, and how many others", () => {
    expect(rowValue(CHECK_IN_DAYS.full, "vitals")).toBe("121/78 at 07:45 and 4 more");
  });

  it("counts a fast in progress against its target", () => {
    expect(rowValue(CHECK_IN_DAYS.fastEarly, "fasting")).toBe("13 h 20 min of 16 h");
    expect(rowValue(CHECK_IN_DAYS.fastPast, "fasting")).toBe("16 h 40 min of 16 h");
  });

  it("shows a turned-off thing that has something on the day, after the rest", () => {
    expect(rowsOf(CHECK_IN_DAYS.turnedOff)).toEqual(["weight", "measurements", "vitals"]);
  });

  it("never shows Fasting under 18", () => {
    expect(rowsOf(CHECK_IN_DAYS.under18)).not.toContain("fasting");
  });

  it("leaves a row empty, for Add, when the day holds nothing", () => {
    expect(rowValue(CHECK_IN_DAYS.usual, "weight")).toBeNull();
    expect(rowValue(CHECK_IN_DAYS.weightLogged, "weight")).toBe("181.8 lb");
  });
});
