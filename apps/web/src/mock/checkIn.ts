import { addDays, convert, type LocalDate } from "@fitnessflare/schema";
import { alex, fixtureId } from "@fitnessflare/schema/fixtures";
import type {
  Category,
  CheckInDay,
  CheckInSettings,
  CheckInUnits,
  EstimateInputs,
  Fast,
  MeasurementField,
  MindfulKind,
  MindfulSession,
  MoodEntry,
  Photo,
  Pose,
  Reading,
  SleepSession,
  SleepStage,
  StageSpan,
  VitalReading,
  WeightEntry,
} from "../pages/check-in/types";
import { BUILT_IN_MEASUREMENTS } from "../pages/check-in/types";
import { MOCK_TODAY } from "./today";

/*
 * Alex's invented Check-in (T2.9): weights, tape measurements, vitals and
 * categories for the mock screens. Every value is in its stored unit. None
 * of it is a real person's, and the estimate figures were worked by hand
 * from the two publications for these invented inputs.
 */

const WEIGHT_GROUP = 0x70;
const READING_GROUP = 0x71;
const VITAL_GROUP = 0x72;
const CATEGORY_GROUP = 0x73;

export const US_CHECK_IN_UNITS: CheckInUnits = {
  energy: "kcal",
  water: "floz",
  weight: "lb",
  height: "ftin",
  tape: "in",
  temperature: "f",
  glucose: "mgdl",
};

export const METRIC_CHECK_IN_UNITS: CheckInUnits = {
  energy: "kj",
  water: "ml",
  weight: "kg",
  height: "cm",
  tape: "cm",
  temperature: "c",
  glucose: "mmoll",
};

/** 12:40 in New York on the mock's Monday. */
export const MOCK_NOW = "2026-11-30T17:40:00Z";
export const MOCK_NOW_TIME = "12:40";

const lb = (pounds: number) => convert(pounds, "lb", "kg");
const inches = (n: number) => convert(n, "in", "cm");
const day = (n: number): LocalDate => addDays(MOCK_TODAY, n);

// Weight: a slow drift down over three months, most mornings of the week.

const WEIGHT_POUNDS = [
  189.2, 188.6, 188.9, 188.1, 187.7, 187.9, 187.2, 186.8, 186.4, 186.9, 186.1, 185.7, 185.2, 185.6,
  185.0, 184.6, 184.1, 184.4, 183.8, 183.5, 183.9, 183.2, 182.8, 183.0, 182.4,
];

/** Every fourth day back from the day before the mock's today, the oldest first. */
export const WEIGHTS: WeightEntry[] = WEIGHT_POUNDS.map((pounds, i) => ({
  id: fixtureId(WEIGHT_GROUP, i + 1),
  version: 1,
  date: day(-1 - (WEIGHT_POUNDS.length - 1 - i) * 4),
  kg: lb(pounds),
}));

/** The last weight before today: 182.4 lb on Sunday. */
export const LAST_WEIGHT = WEIGHTS.at(-1) as WeightEntry;

/** Today's weight, once logged. */
export const TODAY_WEIGHT: WeightEntry = {
  id: fixtureId(WEIGHT_GROUP, 40),
  version: 1,
  date: MOCK_TODAY,
  kg: lb(181.8),
};

// Categories (§29.2): Alex's own.

export const CATEGORIES: Category[] = [
  {
    id: fixtureId(CATEGORY_GROUP, 1),
    name: "Grip strength",
    unit: "kg",
    type: "number",
    often: "daily",
    archived: false,
    readings: 12,
  },
  {
    id: fixtureId(CATEGORY_GROUP, 2),
    name: "Push-ups",
    unit: "reps",
    type: "number",
    often: "several",
    archived: false,
    readings: 42,
  },
  {
    id: fixtureId(CATEGORY_GROUP, 3),
    name: "Knee",
    unit: "",
    type: "text",
    often: "daily",
    archived: false,
    readings: 9,
  },
  {
    id: fixtureId(CATEGORY_GROUP, 4),
    name: "Plank",
    unit: "s",
    type: "number",
    often: "daily",
    archived: true,
    readings: 20,
  },
];

const GRIP = CATEGORIES[0] as Category;
const PUSH_UPS = CATEGORIES[1] as Category;
const KNEE = CATEGORIES[2] as Category;

/** Thirty categories, archived ones included: the cap. */
export const CATEGORIES_AT_CAP: Category[] = Array.from({ length: 30 }, (_, i) => ({
  id: fixtureId(CATEGORY_GROUP, 100 + i),
  name: i < 4 ? (CATEGORIES[i] as Category).name : `Category ${i + 1}`,
  unit: i % 3 === 0 ? "cm" : "",
  type: i % 5 === 4 ? "text" : "number",
  often: i % 4 === 1 ? "several" : "daily",
  archived: i >= 26,
  readings: (i * 7) % 40,
}));

// Measurement readings.

let readingN = 0;
function reading(date: LocalDate, value: number | string, extra: Partial<Reading> = {}): Reading {
  readingN += 1;
  return {
    id: fixtureId(READING_GROUP, readingN),
    version: 1,
    date,
    time: null,
    value,
    note: null,
    ...extra,
  };
}

/** Waist every two weeks, in centimetres. */
export const WAIST_READINGS: Reading[] = [37.5, 37.25, 37.0, 37.0, 36.75, 36.5].map((n, i) =>
  reading(day(-77 + i * 14), inches(n), i === 3 ? { note: "After a long run." } : {}),
);

/** Body fat: two typed from the scale, one estimated from the tape. */
export const BODY_FAT_READINGS: Reading[] = [
  reading(day(-60), 23.4),
  reading(day(-30), 22.6),
  reading(day(-7), 21.2, { estimated: "tape" }),
];

export const NECK_READING = reading(day(-7), inches(15.5));
export const HIPS_READING = reading(day(-7), inches(40));
export const OLD_NECK_READING = reading("2026-10-02", inches(15.5));

export const KNEE_READINGS: Reading[] = [
  reading(day(-10), "Stiff on the stairs"),
  reading(day(-4), "Fine after the bike"),
  reading(day(-1), "A little sore"),
];

export const PUSH_UP_READINGS: Reading[] = [
  reading(MOCK_TODAY, 20, { time: "07:15" }),
  reading(MOCK_TODAY, 15, { time: "12:05" }),
];

export const GRIP_READINGS: Reading[] = [reading(day(-3), 46), reading(day(-1), 47.5)];

const kindOf = (key: (typeof BUILT_IN_MEASUREMENTS)[number]) => ({ kind: "builtIn", key }) as const;

/** Alex's usual fields: waist and body fat, with the last of each under an empty field. */
export const FIELDS_EMPTY: MeasurementField[] = [
  { kind: kindOf("waist"), today: null, last: WAIST_READINGS.at(-1) ?? null },
  { kind: kindOf("bodyFat"), today: null, last: BODY_FAT_READINGS.at(-1) ?? null },
];

export const TODAY_WAIST = reading(MOCK_TODAY, inches(36.25));
export const TODAY_BODY_FAT = reading(MOCK_TODAY, 21.0);

export const FIELDS_LOGGED: MeasurementField[] = [
  { kind: kindOf("waist"), today: TODAY_WAIST, last: WAIST_READINGS.at(-1) ?? null },
  { kind: kindOf("bodyFat"), today: TODAY_BODY_FAT, last: BODY_FAT_READINGS.at(-1) ?? null },
];

/** Just one kind turned on. */
export const FIELDS_ONE: MeasurementField[] = FIELDS_EMPTY.slice(0, 1);

/** Many kinds: the tape, body composition, energy and steps, some logged today. */
export const FIELDS_MANY: MeasurementField[] = [
  { kind: kindOf("neck"), today: null, last: NECK_READING },
  { kind: kindOf("waist"), today: TODAY_WAIST, last: WAIST_READINGS.at(-1) ?? null },
  { kind: kindOf("hips"), today: reading(MOCK_TODAY, inches(39.75)), last: HIPS_READING },
  { kind: kindOf("chest"), today: null, last: null },
  { kind: kindOf("bodyFat"), today: TODAY_BODY_FAT, last: BODY_FAT_READINGS.at(-1) ?? null },
  { kind: kindOf("muscleMass"), today: null, last: reading(day(-7), lb(142.6)) },
  { kind: kindOf("restingEnergy"), today: null, last: null },
  { kind: kindOf("steps"), today: reading(MOCK_TODAY, 6412), last: null },
];

/** The member's own categories in the sheet: a number, one taken several times a day, and text. */
export const FIELDS_CUSTOM: MeasurementField[] = [
  { kind: kindOf("waist"), today: null, last: WAIST_READINGS.at(-1) ?? null },
  { kind: { kind: "custom", category: GRIP }, today: null, last: GRIP_READINGS.at(-1) ?? null },
  {
    kind: { kind: "custom", category: PUSH_UPS },
    today: null,
    several: PUSH_UP_READINGS,
    last: null,
  },
  { kind: { kind: "custom", category: KNEE }, today: null, last: KNEE_READINGS.at(-1) ?? null },
];

export const GRIP_KIND = { kind: "custom", category: GRIP } as const;
export const KNEE_KIND = { kind: "custom", category: KNEE } as const;
export const PUSH_UPS_KIND = { kind: "custom", category: PUSH_UPS } as const;
export const PUSH_UP_HISTORY: Reading[] = [
  ...PUSH_UP_READINGS,
  reading(day(-1), 25, { time: "07:30" }),
  reading(day(-1), 18, { time: "18:10" }),
  reading(day(-2), 22, { time: "08:00" }),
];

// Vitals.

let vitalN = 0;
function vital(fields: Omit<VitalReading, "id" | "version" | "note"> & { note?: string }) {
  vitalN += 1;
  return { id: fixtureId(VITAL_GROUP, vitalN), version: 1, note: null, ...fields };
}

export const TODAY_VITALS: VitalReading[] = [
  vital({ vital: "restingHeartRate", date: MOCK_TODAY, time: "06:55", value: 58 }),
  vital({ vital: "bloodPressure", date: MOCK_TODAY, time: "07:40", value: 118, second: 76 }),
  vital({
    vital: "bloodPressure",
    date: MOCK_TODAY,
    time: "07:45",
    value: 121,
    second: 78,
    note: "Second reading, sitting.",
  }),
  vital({ vital: "bloodGlucose", date: MOCK_TODAY, time: "07:30", value: 94 }),
  vital({ vital: "bodyTemperature", date: MOCK_TODAY, time: "07:35", value: 36.8 }),
];

export const BLOOD_PRESSURE_HISTORY: VitalReading[] = [
  ...TODAY_VITALS.filter((r) => r.vital === "bloodPressure"),
  vital({ vital: "bloodPressure", date: day(-1), time: "07:50", value: 117, second: 75 }),
  vital({ vital: "bloodPressure", date: day(-3), time: "07:20", value: 122, second: 79 }),
  vital({ vital: "bloodPressure", date: day(-3), time: "21:10", value: 115, second: 74 }),
  vital({ vital: "bloodPressure", date: day(-8), time: "07:35", value: 119, second: 77 }),
];

// Days.

const nothing: Omit<CheckInDay, "shown"> = {
  date: MOCK_TODAY,
  today: MOCK_TODAY,
  now: MOCK_NOW,
  timeZone: alex.timeZone,
  units: US_CHECK_IN_UNITS,
  under18: false,
  weight: { today: null, last: LAST_WEIGHT },
  measurements: FIELDS_EMPTY,
  vitals: { on: ["restingHeartRate", "bloodPressure"], readings: [] },
  fasting: { open: null, started: [] },
  mood: { latest: null, count: 0 },
  mindfulness: { minutes: 0 },
  sleep: { minutes: 0, count: 0 },
  photos: { count: 0 },
};

const EVERYTHING = [
  "weight",
  "measurements",
  "vitals",
  "fasting",
  "mood",
  "mindfulness",
  "sleep",
  "photos",
] as const;

/** A fast begun at 23:20 last night, 13 h 20 min ago, of 16 h. */
const EARLY_FAST = { startedAt: "2026-11-30T04:20:00Z", endedAt: null, targetHours: 16 };
/** A fast begun at 20:00 last night, 16 h 40 min ago: past its 16 h. */
const PAST_FAST = { startedAt: "2026-11-30T01:00:00Z", endedAt: null, targetHours: 16 };

const full: CheckInDay = {
  ...nothing,
  shown: [...EVERYTHING],
  weight: { today: TODAY_WEIGHT, last: LAST_WEIGHT },
  measurements: FIELDS_MANY,
  vitals: {
    on: ["restingHeartRate", "bloodPressure", "bloodGlucose", "bodyTemperature"],
    readings: TODAY_VITALS,
  },
  fasting: { open: EARLY_FAST, started: [] },
  mood: { latest: 4, count: 2 },
  mindfulness: { minutes: 15 },
  sleep: { minutes: 460, count: 1 },
  photos: { count: 1 },
};

export const CHECK_IN_DAYS = {
  newMember: { ...nothing, shown: ["weight"], weight: { today: null, last: null } },
  usual: { ...nothing, shown: ["weight", "measurements", "vitals"] },
  weightLogged: {
    ...nothing,
    shown: ["weight", "measurements", "vitals"],
    weight: { today: TODAY_WEIGHT, last: LAST_WEIGHT },
  },
  allEmpty: { ...nothing, shown: [...EVERYTHING] },
  full,
  fastEarly: {
    ...nothing,
    shown: ["weight", "fasting"],
    fasting: { open: EARLY_FAST, started: [] },
  },
  fastPast: { ...nothing, shown: ["weight", "fasting"], fasting: { open: PAST_FAST, started: [] } },
  /** Vitals turned off, with two readings on the day: its row still shows. */
  turnedOff: {
    ...nothing,
    shown: ["weight", "measurements"],
    vitals: { on: [], readings: TODAY_VITALS.slice(0, 2) },
  },
  past: {
    ...full,
    date: day(-1),
    weight: { today: LAST_WEIGHT, last: WEIGHTS.at(-2) ?? null },
    measurements: FIELDS_EMPTY,
    vitals: { on: full.vitals.on, readings: [] },
    fasting: {
      open: EARLY_FAST,
      started: [
        { startedAt: "2026-11-29T01:10:00Z", endedAt: "2026-11-29T17:50:00Z", targetHours: 16 },
      ],
    },
    mood: { latest: 3, count: 1 },
    mindfulness: { minutes: 0 },
    sleep: { minutes: 425, count: 2 },
    photos: { count: 0 },
  },
  future: { ...nothing, date: day(1), shown: ["weight", "measurements", "vitals"] },
  allOff: { ...nothing, shown: [] },
  under18: { ...nothing, under18: true, shown: ["weight", "measurements", "fasting", "mood"] },
} satisfies Record<string, CheckInDay>;

// The estimate (§22.3).

/** Everything present: Alex's height and sex, 41 on the day, the latest weight and tape. */
export const ESTIMATE_INPUTS: EstimateInputs = {
  sex: "male",
  heightCm: 178,
  age: 41,
  weight: { kg: LAST_WEIGHT.kg, date: LAST_WEIGHT.date },
  neck: { cm: inches(15.5), date: day(-7) },
  waist: { cm: inches(36.5), date: day(-7) },
  hips: null,
};

/**
 * Worked by hand for these inputs. Hodgdon and Beckett (1984), men:
 * 86.010 log10(36.5 − 15.5) − 70.041 log10(70.08) + 36.76 = 21.2. Deurenberg,
 * Weststrate and Seidell (1991): 1.2 × 26.11 + 0.23 × 41 − 10.8 − 5.4 = 24.6.
 */
export const ESTIMATE_RESULTS = { tape: 21.2, bmi: 24.6 };

export const ESTIMATE_MISSING: EstimateInputs = { ...ESTIMATE_INPUTS, neck: null };
export const ESTIMATE_OLD: EstimateInputs = {
  ...ESTIMATE_INPUTS,
  neck: { cm: OLD_NECK_READING.value as number, date: OLD_NECK_READING.date },
  waist: { cm: inches(37), date: "2026-10-02" },
};
export const ESTIMATE_NO_SEX: EstimateInputs = { ...ESTIMATE_INPUTS, sex: "unsaid" };

// Settings (§29.1).

export const NEW_MEMBER_SETTINGS: CheckInSettings = {
  order: [...EVERYTHING],
  on: ["weight"],
  measurements: BUILT_IN_MEASUREMENTS.map((key) => ({ key, on: false })),
  vitals: [],
  fastTargetHours: 16,
  under18: false,
};

export const EVERYTHING_ON_SETTINGS: CheckInSettings = {
  order: ["weight", "measurements", "vitals", "sleep", "mood", "fasting", "mindfulness", "photos"],
  on: [...EVERYTHING],
  measurements: [
    ...BUILT_IN_MEASUREMENTS.map((key) => ({
      key,
      on: ["neck", "waist", "hips", "bodyFat", "muscleMass", "steps"].includes(key),
    })),
    { key: GRIP.id, on: true },
    { key: PUSH_UPS.id, on: true },
  ],
  vitals: ["restingHeartRate", "bloodPressure", "bloodGlucose"],
  fastTargetHours: 16,
  under18: false,
};

export const UNDER_18_SETTINGS: CheckInSettings = {
  ...NEW_MEMBER_SETTINGS,
  on: ["weight", "mood"],
  under18: true,
};

// T2.10: fasting, mood, mindfulness, sleep and photos (§24 to §28). Alex is
// in New York, five hours behind UTC in late November.

const FAST_GROUP = 0x74;
const MOOD_GROUP = 0x75;
const MINDFUL_GROUP = 0x76;
const SLEEP_GROUP = 0x77;
const PHOTO_GROUP = 0x78;

export const MOCK_ZONE = alex.timeZone;

/** The fast under way since 23:20 last night, of 16 h: 13 h 20 min gone. */
export const OPEN_FAST: Fast = {
  ...EARLY_FAST,
  id: fixtureId(FAST_GROUP, 1),
  version: 1,
  note: null,
};

/** The same fast begun at 20:00: past its target. */
export const PAST_TARGET_FAST: Fast = { ...OPEN_FAST, ...PAST_FAST };

/** A fast with no target. */
export const NO_TARGET_FAST: Fast = { ...OPEN_FAST, targetHours: null };

/** Earlier fasts, ended: one past its target, one short of it, one with no target. */
export const PAST_FASTS: Fast[] = [
  {
    id: fixtureId(FAST_GROUP, 2),
    version: 1,
    startedAt: "2026-11-29T01:10:00Z",
    endedAt: "2026-11-29T17:50:00Z",
    targetHours: 16,
    note: null,
  },
  {
    id: fixtureId(FAST_GROUP, 3),
    version: 1,
    startedAt: "2026-11-27T01:30:00Z",
    endedAt: "2026-11-27T15:45:00Z",
    targetHours: 16,
    note: "Broke it early for a breakfast meeting.",
  },
  {
    id: fixtureId(FAST_GROUP, 4),
    version: 1,
    startedAt: "2026-11-24T00:45:00Z",
    endedAt: "2026-11-24T19:05:00Z",
    targetHours: 18,
    note: null,
  },
  {
    id: fixtureId(FAST_GROUP, 5),
    version: 1,
    startedAt: "2026-11-21T02:00:00Z",
    endedAt: "2026-11-21T14:20:00Z",
    targetHours: null,
    note: null,
  },
];

// Mood (§25).

/** Alex's tags: the ten a new member starts with, less School, with one of their own. */
export const TAG_LIST = [
  "Work",
  "Family",
  "Friends",
  "Exercise",
  "Outdoors",
  "Rest",
  "Travel",
  "Unwell",
  "Stress",
  "Coffee",
];

/** Thirty tags: the cap. */
export const TAGS_AT_CAP = [...TAG_LIST, ...Array.from({ length: 20 }, (_, i) => `Tag ${i + 11}`)];

let moodN = 0;
function mood(
  date: LocalDate,
  time: string,
  fields: Partial<Omit<MoodEntry, "id" | "version" | "date" | "time">>,
): MoodEntry {
  moodN += 1;
  return {
    id: fixtureId(MOOD_GROUP, moodN),
    version: 1,
    date,
    time,
    mood: null,
    energy: null,
    tags: [],
    note: null,
    ...fields,
  };
}

/** Three entries today. The last carries Gym, a tag since renamed to Exercise. */
export const TODAY_MOODS: MoodEntry[] = [
  mood(MOCK_TODAY, "07:15", { mood: 3, energy: 2, tags: ["Rest"], note: "Slept badly." }),
  mood(MOCK_TODAY, "10:30", { mood: 4, energy: 4, tags: ["Work", "Coffee"] }),
  mood(MOCK_TODAY, "12:20", { mood: 4, tags: ["Gym", "Friends"] }),
];

export const MOOD_HISTORY: MoodEntry[] = [
  ...TODAY_MOODS,
  mood(day(-1), "20:45", { mood: 3, energy: 3, tags: ["Family"] }),
  mood(day(-2), "08:10", { energy: 5, tags: ["Outdoors", "Exercise"], note: "Long walk first." }),
  mood(day(-2), "22:00", { mood: 2, tags: ["Stress", "Work"] }),
  mood(day(-4), "13:00", { note: "Quiet day." }),
];

// Mindfulness (§26).

let mindfulN = 0;
function mindful(
  date: LocalDate,
  time: string,
  minutes: number,
  kind: MindfulKind,
  note: string | null = null,
): MindfulSession {
  mindfulN += 1;
  return { id: fixtureId(MINDFUL_GROUP, mindfulN), version: 1, date, time, minutes, kind, note };
}

export const TODAY_MINDFUL: MindfulSession[] = [
  mindful(MOCK_TODAY, "06:40", 10, "meditation"),
  mindful(MOCK_TODAY, "12:00", 5, "breathing", "Before the call."),
];

export const MINDFUL_HISTORY: MindfulSession[] = [
  ...TODAY_MINDFUL,
  mindful(day(-1), "21:30", 20, "meditation"),
  mindful(day(-3), "07:00", 15, "meditation"),
  mindful(day(-3), "13:10", 3, "other", "Walked round the block."),
];

// Sleep (§27).

/** Stage spans from a start, each a stage and its minutes: an invented night. */
function stages(startedAt: string, spans: [SleepStage, number][]): StageSpan[] {
  let at = Date.parse(startedAt);
  return spans.map(([stage, minutes]) => {
    const span = { stage, startedAt: new Date(at).toISOString(), minutes };
    at += minutes * 60_000;
    return span;
  });
}

/** Last night, typed: 23:10 to 06:50. */
export const LAST_NIGHT: SleepSession = {
  id: fixtureId(SLEEP_GROUP, 1),
  version: 1,
  date: MOCK_TODAY,
  bedAt: "2026-11-30T04:10:00Z",
  wakeAt: "2026-11-30T11:50:00Z",
  note: null,
  stages: null,
};

/** Saturday night, from an import, with stages: 22:40 to 06:35, 7 h 55 min. */
export const NIGHT_WITH_STAGES: SleepSession = {
  id: fixtureId(SLEEP_GROUP, 2),
  version: 1,
  date: day(-1),
  bedAt: "2026-11-29T03:40:00Z",
  wakeAt: "2026-11-29T11:35:00Z",
  note: null,
  stages: stages("2026-11-29T03:40:00Z", [
    ["awake", 15],
    ["light", 35],
    ["deep", 50],
    ["light", 25],
    ["rem", 20],
    ["light", 40],
    ["deep", 35],
    ["light", 30],
    ["rem", 30],
    ["awake", 5],
    ["light", 45],
    ["deep", 15],
    ["light", 30],
    ["rem", 40],
    ["light", 25],
    ["awake", 15],
    ["rem", 20],
  ]),
};

/** A nap on Sunday afternoon, 14:00 to 14:40. */
export const NAP: SleepSession = {
  id: fixtureId(SLEEP_GROUP, 3),
  version: 1,
  date: day(-1),
  bedAt: "2026-11-29T19:00:00Z",
  wakeAt: "2026-11-29T19:40:00Z",
  note: "On the sofa.",
  stages: null,
};

export const SLEEP_HISTORY: SleepSession[] = [
  LAST_NIGHT,
  NIGHT_WITH_STAGES,
  NAP,
  {
    id: fixtureId(SLEEP_GROUP, 4),
    version: 1,
    date: day(-2),
    bedAt: "2026-11-28T04:30:00Z",
    wakeAt: "2026-11-28T12:15:00Z",
    note: null,
    stages: null,
  },
  {
    id: fixtureId(SLEEP_GROUP, 5),
    version: 1,
    date: day(-3),
    bedAt: "2026-11-27T03:55:00Z",
    wakeAt: "2026-11-27T11:20:00Z",
    note: null,
    stages: null,
  },
];

// Photos (§28): invented pictures, drawn here as plain figures on a grey
// ground. They stand for photographs, so their colours are the picture's
// own and not the app's.

function figure(pose: Pose, width: number): string {
  const body =
    pose === "side"
      ? `<rect x="${130 - width / 4}" y="120" width="${width / 2}" height="230" rx="40" fill="rgb(120 128 140)"/>`
      : `<rect x="${130 - width / 2}" y="120" width="${width}" height="230" rx="46" fill="rgb(120 128 140)"/>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 347"><rect width="260" height="347" fill="rgb(214 217 222)"/><circle cx="130" cy="80" r="36" fill="rgb(120 128 140)"/>${body}</svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

let photoN = 0;
function photo(date: LocalDate, pose: Pose, width: number): Photo {
  photoN += 1;
  return {
    id: fixtureId(PHOTO_GROUP, photoN),
    date,
    pose,
    src: figure(pose, width),
    width: 260,
    height: 347,
  };
}

export const FRONT_PHOTO = photo(MOCK_TODAY, "front", 128);
export const SIDE_PHOTO = photo(MOCK_TODAY, "side", 128);
export const BACK_PHOTO = photo(MOCK_TODAY, "back", 128);

/** Every photo: today's three, and earlier days'. */
export const PHOTO_DAYS: { date: LocalDate; photos: Photo[] }[] = [
  { date: MOCK_TODAY, photos: [FRONT_PHOTO, SIDE_PHOTO, BACK_PHOTO] },
  { date: day(-28), photos: [photo(day(-28), "front", 136), photo(day(-28), "side", 136)] },
  {
    date: day(-56),
    photos: [
      photo(day(-56), "front", 142),
      photo(day(-56), "side", 142),
      photo(day(-56), "back", 142),
    ],
  },
];

/** Every photo of a pose, one a day. */
export function photosOf(pose: Pose): Photo[] {
  return PHOTO_DAYS.flatMap((d) => d.photos.filter((p) => p.pose === pose));
}
