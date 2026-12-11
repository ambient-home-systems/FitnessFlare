import {
  CUSTOM_VALUE_LIMIT,
  convert,
  convertGlucose,
  convertTemperature,
  measurementKind,
  withinRange,
} from "@fitnessflare/schema";
import type { CheckInUnits, MeasurementKind, Vital } from "./types";

/*
 * A number as the member types it, turned into its stored unit, and checked
 * against the ranges of feature spec §18.7 that the shared package holds
 * (`MEASUREMENT_KINDS`), so the screen's "Check this number" and the
 * server's refusal are the same rule. None is a health rule.
 */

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
  if (kind.kind === "custom") {
    return Number.isFinite(stored) && Math.abs(stored) <= CUSTOM_VALUE_LIMIT;
  }
  const definition = measurementKind(kind.key);
  return withinRange(definition, stored) && (!definition.whole || Number.isInteger(stored));
}

/** A vital typed in the member's unit, in its stored unit (°C, mg/dL). */
export function vitalStored(vital: Vital, typed: number, units: CheckInUnits): number {
  if (vital === "bodyTemperature") return convertTemperature(typed, units.temperature, "c");
  if (vital === "bloodGlucose") return convertGlucose(typed, units.glucose, "mgdl");
  return typed;
}

export function vitalInRange(vital: Vital, stored: number): boolean {
  const definition = measurementKind(vital);
  return withinRange(definition, stored) && (!definition.whole || Number.isInteger(stored));
}

/** Blood pressure's lower number, in its own range. */
export function diastolicInRange(stored: number): boolean {
  const definition = measurementKind("bloodPressure");
  return withinRange(definition, stored, true) && Number.isInteger(stored);
}
