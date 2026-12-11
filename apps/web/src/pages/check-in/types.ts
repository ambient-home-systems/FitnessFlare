import type {
  LocalDate,
  LocalTime,
  GlucoseUnit as SharedGlucoseUnit,
  TemperatureUnit as SharedTemperatureUnit,
  CheckInThing as SharedThing,
} from "@fitnessflare/schema";
import type { TodayUnits } from "../today/types";

/*
 * What Check-in's screens are given (feature spec §20 to §23, §29). T2.9
 * draws them from these shapes and fixtures; the task that connects them
 * fills them from the server. Every value is in its stored unit
 * (centimetres, kilograms, kilocalories, degrees Celsius, mg/dL) and is
 * converted only where it is shown.
 */

/** The eight things Check-in can show on Today, in their starting order (§20.1). */
export { CHECK_IN_THINGS } from "@fitnessflare/schema";
export type CheckInThing = SharedThing;

export type TapeUnit = "in" | "cm";
export type TemperatureUnit = SharedTemperatureUnit;
export type GlucoseUnit = SharedGlucoseUnit;

/** Phase 1's units and the three Phase 2 adds (§18.3). */
export type CheckInUnits = TodayUnits & {
  tape: TapeUnit;
  temperature: TemperatureUnit;
  glucose: GlucoseUnit;
};

/** The built-in measurements (§22.1), each taken once a day. */
export const BUILT_IN_MEASUREMENTS = [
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
] as const;
export type BuiltInMeasurement = (typeof BUILT_IN_MEASUREMENTS)[number];

/** The vitals (§23): this project's own short list. */
export const VITALS = [
  "restingHeartRate",
  "bloodPressure",
  "bloodGlucose",
  "oxygenSaturation",
  "bodyTemperature",
] as const;
export type Vital = (typeof VITALS)[number];

/** A member's own thing to measure (§29.2). Its unit is a label; nothing in it is converted. */
export type Category = {
  id: string;
  name: string;
  unit: string;
  type: "number" | "text";
  often: "daily" | "several";
  archived: boolean;
  /** How many readings it holds, for the words before deleting it. */
  readings: number;
};

/** A measurement kind: one of the built-in twelve, or one of the member's own. */
export type MeasurementKind =
  | { kind: "builtIn"; key: BuiltInMeasurement }
  | { kind: "custom"; category: Category };

/** How a body fat figure was estimated (§22.3); absent when it was typed. */
export type EstimateMethod = "tape" | "bmi";

/** One measurement reading. A custom text category's value is its text. */
export type Reading = {
  id: string;
  version: number;
  date: LocalDate;
  /** For a category taken several times a day. */
  time: LocalTime | null;
  value: number | string;
  estimated?: EstimateMethod;
  note: string | null;
};

/** One vital reading: always with a time. Blood pressure is the pair. */
export type VitalReading = {
  id: string;
  version: number;
  vital: Vital;
  date: LocalDate;
  time: LocalTime;
  value: number;
  /** Diastolic, for blood pressure. */
  second?: number;
  note: string | null;
};

/** A day's weight, and the one before it for the history's change. */
export type WeightEntry = { id: string; version: number; date: LocalDate; kg: number };

/** A fast as Today's row needs it (§20.1, §24). */
export type FastSummary = {
  /** ISO 8601 UTC. */
  startedAt: string;
  /** ISO 8601 UTC, or null while it is under way. */
  endedAt: string | null;
  targetHours: number | null;
};

/** The words of the mood scale (§25). */
export type MoodLevel = 1 | 2 | 3 | 4 | 5;

/** A measurement field on the day: the kind, what the day holds, and the last one before it. */
export type MeasurementField = {
  kind: MeasurementKind;
  /** The day's reading, for a once-a-day kind. */
  today: Reading | null;
  /** The day's readings, for a category taken several times a day. */
  several?: Reading[];
  last: Reading | null;
};

/**
 * Check-in on a day (§20): what the member has turned on, in their order,
 * and what the day holds for each. Everything turned off is absent from
 * `shown` but still carries the day's values, so a turned-off thing with
 * something on the day still shows its row.
 */
export type CheckInDay = {
  date: LocalDate;
  /** The phone's today. */
  today: LocalDate;
  /** The phone's time now, as Today's row for a fast counts from it. */
  now: string;
  timeZone: string;
  units: CheckInUnits;
  /** Whether the member is under 18 on this day (§18.5). */
  under18: boolean;
  shown: CheckInThing[];
  weight: { today: WeightEntry | null; last: WeightEntry | null };
  measurements: MeasurementField[];
  vitals: { on: Vital[]; readings: VitalReading[] };
  fasting: { open: FastSummary | null; started: FastSummary[] };
  mood: { latest: MoodLevel | null; count: number };
  mindfulness: { minutes: number };
  sleep: { minutes: number; count: number };
  photos: { count: number };
};

/** What the body fat estimate is given (§22.3): each value with its day, or missing. */
export type EstimateInputs = {
  sex: "female" | "male" | "unsaid";
  heightCm: number | null;
  age: number;
  weight: { kg: number; date: LocalDate } | null;
  neck: { cm: number; date: LocalDate } | null;
  waist: { cm: number; date: LocalDate } | null;
  hips: { cm: number; date: LocalDate } | null;
};

/** The two methods' results, worked out by the shared package once it has them (T2.4). */
export type EstimateResults = { tape: number | null; bmi: number | null };

/** What a history screen shows (§21, §22.4, §23). */
export type History =
  | { kind: "weight"; entries: WeightEntry[] }
  | { kind: "measurement"; measurement: MeasurementKind; readings: Reading[] }
  | { kind: "vital"; vital: Vital; readings: VitalReading[] };

/** What to show under More (§29.1): the eight in the member's order, and what each opens to. */
export type CheckInSettings = {
  order: CheckInThing[];
  on: CheckInThing[];
  measurements: { key: BuiltInMeasurement | string; on: boolean }[];
  vitals: Vital[];
  fastTargetHours: number;
  under18: boolean;
};

// T2.10: fasting, mood, mindfulness, sleep and photos (feature spec §24 to §28).

/** The target steps a fast offers, in hours (§24.1): this project's own. */
export const FAST_STEPS = [12, 14, 16, 18, 20, 24] as const;

/** A fast in full, as its screen and its history show it (§24). Moments are ISO 8601 UTC. */
export type Fast = FastSummary & { id: string; version: number; note: string | null };

/** A mood entry (§25). Any part may be left out, but not all. */
export type MoodEntry = {
  id: string;
  version: number;
  date: LocalDate;
  time: LocalTime;
  mood: MoodLevel | null;
  energy: MoodLevel | null;
  /** Kept as words: renaming a tag in the list changes no entry. */
  tags: string[];
  note: string | null;
};

/** What a mindfulness session was (§26). */
export type MindfulKind = "meditation" | "breathing" | "other";
export const MINDFUL_KINDS: readonly MindfulKind[] = ["meditation", "breathing", "other"];

/** A mindfulness session (§26). */
export type MindfulSession = {
  id: string;
  version: number;
  date: LocalDate;
  /** When it started. */
  time: LocalTime;
  minutes: number;
  kind: MindfulKind;
  note: string | null;
};

/** The timer's set lengths, in minutes (§26.2). */
export const TIMER_LENGTHS = [5, 10, 15, 20] as const;

/** A stage of sleep, only ever from an import (§27). */
export type SleepStage = "awake" | "light" | "deep" | "rem";

/** One span of a stage: its start (ISO 8601 UTC) and its length in minutes. */
export type StageSpan = { stage: SleepStage; startedAt: string; minutes: number };

/** A sleep session (§27): it belongs to the day the member woke. */
export type SleepSession = {
  id: string;
  version: number;
  /** The day woken, in the phone's zone. */
  date: LocalDate;
  /** ISO 8601 UTC. */
  bedAt: string;
  wakeAt: string;
  note: string | null;
  /** Only an import brings stages. */
  stages: StageSpan[] | null;
};

/** The three poses of a day's photos (§28), in their order. */
export const POSES = ["front", "side", "back"] as const;
export type Pose = (typeof POSES)[number];

/** A progress photo: its address (never saved on the phone) and its size, for drawing it. */
export type Photo = {
  id: string;
  date: LocalDate;
  pose: Pose;
  src: string;
  width: number;
  height: number;
};

/** One of a day's three places (§28): empty, sending, failed, or holding a photo. */
export type PhotoPlace =
  | { state: "empty" }
  | { state: "sending"; percent: number }
  | { state: "failed"; why: "send" | "type" | "size" }
  | { state: "shown"; photo: Photo };
