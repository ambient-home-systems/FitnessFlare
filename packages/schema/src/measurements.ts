import { z } from "zod";
import { Fast, MindfulSession, MoodEntry, SleepSession } from "./checkin";
import { addDays, LocalDate, LocalTime } from "./dates";
import { Id } from "./id";
import { Pose } from "./photos";
import { LIMITS, Name, Note, Timestamp } from "./primitives";
import { WeightEntry } from "./profile";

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

// ---------------------------------------------------------------------------
// The API (T2.5): categories, readings and a day of Check-in.

/** The latest day a check-in row may be logged on, from the server's clock (feature spec §18.2). */
export function latestCheckInDay(now: Date): LocalDate {
  // No time zone is more than a day ahead of UTC, so a day after the UTC
  // date is the furthest any phone's today can honestly be.
  return addDays(now.toISOString().slice(0, 10), 1);
}

/** True when a check-in row on this day would be logged ahead (feature spec §18.2). */
export function isAhead(localDate: LocalDate, now: Date): boolean {
  return localDate > latestCheckInDay(now);
}

/** A custom category's unit: a label the member types, which may be empty. */
export const CategoryUnit = z.string().trim().max(LIMITS.customUnitLength);

/** A member's own thing to measure (feature spec §29.2). */
export const MeasurementCategory = z.object({
  id: Id,
  /** `custom:<id>`: the kind its readings carry. */
  kind: z.string(),
  name: z.string(),
  unit: z.string(),
  valueType: CategoryValueType,
  perDay: PerDay,
  sort: z.number().int(),
  archived: z.boolean(),
  version: z.number().int(),
  createdAt: Timestamp,
  updatedAt: Timestamp,
});
export type MeasurementCategory = z.infer<typeof MeasurementCategory>;

export const MeasurementCategoriesResponse = z.object({
  categories: z.array(MeasurementCategory),
});
export type MeasurementCategoriesResponse = z.infer<typeof MeasurementCategoriesResponse>;

export const MeasurementCategoryResponse = z.object({ category: MeasurementCategory });
export type MeasurementCategoryResponse = z.infer<typeof MeasurementCategoryResponse>;

/** `POST /measurement-categories` with the client's ID. The unit, type and per-day are set here for good. */
export const CreateMeasurementCategoryRequest = z
  .object({
    id: Id,
    name: Name,
    unit: CategoryUnit,
    valueType: CategoryValueType,
    perDay: PerDay,
    sort: z.number().int().min(0).max(1000),
  })
  .strict();
export type CreateMeasurementCategoryRequest = z.infer<typeof CreateMeasurementCategoryRequest>;

/** `PATCH /measurement-categories/:id`: the name, the order, archived. Nothing else changes. */
export const UpdateMeasurementCategoryRequest = z
  .object({
    version: z.number().int().positive(),
    name: Name.optional(),
    sort: z.number().int().min(0).max(1000).optional(),
    archived: z.boolean().optional(),
  })
  .strict();
export type UpdateMeasurementCategoryRequest = z.infer<typeof UpdateMeasurementCategoryRequest>;

/** A custom category's text reading. */
export const ReadingText = z.string().trim().min(1).max(LIMITS.customTextLength);

/** A reading, as the API gives it. Values are in the kind's stored unit. */
export const Measurement = z.object({
  id: Id,
  localDate: LocalDate,
  localTime: LocalTime.nullable(),
  kind: z.string(),
  value: z.number().nullable(),
  value2: z.number().nullable(),
  text: z.string().nullable(),
  method: BodyFatMethod.nullable(),
  note: z.string().nullable(),
  version: z.number().int(),
  createdAt: Timestamp,
  updatedAt: Timestamp,
});
export type Measurement = z.infer<typeof Measurement>;

export const MeasurementResponse = z.object({ measurement: Measurement });
export type MeasurementResponse = z.infer<typeof MeasurementResponse>;

export const MeasurementsResponse = z.object({ measurements: z.array(Measurement) });
export type MeasurementsResponse = z.infer<typeof MeasurementsResponse>;

/** `GET /measurements`: one kind's readings between two days, both included, newest first. */
export const MeasurementsQuery = z
  .object({ kind: MeasurementKind, from: LocalDate, to: LocalDate })
  .strict();
export type MeasurementsQuery = z.infer<typeof MeasurementsQuery>;

const readingFields = {
  value: z.number().nullable().default(null),
  value2: z.number().nullable().default(null),
  text: ReadingText.nullable().default(null),
  method: BodyFatMethod.nullable().default(null),
};

/**
 * `POST /measurements` with the client's ID: one reading. A kind taken once a
 * day replaces that day's reading and keeps its ID; sending a deleted
 * reading's ID again puts it back (Undo).
 */
export const CreateMeasurementRequest = z
  .object({
    id: Id,
    localDate: LocalDate,
    localTime: LocalTime.nullable().default(null),
    kind: MeasurementKind,
    ...readingFields,
    note: Note.nullable().default(null),
  })
  .strict();
export type CreateMeasurementRequest = z.infer<typeof CreateMeasurementRequest>;

/**
 * `PATCH /measurements/:id`, naming the version read. The values are sent
 * whole, so an estimate changed by hand says it is no longer one; the day,
 * the time and the note only when they change.
 */
export const UpdateMeasurementRequest = z
  .object({
    version: z.number().int().positive(),
    localDate: LocalDate.optional(),
    localTime: LocalTime.nullable().optional(),
    values: z.object(readingFields).strict().optional(),
    note: Note.nullable().optional(),
  })
  .strict();
export type UpdateMeasurementRequest = z.infer<typeof UpdateMeasurementRequest>;

/**
 * `POST /measurements/days/:date`, with an `Idempotency-Key`: the
 * measurements sheet's Save (feature spec §22.2). Every kind it sets is taken
 * once a day; each replaces the day's reading of its kind or is made with the
 * ID given. `remove` names readings to delete. All of it is written, or none.
 */
export const SaveMeasurementDayRequest = z
  .object({
    set: z
      .array(z.object({ id: Id, kind: MeasurementKind, ...readingFields }).strict())
      .max(MEASUREMENT_KINDS.length + LIMITS.measurementCategories),
    remove: z.array(Id).max(MEASUREMENT_KINDS.length + LIMITS.measurementCategories),
  })
  .strict()
  .refine(
    (body) => new Set(body.set.map((item) => item.kind)).size === body.set.length,
    "A kind is there twice",
  );
export type SaveMeasurementDayRequest = z.infer<typeof SaveMeasurementDayRequest>;

/** A reading's latest value before a day, for "Last: 34.5 in, 3 Dec" (feature spec §22.2). */
export const LastReading = z.object({
  kind: z.string(),
  localDate: LocalDate,
  value: z.number().nullable(),
  value2: z.number().nullable(),
  text: z.string().nullable(),
});
export type LastReading = z.infer<typeof LastReading>;

/**
 * `GET /check-in/:date`: everything Check-in shows for a day, in one answer
 * (Phase 2 plan §5). T2.6 added fasts, mood, mindfulness and sleep; T2.7 adds photos.
 */
export const CheckInDayResponse = z.object({
  date: LocalDate,
  /** The day's weight, or null. */
  weight: WeightEntry.nullable(),
  /** The latest weight before the day, for the empty row's "Last:". */
  lastWeight: WeightEntry.nullable(),
  /** The day's readings, of every kind, oldest time first. A deleted category's are left out. */
  measurements: z.array(Measurement),
  /** For each kind taken once a day, its latest reading before the day. */
  last: z.array(LastReading),
  /** The member's categories, archived ones included, in their order. */
  categories: z.array(MeasurementCategory),
  /** The fasts that started on the day, the earliest first (T2.6). */
  fasts: z.array(Fast),
  /** The fast that is open, whichever day it started on, or null (feature spec §20.1). */
  openFast: Fast.nullable(),
  /** The day's mood entries, the earliest first. */
  mood: z.array(MoodEntry),
  /** The day's mindfulness sessions, the earliest first. */
  mindfulness: z.array(MindfulSession),
  /** The sleep sessions that ended on the day, the earliest first. */
  sleep: z.array(SleepSession),
  /**
   * The poses the day has progress photos for, in pose order (T2.7): Today's
   * "1 of 3". Nothing else of a photo, since this answer is kept on the phone.
   */
  photos: z.array(Pose),
});
export type CheckInDayResponse = z.infer<typeof CheckInDayResponse>;
