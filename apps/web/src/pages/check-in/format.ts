import {
  convert,
  convertGlucose,
  convertTemperature,
  formatAmount,
  formatReading,
  roundTo,
} from "@fitnessflare/schema";
import { strings } from "../../strings";
import { weightText } from "../today/BreakdownSheet";
import { energyAmount } from "../today/format";
import type { WeightUnit } from "../today/types";
import type {
  CheckInDay,
  CheckInThing,
  CheckInUnits,
  FastSummary,
  GlucoseUnit,
  MeasurementField,
  MeasurementKind,
  TemperatureUnit,
  Vital,
  VitalReading,
} from "./types";

const t = strings.checkIn;
const amount = strings.today.amount;

/*
 * Check-in's values as the screens show them (feature spec §18.3): converted
 * from their stored unit, rounded only here. Temperature and glucose convert
 * with the shared package's own converters (T2.4).
 */

const ONE_DECIMAL = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});
const WHOLE = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

/** A stored temperature (Celsius) in the member's unit. */
export function celsiusTo(c: number, unit: TemperatureUnit): number {
  return convertTemperature(c, "c", unit);
}

/** A stored glucose (mg/dL) in the member's unit. */
export function glucoseTo(mgdl: number, unit: GlucoseUnit): number {
  return convertGlucose(mgdl, "mgdl", unit);
}

/** A length of time: "7 h 40 min", "15 min", "16 h" (§18.3). */
export function duration(minutes: number): string {
  const whole = Math.max(0, Math.round(minutes));
  return t.duration(Math.floor(whole / 60), whole % 60);
}

/** Minutes between two moments, to the minute below. */
export function minutesBetween(from: string, to: string): number {
  return Math.floor((Date.parse(to) - Date.parse(from)) / 60_000);
}

/** A fast's length: to its end, or to now while it is under way (§24.2). */
export function fastMinutes(fast: FastSummary, now: string): number {
  return minutesBetween(fast.startedAt, fast.endedAt ?? now);
}

/** A time of day from a moment, in the member's zone: "07:40". */
export function timeIn(moment: string, timeZone: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone,
  }).format(new Date(moment));
}

/** A tape measurement in the member's unit: "34.5 in". */
export function tapeText(cm: number, unit: CheckInUnits["tape"]): string {
  return amount(formatAmount(convert(cm, "cm", unit), unit), strings.units[unit]);
}

/** A mass that follows the body weight unit (muscle and bone, §18.3); stones show as pounds. */
function massText(kg: number, unit: WeightUnit): string {
  const shown = unit === "st" ? "lb" : unit;
  return amount(ONE_DECIMAL.format(roundTo(convert(kg, "kg", shown), 1)), strings.units[shown]);
}

export function measurementName(kind: MeasurementKind): string {
  return kind.kind === "builtIn" ? t.measurements[kind.key] : kind.category.name;
}

/** A kind's key, for lists and addresses: the built-in key or the category's ID. */
export function measurementKey(kind: MeasurementKind): string {
  return kind.kind === "builtIn" ? kind.key : kind.category.id;
}

/** The symbol a kind is typed in, for its field's label. */
export function measurementSymbol(kind: MeasurementKind, units: CheckInUnits): string {
  if (kind.kind === "custom") return kind.category.unit;
  switch (kind.key) {
    case "bodyFat":
    case "bodyWater":
      return t.symbols.percent;
    case "muscleMass":
    case "boneMass":
      return strings.units[units.weight === "st" ? "lb" : units.weight];
    case "restingEnergy":
      return strings.units[units.energy];
    case "steps":
      return t.symbols.steps;
    default:
      return strings.units[units.tape];
  }
}

/** A reading's value as the history and the card show it. */
export function measurementValue(
  kind: MeasurementKind,
  value: number | string,
  units: CheckInUnits,
): string {
  if (typeof value === "string") return value;
  if (kind.kind === "custom") {
    const number = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(value);
    return kind.category.unit ? amount(number, kind.category.unit) : number;
  }
  switch (kind.key) {
    case "bodyFat":
    case "bodyWater":
      return t.percentValue(ONE_DECIMAL.format(roundTo(value, 1)));
    case "muscleMass":
    case "boneMass":
      return massText(value, units.weight);
    case "restingEnergy":
      return energyAmount(value, units.energy);
    case "steps":
      return amount(WHOLE.format(value), t.symbols.steps);
    default:
      return tapeText(value, units.tape);
  }
}

/** A value as a field starts with it, in the member's unit, with no symbol or grouping. */
export function measurementInput(
  kind: MeasurementKind,
  value: number | string,
  units: CheckInUnits,
) {
  if (typeof value === "string") return value;
  if (kind.kind === "custom") return String(value);
  switch (kind.key) {
    case "bodyFat":
    case "bodyWater":
      return String(roundTo(value, 1));
    case "muscleMass":
    case "boneMass":
      return String(roundTo(convert(value, "kg", units.weight === "st" ? "lb" : units.weight), 1));
    case "restingEnergy":
      return String(Math.round(convert(value, "kcal", units.energy)));
    case "steps":
      return String(Math.round(value));
    default:
      return String(roundTo(convert(value, "cm", units.tape), 1));
  }
}

export function vitalSymbol(vital: Vital, units: CheckInUnits): string {
  switch (vital) {
    case "restingHeartRate":
      return t.symbols.bpm;
    case "bloodPressure":
      return t.symbols.mmHg;
    case "bloodGlucose":
      return t.symbols[units.glucose];
    case "oxygenSaturation":
      return t.symbols.percent;
    case "bodyTemperature":
      return t.symbols[units.temperature];
  }
}

/** A vital's number, as typed and shown: whole, or to one decimal place where §18.3 says. */
export function vitalNumber(reading: VitalReading, units: CheckInUnits): string {
  switch (reading.vital) {
    case "bloodPressure":
      return t.pair(WHOLE.format(reading.value), WHOLE.format(reading.second ?? 0));
    case "bloodGlucose":
      return units.glucose === "mgdl"
        ? formatReading(reading.value, "mgdl")
        : ONE_DECIMAL.format(roundTo(glucoseTo(reading.value, units.glucose), 1));
    case "bodyTemperature":
      return ONE_DECIMAL.format(roundTo(celsiusTo(reading.value, units.temperature), 1));
    default:
      return WHOLE.format(reading.value);
  }
}

/** A vital with its symbol: "118/76 mmHg", "98.4 °F", "97%". */
export function vitalValue(reading: VitalReading, units: CheckInUnits): string {
  const number = vitalNumber(reading, units);
  return reading.vital === "oxygenSaturation"
    ? t.percentValue(number)
    : amount(number, vitalSymbol(reading.vital, units));
}

/** A change from the entry before, as a plain signed number (§18.4): "−0.6 lb". */
export function weightChange(kgFrom: number, kgTo: number, unit: WeightUnit): string {
  const shown = unit === "st" ? "lb" : unit;
  const delta = roundTo(convert(kgTo - kgFrom, "kg", shown), 1);
  const sign = delta > 0 ? "+" : delta < 0 ? "−" : "";
  return t.change(sign, amount(ONE_DECIMAL.format(Math.abs(delta)), strings.units[shown]));
}

/** What a measurement field on the day holds: a value, or the readings of a several-a-day category. */
function fieldLogged(field: MeasurementField): boolean {
  return field.today !== null || (field.several?.length ?? 0) > 0;
}

/** Whether a thing has something on the day, for a turned-off thing's row and the other placement's count. */
export function hasSomething(day: CheckInDay, thing: CheckInThing): boolean {
  switch (thing) {
    case "weight":
      return day.weight.today !== null;
    case "measurements":
      return day.measurements.some(fieldLogged);
    case "vitals":
      return day.vitals.readings.length > 0;
    case "fasting":
      return day.fasting.started.length > 0 || (isToday(day) && day.fasting.open !== null);
    case "mood":
      return day.mood.count > 0;
    case "mindfulness":
      return day.mindfulness.minutes > 0;
    case "sleep":
      return day.sleep.count > 0;
    case "photos":
      return day.photos.count > 0;
  }
}

export function isToday(day: Pick<CheckInDay, "date" | "today">): boolean {
  return day.date === day.today;
}

/**
 * The rows the card shows, in order (§20.1): what is turned on, then any
 * turned-off thing with something on the day. Fasting never under 18.
 */
export function rowsOf(day: CheckInDay): CheckInThing[] {
  const extra = (
    [
      "weight",
      "measurements",
      "vitals",
      "fasting",
      "mood",
      "mindfulness",
      "sleep",
      "photos",
    ] as const
  ).filter((thing) => !day.shown.includes(thing) && hasSomething(day, thing));
  return [...day.shown, ...extra].filter((thing) => !(thing === "fasting" && day.under18));
}

/** What a row says when the day holds something, or null for "Add" (§20.1). */
export function rowValue(day: CheckInDay, thing: CheckInThing): string | null {
  const units = day.units;
  switch (thing) {
    case "weight":
      return day.weight.today ? weightText(day.weight.today.kg, units.weight) : null;
    case "measurements": {
      const names = day.measurements.filter(fieldLogged).map((f) => measurementName(f.kind));
      if (names.length === 0) return null;
      if (names.length > 3) {
        return t.card.namesMore(names[0] ?? "", (names[1] ?? "").toLowerCase(), names.length - 2);
      }
      return t.card.names(names.map((name, i) => (i === 0 ? name : name.toLowerCase())));
    }
    case "vitals": {
      const sorted = [...day.vitals.readings].sort((a, b) => a.time.localeCompare(b.time));
      const latest = sorted.at(-1);
      if (!latest) return null;
      const shown = t.card.latestAt(
        latest.vital === "bloodPressure" ? vitalNumber(latest, units) : vitalValue(latest, units),
        latest.time,
      );
      return sorted.length > 1 ? `${shown} ${t.card.andMore(sorted.length - 1)}` : shown;
    }
    case "fasting": {
      const open = isToday(day) ? day.fasting.open : null;
      if (open) {
        const gone = duration(fastMinutes(open, day.now));
        return open.targetHours === null
          ? gone
          : t.card.fastOf(gone, duration(open.targetHours * 60));
      }
      if (day.fasting.started.length === 0) return null;
      return day.fasting.started.map((fast) => duration(fastMinutes(fast, day.now))).join(", ");
    }
    case "mood": {
      if (day.mood.count === 0) return null;
      // Entries with no mood (only energy, tags or a note) are counted.
      if (day.mood.latest === null) return t.card.entries(day.mood.count);
      const word = t.moods[day.mood.latest] ?? "";
      return day.mood.count > 1 ? t.card.moodCount(word, day.mood.count) : word;
    }
    case "mindfulness":
      return day.mindfulness.minutes > 0 ? duration(day.mindfulness.minutes) : null;
    case "sleep": {
      if (day.sleep.count === 0) return null;
      const total = duration(day.sleep.minutes);
      return day.sleep.count > 1 ? t.card.sleepCount(total, day.sleep.count) : total;
    }
    case "photos":
      return day.photos.count > 0 ? t.card.photosOf(day.photos.count) : null;
  }
}

// Moments and the phone's local times (§18.2): a fast and a sleep are typed
// as local times and stored as moments; a length is always between moments.

const PARTS = new Map<string, Intl.DateTimeFormat>();

/** A moment as the phone's local date and time in a zone: "2026-11-29T23:10". */
export function localOf(moment: string, timeZone: string): string {
  let format = PARTS.get(timeZone);
  if (!format) {
    format = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    });
    PARTS.set(timeZone, format);
  }
  const part = Object.fromEntries(
    format.formatToParts(new Date(moment)).map((p) => [p.type, p.value]),
  );
  return `${part.year}-${part.month}-${part.day}T${part.hour}:${part.minute}`;
}

/**
 * The moment a local date and time names in a zone. A time a clock change
 * skips is moved on by the change; one it repeats is the first of the two.
 */
export function momentOf(local: string, timeZone: string): string {
  const asUtc = Date.parse(`${local}:00Z`);
  const offset = (at: number) =>
    Date.parse(`${localOf(new Date(at).toISOString(), timeZone)}:00Z`) - at;
  const first = asUtc - offset(asUtc);
  const second = asUtc - offset(first);
  const named = [first, second].filter(
    (at) => localOf(new Date(at).toISOString(), timeZone) === local,
  );
  // No moment names a skipped time: the later guess is the time moved on by the change.
  const at = named.length > 0 ? Math.min(...named) : Math.max(first, second);
  return new Date(at).toISOString();
}

/** The local date of a moment in a zone. */
export function dateIn(moment: string, timeZone: string): string {
  return localOf(moment, timeZone).slice(0, 10);
}

/** A moment as its short day and time: "Sun 29 Nov, 23:10". */
export function dayTime(moment: string, timeZone: string): string {
  const local = localOf(moment, timeZone);
  return t.at(strings.today.shortDay(local.slice(0, 10)), local.slice(11));
}

/** How far a fast has gone towards its target, from 0 to 1; a fast past it is full. */
export function fastShare(fast: FastSummary, now: string): number {
  if (fast.targetHours === null) return 0;
  return Math.min(1, Math.max(0, fastMinutes(fast, now) / (fast.targetHours * 60)));
}

/** When a fast reaches its target, as a moment. */
export function fastTargetAt(fast: FastSummary): string | null {
  if (fast.targetHours === null) return null;
  return new Date(Date.parse(fast.startedAt) + fast.targetHours * 3_600_000).toISOString();
}
