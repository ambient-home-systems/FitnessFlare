import { z } from "zod";
import { Id } from "./id";
import { LIMITS } from "./primitives";

/*
 * Measurement kinds (Phase 2 plan §5 and §6.1 to §6.2; built in T2.4): every
 * dated reading but weight, which keeps its own table. A reading's kind is a
 * built-in key from the list below, or `custom:<id>` for one of the member's
 * own categories, whose unit is a label the app converts nothing in.
 *
 * Each built-in kind is stored in one unit and shown in the member's: a
 * length in centimetres, a body mass in kilograms, energy in kilocalories, a
 * temperature in Celsius and a blood glucose in mg/dL. The list, the ranges
 * (feature spec §18.7) and which kinds are taken once a day are this
 * project's own. A range is a
 * guard against a typo, as `LIMITS` is, and never a health rule: the app
 * gives no reading a colour, a range or a word like "high" (the plan's
 * decision 8).
 *
 * The list is validated here, not with `CHECK`, because it will grow.
 */

/** What a kind measures, which decides how it is shown and in which of the member's units. */
export const MeasurementQuantity = z.enum([
  "length",
  "bodyMass",
  "percent",
  "energy",
  "count",
  "heartRate",
  "pressure",
  "glucose",
  "temperature",
]);
export type MeasurementQuantity = z.infer<typeof MeasurementQuantity>;

/** Groups a settings screen lists the kinds under. */
export const MeasurementGroup = z.enum(["tape", "composition", "activity", "vital"]);
export type MeasurementGroup = z.infer<typeof MeasurementGroup>;

/** How often a kind is taken: once a day (saving again replaces it) or several times. */
export const PerDay = z.enum(["one", "many"]);
export type PerDay = z.infer<typeof PerDay>;

export type MeasurementDefinition = {
  readonly key: string;
  readonly quantity: MeasurementQuantity;
  readonly group: MeasurementGroup;
  /** The unit it is stored in, by name. */
  readonly storedUnit: "cm" | "kg" | "percent" | "kcal" | "count" | "bpm" | "mmHg" | "mgdl" | "c";
  /**
   * The lowest and highest value accepted, in the stored unit: both included,
   * or both left out where `openEnds` is set (a percentage of the body is
   * more than 0 and under 100).
   */
  readonly range: readonly [number, number];
  readonly openEnds?: boolean;
  /** A pair's second number's range: blood pressure's diastolic. */
  readonly range2?: readonly [number, number];
  readonly perDay: PerDay;
  /** A pair: blood pressure's systolic over diastolic. The second number is `value2`. */
  readonly pair: boolean;
  /** Whether it is a whole number: steps, beats a minute, millimetres of mercury. */
  readonly whole: boolean;
};

/** Every built-in kind, in the order a settings screen lists them. */
export const MEASUREMENT_KINDS = [
  // Tape measurements, once a day, in centimetres.
  {
    key: "neck",
    quantity: "length",
    group: "tape",
    storedUnit: "cm",
    range: [1, 300],
    perDay: "one",
    pair: false,
    whole: false,
  },
  {
    key: "waist",
    quantity: "length",
    group: "tape",
    storedUnit: "cm",
    range: [1, 300],
    perDay: "one",
    pair: false,
    whole: false,
  },
  {
    key: "hips",
    quantity: "length",
    group: "tape",
    storedUnit: "cm",
    range: [1, 300],
    perDay: "one",
    pair: false,
    whole: false,
  },
  {
    key: "chest",
    quantity: "length",
    group: "tape",
    storedUnit: "cm",
    range: [1, 300],
    perDay: "one",
    pair: false,
    whole: false,
  },
  {
    key: "upperArm",
    quantity: "length",
    group: "tape",
    storedUnit: "cm",
    range: [1, 300],
    perDay: "one",
    pair: false,
    whole: false,
  },
  {
    key: "thigh",
    quantity: "length",
    group: "tape",
    storedUnit: "cm",
    range: [1, 300],
    perDay: "one",
    pair: false,
    whole: false,
  },
  // Body composition, once a day.
  {
    key: "bodyFat",
    quantity: "percent",
    group: "composition",
    storedUnit: "percent",
    range: [0, 100],
    openEnds: true,
    perDay: "one",
    pair: false,
    whole: false,
  },
  {
    key: "bodyWater",
    quantity: "percent",
    group: "composition",
    storedUnit: "percent",
    range: [0, 100],
    openEnds: true,
    perDay: "one",
    pair: false,
    whole: false,
  },
  {
    key: "muscleMass",
    quantity: "bodyMass",
    group: "composition",
    storedUnit: "kg",
    range: [1, 300],
    perDay: "one",
    pair: false,
    whole: false,
  },
  {
    key: "boneMass",
    quantity: "bodyMass",
    group: "composition",
    storedUnit: "kg",
    range: [0.1, 20],
    perDay: "one",
    pair: false,
    whole: false,
  },
  /** A measured resting energy, from a clinic or a scale (plan §9). */
  {
    key: "restingEnergy",
    quantity: "energy",
    group: "composition",
    storedUnit: "kcal",
    range: [300, 10_000],
    perDay: "one",
    pair: false,
    whole: false,
  },
  // Activity, once a day.
  {
    key: "steps",
    quantity: "count",
    group: "activity",
    storedUnit: "count",
    range: [0, 200_000],
    perDay: "one",
    pair: false,
    whole: true,
  },
  // Vitals, several a day (plan §6.2).
  {
    key: "restingHeartRate",
    quantity: "heartRate",
    group: "vital",
    storedUnit: "bpm",
    range: [20, 250],
    perDay: "many",
    pair: false,
    whole: true,
  },
  {
    key: "bloodPressure",
    quantity: "pressure",
    group: "vital",
    storedUnit: "mmHg",
    range: [40, 300],
    range2: [20, 200],
    perDay: "many",
    pair: true,
    whole: true,
  },
  {
    key: "bloodGlucose",
    quantity: "glucose",
    group: "vital",
    storedUnit: "mgdl",
    range: [10, 1_000],
    perDay: "many",
    pair: false,
    whole: false,
  },
  {
    key: "oxygenSaturation",
    quantity: "percent",
    group: "vital",
    storedUnit: "percent",
    range: [50, 100],
    perDay: "many",
    pair: false,
    whole: false,
  },
  {
    key: "bodyTemperature",
    quantity: "temperature",
    group: "vital",
    storedUnit: "c",
    range: [25, 45],
    perDay: "many",
    pair: false,
    whole: false,
  },
] as const satisfies readonly MeasurementDefinition[];

/** A built-in kind's key. */
export type BuiltInMeasurementKind = (typeof MEASUREMENT_KINDS)[number]["key"];

export const BUILT_IN_MEASUREMENT_KINDS = MEASUREMENT_KINDS.map(
  (kind) => kind.key,
) as BuiltInMeasurementKind[];
export const BuiltInMeasurementKind = z.enum(
  BUILT_IN_MEASUREMENT_KINDS as [BuiltInMeasurementKind, ...BuiltInMeasurementKind[]],
);

const BY_KEY = new Map<string, MeasurementDefinition>(MEASUREMENT_KINDS.map((k) => [k.key, k]));

/** A built-in kind's definition. */
export function measurementKind(key: BuiltInMeasurementKind): MeasurementDefinition {
  return BY_KEY.get(key) as MeasurementDefinition;
}

const CUSTOM_PREFIX = "custom:";

/** The kind of a reading in one of the member's own categories, from the category's ID. */
export function customMeasurementKind(categoryId: Id): `custom:${string}` {
  return `${CUSTOM_PREFIX}${categoryId}`;
}

/** The category's ID in a custom kind, or null for a built-in one. */
export function categoryIdOf(kind: string): string | null {
  return kind.startsWith(CUSTOM_PREFIX) ? kind.slice(CUSTOM_PREFIX.length) : null;
}

/** True for a built-in key, or `custom:` and an ID. */
export function isMeasurementKind(value: string): boolean {
  if (BY_KEY.has(value)) return true;
  const id = categoryIdOf(value);
  return id !== null && Id.safeParse(id).success;
}

/** A reading's kind: built in, or `custom:<category id>`. */
export const MeasurementKind = z.string().refine(isMeasurementKind, "Not a measurement");
export type MeasurementKind = BuiltInMeasurementKind | `custom:${string}`;

/** What a custom category holds: numbers, or text. Set when it is made and not changed. */
export const CategoryValueType = z.enum(["number", "text"]);
export type CategoryValueType = z.infer<typeof CategoryValueType>;

/**
 * The `once_key` a reading is stored with: the kind itself for a kind taken
 * once a day, so a second save on the day replaces the first through the
 * unique index on (member, day, once key); null for a kind taken several
 * times a day, which the index lets stand any number of times. A custom
 * category says which it is.
 */
export function onceKey(kind: MeasurementKind, customPerDay?: PerDay): string | null {
  const definition = BY_KEY.get(kind);
  const perDay = definition ? definition.perDay : customPerDay;
  if (perDay === undefined)
    throw new RangeError(`A custom kind needs its category's per-day: ${kind}`);
  return perDay === "one" ? kind : null;
}

// ---------------------------------------------------------------------------
// Body fat methods (bodyfat.ts holds the arithmetic).

/** How a body fat reading was estimated; a typed one has none. */
export const BodyFatMethod = z.enum(["hodgdonBeckett", "deurenberg"]);
export type BodyFatMethod = z.infer<typeof BodyFatMethod>;

// ---------------------------------------------------------------------------
// A reading's values.

/** The values of a reading, as the server stores them. */
export type ReadingValues = {
  value: number | null;
  value2: number | null;
  text: string | null;
  method: string | null;
};

/** Whether a value, or a pair's second number, is within a kind's range, in its stored unit. */
export function withinRange(
  definition: MeasurementDefinition,
  value: number,
  second = false,
): boolean {
  const [min, max] = second && definition.range2 ? definition.range2 : definition.range;
  if (!Number.isFinite(value)) return false;
  return definition.openEnds ? value > min && value < max : value >= min && value <= max;
}

/** What is wrong with a reading's values, by field, for a built-in kind. Empty when it may be saved. */
export type ReadingProblem =
  | "valueNeeded"
  | "valueOutOfRange"
  | "wholeNumber"
  | "value2Needed"
  | "value2NotTaken"
  | "value2OutOfRange"
  | "pairOrder"
  | "textNotTaken"
  | "methodNotTaken";

/**
 * Checks a reading of a built-in kind: a value within the kind's range in
 * its stored unit, a whole number where the kind counts, the second number
 * of a pair (and systolic above diastolic), no text, and a method only on
 * body fat. A custom category's reading is checked against its value type
 * by `checkCustomReading()`.
 */
export function checkReading(
  kind: BuiltInMeasurementKind,
  values: ReadingValues,
): ReadingProblem[] {
  const definition = measurementKind(kind);
  const out: ReadingProblem[] = [];
  const inRange = (n: number) => withinRange(definition, n);
  const inRange2 = (n: number) => withinRange(definition, n, true);
  if (values.value === null) out.push("valueNeeded");
  else if (!inRange(values.value)) out.push("valueOutOfRange");
  else if (definition.whole && !Number.isInteger(values.value)) out.push("wholeNumber");
  if (definition.pair) {
    if (values.value2 === null) out.push("value2Needed");
    else if (!inRange2(values.value2)) out.push("value2OutOfRange");
    else if (definition.whole && !Number.isInteger(values.value2)) out.push("wholeNumber");
    else if (values.value !== null && values.value <= values.value2) out.push("pairOrder");
  } else if (values.value2 !== null) {
    out.push("value2NotTaken");
  }
  if (values.text !== null) out.push("textNotTaken");
  if (
    values.method !== null &&
    (kind !== "bodyFat" || !BodyFatMethod.safeParse(values.method).success)
  ) {
    out.push("methodNotTaken");
  }
  return [...new Set(out)];
}

/** The largest number a custom category takes either way: a guard against a typo (feature spec §18.7). */
export const CUSTOM_VALUE_LIMIT = 1_000_000;

/** Checks a reading in a custom category: a number or a text, as the category holds, and nothing else. */
export function checkCustomReading(
  valueType: CategoryValueType,
  values: ReadingValues,
): (
  | "valueNeeded"
  | "valueOutOfRange"
  | "textNeeded"
  | "textTooLong"
  | "textNotTaken"
  | "value2NotTaken"
  | "methodNotTaken"
)[] {
  const out: ReturnType<typeof checkCustomReading> = [];
  if (valueType === "number") {
    if (values.value === null) out.push("valueNeeded");
    else if (!Number.isFinite(values.value) || Math.abs(values.value) > CUSTOM_VALUE_LIMIT) {
      out.push("valueOutOfRange");
    }
    if (values.text !== null) out.push("textNotTaken");
  } else {
    if (values.text === null || values.text.trim() === "") out.push("textNeeded");
    else if (values.text.length > LIMITS.customTextLength) out.push("textTooLong");
    if (values.value !== null) out.push("valueOutOfRange");
  }
  if (values.value2 !== null) out.push("value2NotTaken");
  if (values.method !== null) out.push("methodNotTaken");
  return out;
}
