import {
  ageOn,
  type BodyFatMethod,
  type CheckInDayResponse,
  categoryIdOf,
  customMeasurementKind,
  estimateBodyFat,
  type LastReading,
  type LocalDate,
  type Measurement,
  type MeasurementCategory,
  type Profile,
  type Fast as ServerFast,
  type MindfulSession as ServerMindful,
  type MoodEntry as ServerMood,
  type ProgressPhoto as ServerPhoto,
  type SleepSession as ServerSleep,
  type WeightEntry as ServerWeight,
  type Settings,
  SHEET_MEASUREMENT_KINDS,
  VITAL_KINDS,
} from "@fitnessflare/schema";
import { localOf } from "./format";
import {
  BUILT_IN_MEASUREMENTS,
  type BuiltInMeasurement,
  type Category,
  type CheckInDay,
  type CheckInSettings,
  type CheckInThing,
  type CheckInUnits,
  type EstimateInputs,
  type EstimateMethod,
  type EstimateResults,
  type Fast,
  type FastSummary,
  type MeasurementField,
  type MeasurementKind,
  type MindfulSession,
  type MoodEntry,
  type MoodLevel,
  type Photo,
  type Reading,
  type SleepSession,
  VITALS,
  type Vital,
  type VitalReading,
  type WeightEntry,
} from "./types";

/*
 * The server's Check-in mapped to what the screens are given (T2.18), and
 * the What to show screen's choices mapped back to the settings. Values stay
 * in their stored units; the screens convert them.
 */

/**
 * The things the app connects: all eight since T2.19 connected fasting,
 * mood, mindfulness, sleep and photos.
 */
export const CONNECTED_THINGS: readonly CheckInThing[] = [
  "weight",
  "measurements",
  "vitals",
  "fasting",
  "mood",
  "mindfulness",
  "sleep",
  "photos",
];

const ESTIMATE_METHODS: Record<EstimateMethod, BodyFatMethod> = {
  tape: "hodgdonBeckett",
  bmi: "deurenberg",
};

/** The screens' name for a method, from the shared package's. */
export function estimateMethodOf(method: string | null): EstimateMethod | undefined {
  if (method === "hodgdonBeckett") return "tape";
  if (method === "deurenberg") return "bmi";
  return undefined;
}

/** The shared package's name for a method, from the screens'. */
export function bodyFatMethodOf(method: EstimateMethod): BodyFatMethod {
  return ESTIMATE_METHODS[method];
}

export function checkInUnits(settings: Settings): CheckInUnits {
  return { ...settings.units };
}

export function toCategory(category: MeasurementCategory, readings = 0): Category {
  return {
    id: category.id,
    name: category.name,
    unit: category.unit,
    type: category.valueType,
    often: category.perDay === "one" ? "daily" : "several",
    archived: category.archived,
    readings,
  };
}

const isBuiltIn = (key: string): key is BuiltInMeasurement =>
  (BUILT_IN_MEASUREMENTS as readonly string[]).includes(key);
const isVital = (key: string): key is Vital => (VITALS as readonly string[]).includes(key);

/** The server's kind (`waist`, `custom:<id>`) as the screens name it; null for a vital or a deleted category. */
export function kindOf(kind: string, categories: MeasurementCategory[]): MeasurementKind | null {
  if (isBuiltIn(kind)) return { kind: "builtIn", key: kind };
  const id = categoryIdOf(kind);
  const category = id === null ? undefined : categories.find((c) => c.id === id);
  return category ? { kind: "custom", category: toCategory(category) } : null;
}

/** The server's kind for one the screens name: its key, or `custom:<category id>`. */
export function serverKind(kind: MeasurementKind): string {
  return kind.kind === "builtIn" ? kind.key : customMeasurementKind(kind.category.id);
}

/** A kind's key on the screens (`waist`, or a category's ID) as the server names it. */
export function serverKindOfKey(key: string): string {
  return isBuiltIn(key) || isVital(key) ? key : customMeasurementKind(key);
}

export function toReading(m: Measurement): Reading {
  return {
    id: m.id,
    version: m.version,
    date: m.localDate,
    time: m.localTime,
    value: m.text ?? m.value ?? 0,
    estimated: estimateMethodOf(m.method),
    note: m.note,
  };
}

export function toVital(m: Measurement): VitalReading {
  return {
    id: m.id,
    version: m.version,
    vital: m.kind as Vital,
    date: m.localDate,
    // A vital always has a time; one without (an import) is read as midnight.
    time: m.localTime ?? "00:00",
    value: m.value ?? 0,
    ...(m.value2 === null ? {} : { second: m.value2 }),
    note: m.note,
  };
}

export function toWeight(w: ServerWeight): WeightEntry {
  return { id: w.id, version: w.version, date: w.localDate, kg: w.weightKg };
}

function lastOf(last: LastReading | undefined): Reading | null {
  if (!last) return null;
  return {
    id: `last-${last.kind}`,
    version: 0,
    date: last.localDate,
    time: null,
    value: last.text ?? last.value ?? 0,
    note: null,
  };
}

/**
 * The measurements sheet's fields (§22.2): every kind the member has turned
 * on, the built-in ones first in their order, then their own categories in
 * theirs, and any other kind with something on the day, so that it can be
 * seen and changed. An archived category has no field unless the day holds
 * one of its readings; a deleted one has none.
 */
export function measurementFields(
  answer: CheckInDayResponse,
  on: readonly string[],
): MeasurementField[] {
  const onSet = new Set(on);
  const logged = new Set(answer.measurements.map((m) => m.kind));
  const fields: MeasurementField[] = [];
  for (const key of SHEET_MEASUREMENT_KINDS) {
    if (!onSet.has(key) && !logged.has(key)) continue;
    const today = answer.measurements.find((m) => m.kind === key);
    fields.push({
      kind: { kind: "builtIn", key: key as BuiltInMeasurement },
      today: today ? toReading(today) : null,
      last: lastOf(answer.last.find((l) => l.kind === key)),
    });
  }
  for (const category of [...answer.categories].sort((a, b) => a.sort - b.sort)) {
    const kind = customMeasurementKind(category.id);
    const readings = answer.measurements.filter((m) => m.kind === kind);
    if (readings.length === 0 && (category.archived || !onSet.has(kind))) continue;
    const field: MeasurementField = {
      kind: { kind: "custom", category: toCategory(category) },
      today: null,
      last: null,
    };
    if (category.perDay === "many") {
      field.several = readings.map(toReading);
    } else {
      const today = readings[0];
      field.today = today ? toReading(today) : null;
      field.last = lastOf(answer.last.find((l) => l.kind === kind));
    }
    fields.push(field);
  }
  return fields;
}

/** The vitals the sheet lists: those turned on, and any with a reading on the day, in their order. */
export function vitalsOn(answer: CheckInDayResponse, on: readonly string[]): Vital[] {
  const logged = new Set(answer.measurements.map((m) => m.kind));
  return VITALS.filter((vital) => on.includes(vital) || logged.has(vital));
}

/** Whether the member is under 18 on a day (feature spec §18.5); no birth date is not under 18. */
export function under18On(profile: Profile | null, date: LocalDate): boolean {
  return profile?.birthDate ? ageOn(profile.birthDate, date) < 18 : false;
}

/**
 * A day of Check-in as the card is given it (§20). Only the things this
 * release connects are shown, and only their values are carried.
 */
export function checkInDay(input: {
  answer: CheckInDayResponse;
  settings: Settings;
  today: LocalDate;
  now: string;
  timeZone: string;
  under18: boolean;
}): CheckInDay {
  const { answer, settings } = input;
  const choices = settings.checkIn;
  return {
    date: answer.date,
    today: input.today,
    now: input.now,
    timeZone: input.timeZone,
    units: checkInUnits(settings),
    under18: input.under18,
    shown: choices.order.filter(
      (thing) => choices.on.includes(thing) && CONNECTED_THINGS.includes(thing),
    ),
    weight: {
      today: answer.weight ? toWeight(answer.weight) : null,
      last: answer.lastWeight ? toWeight(answer.lastWeight) : null,
    },
    measurements: measurementFields(answer, choices.measurements),
    vitals: {
      on: vitalsOn(answer, choices.vitals),
      readings: answer.measurements.filter((m) => isVital(m.kind)).map(toVital),
    },
    fasting: {
      open: answer.openFast ? fastSummary(answer.openFast) : null,
      started: answer.fasts.map(fastSummary),
    },
    mood: { latest: latestMood(answer.mood), count: answer.mood.length },
    mindfulness: { minutes: answer.mindfulness.reduce((sum, s) => sum + s.minutes, 0) },
    sleep: {
      minutes: answer.sleep.reduce(
        (sum, s) => sum + Math.max(0, minutesBetween(s.startedAt, s.endedAt)),
        0,
      ),
      count: answer.sleep.length,
    },
    photos: { count: answer.photos.length },
  };
}

// T2.19: fasting, mood, mindfulness, sleep and photos.

const minutesBetween = (from: string, to: string) =>
  Math.floor((Date.parse(to) - Date.parse(from)) / 60_000);

function fastSummary(fast: ServerFast): FastSummary {
  return { startedAt: fast.startedAt, endedAt: fast.endedAt, targetHours: fast.targetHours };
}

export function toFast(fast: ServerFast): Fast {
  return { ...fastSummary(fast), id: fast.id, version: fast.version, note: fast.note };
}

/** The mood word Today's row shows: the latest entry's that has a mood (§20.1). */
function latestMood(entries: ServerMood[]): MoodLevel | null {
  const sorted = [...entries].sort((a, b) => a.localTime.localeCompare(b.localTime));
  for (let i = sorted.length - 1; i >= 0; i--) {
    const mood = sorted[i]?.mood;
    if (mood != null) return mood as MoodLevel;
  }
  return null;
}

export function toMood(entry: ServerMood): MoodEntry {
  return {
    id: entry.id,
    version: entry.version,
    date: entry.localDate,
    time: entry.localTime,
    mood: entry.mood as MoodLevel | null,
    energy: entry.energy as MoodLevel | null,
    tags: entry.tags,
    note: entry.note,
  };
}

export function toMindful(session: ServerMindful): MindfulSession {
  return {
    id: session.id,
    version: session.version,
    date: session.localDate,
    time: session.localTime,
    minutes: session.minutes,
    kind: session.kind,
    note: session.note,
  };
}

export function toSleep(session: ServerSleep): SleepSession {
  return {
    id: session.id,
    version: session.version,
    date: session.localDate,
    bedAt: session.startedAt,
    wakeAt: session.endedAt,
    note: session.note,
    stages: session.stages && session.stages.length > 0 ? session.stages : null,
  };
}

/** A photo's shape when the install made no display copy: the 3 by 4 of the places. */
const NO_COPY_SIZE = { width: 1536, height: 2048 };

/** A photo as the screens draw it: its display copy's address, or its thumbnail's in a list. */
export function toPhoto(photo: ServerPhoto, src: string): Photo {
  return {
    id: photo.id,
    date: photo.localDate,
    pose: photo.pose,
    src,
    width: photo.width ?? NO_COPY_SIZE.width,
    height: photo.height ?? NO_COPY_SIZE.height,
  };
}

/**
 * The bedtime and wake time a new sleep session begins at (§27): those of
 * the member's last session, as local times, or 23:00 and 07:00.
 */
export function usualSleep(
  sessions: SleepSession[],
  timeZone: string,
): { bed: string; wake: string } {
  const last = [...sessions].sort((a, b) => b.wakeAt.localeCompare(a.wakeAt))[0];
  if (!last) return { bed: "23:00", wake: "07:00" };
  return {
    bed: localOf(last.bedAt, timeZone).slice(11),
    wake: localOf(last.wakeAt, timeZone).slice(11),
  };
}

/** The latest reading of a kind on or before the day: the day's, or the last before it. */
function onOrBefore(
  answer: CheckInDayResponse,
  kind: string,
): { cm: number; date: LocalDate } | null {
  const today = answer.measurements.find((m) => m.kind === kind && m.value !== null);
  if (today?.value != null) return { cm: today.value, date: today.localDate };
  const last = answer.last.find((l) => l.kind === kind);
  return last?.value != null ? { cm: last.value, date: last.localDate } : null;
}

/** What the body fat estimate is given (§22.3): the profile, and the latest of each on or before the day. */
export function estimateInputs(
  answer: CheckInDayResponse,
  profile: Profile | null,
): EstimateInputs {
  const weight = answer.weight ?? answer.lastWeight;
  return {
    sex: profile?.sex ?? "unsaid",
    heightCm: profile?.heightCm ?? null,
    age: profile?.birthDate ? ageOn(profile.birthDate, answer.date) : 0,
    weight: weight ? { kg: weight.weightKg, date: weight.localDate } : null,
    neck: onOrBefore(answer, "neck"),
    waist: onOrBefore(answer, "waist"),
    hips: onOrBefore(answer, "hips"),
  };
}

/** Each method's figure from the shared package, or null where it gives none. */
export function estimateResults(inputs: EstimateInputs, profile: Profile | null): EstimateResults {
  const input = {
    sex: inputs.sex === "unsaid" ? null : inputs.sex,
    age: profile?.birthDate ? inputs.age : null,
    heightCm: inputs.heightCm,
    weightKg: inputs.weight?.kg ?? null,
    neckCm: inputs.neck?.cm ?? null,
    waistCm: inputs.waist?.cm ?? null,
    hipsCm: inputs.hips?.cm ?? null,
  };
  const figure = (method: EstimateMethod) => {
    const estimate = estimateBodyFat(bodyFatMethodOf(method), input);
    return estimate.ok ? Math.round(estimate.percent * 10) / 10 : null;
  };
  return { tape: figure("tape"), bmi: figure("bmi") };
}

/** What to show (§29.1) as the screen is given it. */
export function checkInSettingsOf(
  settings: Settings,
  categories: MeasurementCategory[],
  under18: boolean,
): CheckInSettings {
  const choices = settings.checkIn;
  return {
    order: [...choices.order],
    on: [...choices.on],
    measurements: [
      ...SHEET_MEASUREMENT_KINDS.map((key) => ({ key, on: choices.measurements.includes(key) })),
      ...categories
        .filter((category) => !category.archived)
        .map((category) => ({
          key: category.id,
          on: choices.measurements.includes(customMeasurementKind(category.id)),
        })),
    ],
    vitals: VITAL_KINDS.filter((vital) => choices.vitals.includes(vital)) as Vital[],
    fastTargetHours: choices.fastTargetHours ?? 16,
    under18,
  };
}

/**
 * The settings with What to show's choices. A kind on the screen that the
 * member did not see (an archived or deleted category's) keeps what it had.
 */
export function withCheckIn(settings: Settings, chosen: CheckInSettings): Settings {
  const seen = new Set(chosen.measurements.map((m) => serverKindOfKey(m.key)));
  const kept = settings.checkIn.measurements.filter((kind) => !seen.has(kind));
  return {
    ...settings,
    checkIn: {
      ...settings.checkIn,
      order: [...chosen.order],
      on: chosen.order.filter((thing) => chosen.on.includes(thing)),
      measurements: [
        ...chosen.measurements.filter((m) => m.on).map((m) => serverKindOfKey(m.key)),
        ...kept,
      ],
      vitals: VITALS.filter((vital) => chosen.vitals.includes(vital)),
      fastTargetHours:
        settings.checkIn.fastTargetHours === null && chosen.fastTargetHours === 16
          ? null
          : chosen.fastTargetHours,
    },
  };
}
