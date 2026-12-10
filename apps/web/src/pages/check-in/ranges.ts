import { convert } from "@fitnessflare/schema";
import { MGDL_PER_MMOL } from "./format";
import type { BuiltInMeasurement, CheckInUnits, MeasurementKind, Vital } from "./types";

/*
 * The ranges of feature spec §18.7, each in its stored unit, for the mock
 * screens' "Check this number". None is a health rule. The task that builds
 * each row on the server (T2.5) adds them to `LIMITS` in the shared package,
 * and these then read from there.
 */

type Range = { low: number; high: number; lowOpen?: boolean; highOpen?: boolean };

const MEASUREMENT_RANGES: Record<BuiltInMeasurement, Range> = {
  neck: { low: 1, high: 300 },
  waist: { low: 1, high: 300 },
  hips: { low: 1, high: 300 },
  chest: { low: 1, high: 300 },
  upperArm: { low: 1, high: 300 },
  thigh: { low: 1, high: 300 },
  bodyFat: { low: 0, high: 100, lowOpen: true, highOpen: true },
  bodyWater: { low: 0, high: 100, lowOpen: true, highOpen: true },
  muscleMass: { low: 1, high: 300 },
  boneMass: { low: 0.1, high: 20 },
  restingEnergy: { low: 300, high: 10_000 },
  steps: { low: 0, high: 200_000 },
};

const CUSTOM_RANGE: Range = { low: -1_000_000, high: 1_000_000 };

export const VITAL_RANGES: Record<Vital, Range> = {
  restingHeartRate: { low: 20, high: 250 },
  bloodPressure: { low: 40, high: 300 },
  bloodGlucose: { low: 10, high: 1000 },
  oxygenSaturation: { low: 50, high: 100 },
  bodyTemperature: { low: 25, high: 45 },
};
export const DIASTOLIC_RANGE: Range = { low: 20, high: 200 };

function inRange(value: number, range: Range): boolean {
  if (!Number.isFinite(value)) return false;
  const above = range.lowOpen ? value > range.low : value >= range.low;
  const below = range.highOpen ? value < range.high : value <= range.high;
  return above && below;
}

/** A number as typed: null when blank, NaN when it is not a number. */
export function typedNumber(text: string): number | null {
  const trimmed = text.trim().replace(/,/g, "");
  if (trimmed === "") return null;
  const value = Number(trimmed);
  return Number.isFinite(value) ? value : Number.NaN;
}

/** What a measurement field holds, typed in the member's unit, in its stored unit. */
export function measurementStored(
  kind: MeasurementKind,
  typed: number,
  units: CheckInUnits,
): number {
  if (kind.kind === "custom") return typed;
  switch (kind.key) {
    case "bodyFat":
    case "bodyWater":
    case "steps":
      return typed;
    case "muscleMass":
    case "boneMass":
      return convert(typed, units.weight === "st" ? "lb" : units.weight, "kg");
    case "restingEnergy":
      return convert(typed, units.energy, "kcal");
    default:
      return convert(typed, units.tape, "cm");
  }
}

export function measurementInRange(kind: MeasurementKind, stored: number): boolean {
  return inRange(stored, kind.kind === "custom" ? CUSTOM_RANGE : MEASUREMENT_RANGES[kind.key]);
}

/** A vital typed in the member's unit, in its stored unit (°C, mg/dL). */
export function vitalStored(vital: Vital, typed: number, units: CheckInUnits): number {
  if (vital === "bodyTemperature" && units.temperature === "f") return ((typed - 32) * 5) / 9;
  if (vital === "bloodGlucose" && units.glucose === "mmol") return typed * MGDL_PER_MMOL;
  return typed;
}

export function vitalInRange(vital: Vital, stored: number): boolean {
  return inRange(stored, VITAL_RANGES[vital]);
}

export function diastolicInRange(stored: number): boolean {
  return inRange(stored, DIASTOLIC_RANGE);
}
