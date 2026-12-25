import type { LiftUnit, SetRecords } from "@fitnessflare/schema";
import { strings } from "../../../strings";
import type { SetNumbers, TrainingUnits } from "./types";

const t = strings.workout;

const LB_KG = 0.45359237;
const M_PER_MILE = 1609.344;
const M_PER_YARD = 0.9144;

/** A number with as many decimal places as it has, up to two, with no trailing zeros (§38.3). */
function upToTwo(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(rounded + 0);
}

/** Kilograms in the unit weights are lifted in, as a number. */
export function liftNumber(kg: number, unit: LiftUnit): number {
  const value = unit === "lb" ? kg / LB_KG : kg;
  return Math.round(value * 100) / 100 + 0;
}

/** A weight's number alone, for a field: "225", "102.5". */
export function liftField(kg: number, unit: LiftUnit): string {
  return upToTwo(liftNumber(kg, unit));
}

/** A weight lifted with its unit: "225 lb", "102.5 kg" (§38.3). */
export function liftText(kg: number, unit: LiftUnit): string {
  return t.weight(upToTwo(liftNumber(kg, unit)), t.units[unit]);
}

/** An estimated maximum, whole, in the unit weights are lifted in: "177 lb" (§47). */
export function estimateText(kg: number, unit: LiftUnit): string {
  const whole = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(
    Math.round(liftNumber(kg, unit)),
  );
  return t.weight(whole, t.units[unit]);
}

/** Volume, whole, in the unit weights are lifted in: "12,450 lb" (§38.3). */
export function volumeText(kg: number, unit: LiftUnit): string {
  const whole = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(
    Math.round(liftNumber(kg, unit)),
  );
  return t.weight(whole, t.units[unit]);
}

/** A set's time as minutes and seconds, and above an hour hours too: "1:30", "1:02:05" (§38.3). */
export function clockText(seconds: number): string {
  const whole = Math.max(0, Math.round(seconds));
  const h = Math.floor(whole / 3600);
  const m = Math.floor((whole % 3600) / 60);
  const s = String(whole % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}

/** A workout's length in words: "52 min", "1 h 5 min". */
export function lengthText(seconds: number): string {
  const minutes = Math.max(1, Math.round(seconds / 60));
  return t.length(Math.floor(minutes / 60), minutes % 60);
}

/**
 * A set's distance in the member's unit: metres or kilometres for one on
 * kilometres, yards or miles for one on miles (§38.3).
 */
export function distanceText(metres: number, unit: TrainingUnits["distance"]): string {
  if (unit === "km") {
    return metres >= 1000
      ? t.distance(upToTwo(metres / 1000), t.units.km)
      : t.distance(upToTwo(metres), t.units.m);
  }
  const miles = metres / M_PER_MILE;
  return miles >= 0.25
    ? t.distance(upToTwo(miles), t.units.mi)
    : t.distance(upToTwo(metres / M_PER_YARD), t.units.yd);
}

/** A signed weight for added or assisted weight: "+20 lb", "−30 lb", or "Bodyweight" (§43.3). */
export function addedText(kg: number | null, unit: LiftUnit): string {
  if (kg === null || kg === 0) return t.bodyweight;
  const text = liftText(Math.abs(kg), unit);
  return kg > 0 ? t.added(text) : t.assisted(text);
}

/** A set in one line, as "Last time" and a history show it: "185 lb × 8", "+20 lb × 8", "1:30" (§43.2). */
export function setText(set: SetNumbers, records: SetRecords, units: TrainingUnits): string {
  switch (records) {
    case "weight_reps":
      return t.timesReps(liftText(set.weightKg ?? 0, units.weight), set.reps ?? 0);
    case "weighted_reps":
      return t.timesReps(addedText(set.weightKg, units.weight), set.reps ?? 0);
    case "reps":
      return t.reps(set.reps ?? 0);
    case "time":
      return clockText(set.durationS ?? 0);
    case "distance_time": {
      const parts = [
        set.distanceM === null ? null : distanceText(set.distanceM, units.distance),
        set.durationS === null ? null : clockText(set.durationS),
      ].filter((part): part is string => part !== null);
      return t.list(parts);
    }
  }
}

/** Whole minutes between two moments, for the time gone in a workout (§38.2). */
export function minutesGone(from: string, to: string): number {
  return Math.max(0, Math.floor((Date.parse(to) - Date.parse(from)) / 60_000));
}

/** Whole seconds from one moment to another; below zero when the second is earlier. */
export function secondsBetween(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / 1000);
}

/** The distance unit a set's field takes: kilometres or miles. */
export function distanceField(metres: number, unit: TrainingUnits["distance"]): string {
  return upToTwo(unit === "km" ? metres / 1000 : metres / M_PER_MILE);
}

/** A number typed in a field: a point or a comma for decimals; null when it is not one. */
function typedNumber(text: string): number | null {
  const clean = text.trim().replace(",", ".");
  if (!/^\d*\.?\d+$|^\d+\.$/.test(clean)) return null;
  const value = Number(clean);
  return Number.isFinite(value) ? value : null;
}

/** A weight typed in the unit weights are lifted in, as kilograms; null when empty or not a number. */
export function readLift(text: string, unit: LiftUnit): number | null {
  const value = typedNumber(text);
  if (value === null) return null;
  return unit === "lb" ? value * LB_KG : value;
}

/** Reps typed: a whole number, or null. */
export function readReps(text: string): number | null {
  const clean = text.trim();
  return /^\d+$/.test(clean) ? Number(clean) : null;
}

/** A time typed as "90", "1:30" or "1:02:05", in seconds; null when it is not one (§38.3). */
export function readClock(text: string): number | null {
  const clean = text.trim();
  if (!/^\d+(:\d{1,2}){0,2}$/.test(clean)) return null;
  const parts = clean.split(":").map(Number);
  const seconds = parts.reduce((sum, part) => sum * 60 + part, 0);
  return seconds > 0 ? seconds : null;
}

/** A distance typed in kilometres or miles, as metres; null when it is not one. */
export function readDistance(text: string, unit: TrainingUnits["distance"]): number | null {
  const value = typedNumber(text);
  if (value === null || value <= 0) return null;
  return unit === "km" ? value * 1000 : value * M_PER_MILE;
}
