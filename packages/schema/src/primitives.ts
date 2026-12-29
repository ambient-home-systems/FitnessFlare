import { z } from "zod";

/**
 * Size caps, in one place. Each is a guard against a typo or an abusive
 * request, not a health rule: nothing here tells a member how much to drink.
 * Later tasks add their own caps here rather than beside their schemas.
 */
export const LIMITS = {
  /** A name a member gives something: a food, a meal, a meal type, a container. */
  nameLength: 200,
  /** A note on an entry, a food or a meal. */
  noteLength: 2000,
  /** An email address (RFC 5321's limit on a path). */
  emailLength: 254,
  /** One water entry, in millilitres. */
  waterEntryMl: 10_000,
  /**
   * One asset, in bytes. A request body is capped at 100 MB by Cloudflare on
   * the Free and Pro plans (Workers limits, checked 30 Nov 2026), and the
   * content arrives as one request.
   */
  assetBytes: 100_000_000,
  /** Diary entries on one day (feature spec §1.6). */
  entriesPerDay: 200,
  /** Portions on one food. */
  portionsPerFood: 20,
  /** Items in one meal (feature spec §1.6). */
  mealItems: 50,
  /** A meal may hold meals to this many levels, itself counted (feature spec §9.2). */
  mealDepth: 3,
  /** Servings of a meal logged, or of an inner meal in a meal: more than 0 and at most this. */
  mealServings: 100,
  /** Water containers a member keeps (feature spec §1.6). */
  waterContainers: 20,
  /** Goal presets a member keeps (feature spec §1.6). */
  goalPresets: 20,
  /** Custom nutrients a member keeps (feature spec §1.6). */
  customNutrients: 20,
  /** An energy goal a member types, or a custom floor, in kilocalories: 0 to this (feature spec §1.6). */
  energyGoalKcal: 20_000,
  /** A macro goal in grams: 0 to this. */
  macroGoalG: 2_000,
  /** A day's water goal, in millilitres: more than 0 and at most this. */
  waterGoalMl: 20_000,
  /** Goals for other nutrients in one goal: one per nutrient at most. */
  goalNutrients: 60,
  /** Meal types, the four built-in ones included. */
  mealTypes: 12,
  /** An amount logged, in the food's basis: more than 0 and at most this. */
  loggedAmount: 100_000,
  /** A food's basis amount, and a portion's size, in its unit. */
  basisAmount: 100_000,
  /** A nutrient's amount per basis, in its own unit: kcal, g, mg or µg. */
  nutrientAmount: 1_000_000,
  /** A body weight, in kilograms. */
  weightKg: { min: 20, max: 500 },
  /** A height, in centimetres. */
  heightCm: { min: 50, max: 272 },
  /** Characters a food search takes. */
  searchLength: 100,
  /** A barcode, in digits. */
  barcodeDigits: 14,
  /** Jobs listed at once, newest first (T2.3). */
  jobsListed: 50,
  /** Measurement categories a member makes, archived ones included (Phase 2 plan §5). */
  measurementCategories: 30,
  /** Readings of one kind on one day, for a kind taken several times a day. */
  readingsPerKindPerDay: 50,
  /** Mood entries on one day. */
  moodEntriesPerDay: 50,
  /** Tags on one mood entry. */
  moodTags: 10,
  /** Tags in a member's own list, and a tag's length in characters (feature spec §18.7). */
  moodTagList: 30,
  moodTagLength: 30,
  /** A custom category's unit label, and a reading's text in a text category, in characters. */
  customUnitLength: 12,
  customTextLength: 200,
  /** Sleep sessions on one day. */
  sleepSessionsPerDay: 10,
  /** Stage spans in one sleep session. */
  sleepStageSpans: 500,
  /**
   * One progress photo as sent, in bytes (T2.7). The Images binding takes up
   * to 20 MB of image bytes (its limits page, read 10 Dec 2026), and a photo
   * larger than it takes could never be made smaller, so this is the cap.
   */
  photoBytes: 20_000_000,
  /** One file to import, in bytes. */
  importFileBytes: 25_000_000,
  /** Rows in one import, every file of it together. */
  importRows: 200_000,
  /**
   * One CSV cell, in characters, and cells in one CSV record. A guard on the
   * reader, so a hostile file cannot make one cell or record fill the memory.
   */
  csvCellLength: 100_000,
  csvRecordCells: 1_000,
  /**
   * Days in one Trends range, its first and last included (Phase 2 plan
   * §7.2, feature spec §30.1): ten years, with their leap days (T2.8).
   */
  trendRangeDays: 3653,
  /** Rows a CSV download reads at once, a page at a time (T2.8). */
  csvPageRows: 1_000,
  /** A member's own exercises, archived ones included (Phase 3 plan §5 and feature spec §38.7). */
  ownExercises: 500,
  /** Instruction steps on a catalog exercise, and one step's length in characters. */
  instructionSteps: 40,
  instructionLength: 2000,
  /** One catalog picture, as fetched from its source (T3.5): larger is left out. */
  catalogPictureBytes: 5_000_000,
  /** Muscles named on one exercise, primary and secondary each. */
  exerciseMuscles: 17,
  /** Routines a member keeps, archived ones included (Phase 3 plan §5). */
  routines: 100,
  /** Exercises in one routine, and planned sets for one of them (Phase 3 plan §5). */
  routineExercises: 30,
  routineSets: 20,
  /** Weeks in a training plan's cycle (Phase 3 plan §6.5). */
  planWeeks: 8,
  /** Exercises and sets in one workout, deleted rows included (Phase 3 plan §5). */
  workoutExercises: 40,
  workoutSets: 400,
  /** Days in one list of workouts, both ends included: a month at a time (feature spec §48; T3.7). */
  workoutRangeDays: 31,
  /** Workouts in one page of an exercise's history (feature spec §41.2; T3.7). */
  historyWorkouts: 30,
  /** Exercises asked for at once for their last workouts and bests: a workout's (T3.7). */
  lastSetsExercises: 40,
  /**
   * Workouts read back for "last time" and the suggestions (T3.7): three
   * rounds of `progression.ts`'s count of short workouts. A run longer than
   * this is counted as this long.
   */
  lastWorkouts: 9,
  /** Workouts waiting on a phone to be sent (Phase 3 plan §5). */
  waitingWorkouts: 20,
  /** A weight lifted, in kilograms: 0 to this (feature spec §38.7). */
  liftedKg: 1_000,
  /** Weight added to a bodyweight set, or taken off when assisted, in kilograms: up to this either way. */
  addedKg: 500,
  /** Reps in a set: 0 to this. */
  setReps: 1_000,
  /** A set's time in seconds: 1 to a day. */
  setSeconds: 86_400,
  /** A set's distance in metres: more than 0 and at most 1,000 km. */
  setMetres: 1_000_000,
  /** A rest, in seconds: 0 to an hour. */
  restSeconds: 3_600,
  /** An exercise's weight step, in kilograms: more than 0 and at most this. */
  stepKg: 50,
  /** A bar, and a plate, in kilograms. */
  barKg: 100,
  plateKg: 100,
  /** A workout's length, in seconds: more than 0 and at most a day. */
  workoutSeconds: 86_400,
  /** The instructions of a member's own exercise, in characters. */
  ownInstructionsLength: 5_000,
  /** A row's `rev`: a counter the phone raises on each change (Phase 3 plan §7.3). */
  rev: 1_000_000_000,
  /** Plate sizes a member owns, and pairs of one size where they say how many. */
  plateSizes: 20,
  platePairs: 20,
  /** A timer (feature spec §38.7): its rounds; one span of work or rest, in seconds; its steps; its whole length. */
  timerRounds: 100,
  timerSpanSeconds: { min: 5, max: 3_600 },
  timerSteps: 50,
  timerSeconds: 6 * 3_600,
  /**
   * Activities (Phase 3 plan §5 and feature spec §60.7, T3.16). An activity
   * file as sent: T3.3 measured `fit-file-parser` at about 13.5 times a
   * file's size in memory, so 8 MB does not fit in a Worker and 4 MB does.
   */
  activityFileBytes: 4_000_000,
  /** Files read and waiting for review. */
  activitiesToReview: 10,
  /** Points in a stored track, and in its display copy; laps an activity keeps. */
  trackPoints: 100_000,
  displayPoints: 2_000,
  activityLaps: 500,
  /** A typed activity's time, in seconds: 1 to 48 hours. */
  activitySeconds: { min: 1, max: 48 * 3_600 },
  /** An activity's distance, in metres: more than 0 and at most 1,000 km. */
  activityMetres: 1_000_000,
  /** A typed climb, in metres. */
  climbMetres: 20_000,
  /** An activity's energy, typed, in kilocalories (feature spec §60.7, as elsewhere). */
  activityKcal: 20_000,
  /** A pair's activities, a page at a time (T3.17). */
  shoeActivitiesPage: 50,
  /** A heart rate, typed or in a file, in beats a minute: as the resting heart rate kind. */
  heartRate: { min: 20, max: 250 },
  /** Cadence a minute, and power in watts, in a file. */
  cadence: 300,
  powerW: 3_000,
  /** An elevation in a file, in metres. */
  elevationM: { min: -500, max: 9_000 },
  /** A typed maximum heart rate, and a typed resting one. */
  maxHeartRate: { min: 100, max: 250 },
  restingHeartRate: { min: 20, max: 120 },
  /** Pairs of shoes, retired ones included. */
  shoes: 50,
  /** A pair's distance at the start, in metres: 0 to this; its target: more than 0 and at most this. */
  shoeMetres: 20_000_000,
  /** Results of one fitness test. */
  testResults: 1_000,
  /** A 12-minute run's distance, in metres; a 5 km time, in seconds; push-ups. */
  twelveMinuteMetres: { min: 100, max: 6_000 },
  fiveKmSeconds: { min: 600, max: 7_200 },
  pushUps: 1_000,
  /** A weekday's shift of the energy target, in whole percent either way (plan §11.2). */
  weekdayShiftPercent: 25,
  /**
   * A GPX file's XML: elements inside one another, and attributes on one
   * element. A guard against a hostile file, far above what any GPX holds.
   */
  xmlDepth: 32,
  xmlAttributes: 64,
  /** Phones a member has allowed alerts on (plan §8.1, T3.32), and a push service's address. */
  pushSubscriptions: 10,
  pushEndpointLength: 1_024,
  /** Alerts waiting to be sent for one member: a rest, a timer and a routine's timer, with room. */
  timerAlerts: 10,
} as const;

/** ISO 8601 UTC with milliseconds, as the Worker writes it into columns ending `_at`. */
export const Timestamp = z.iso.datetime();
export type Timestamp = z.infer<typeof Timestamp>;

/** A name a member types: trimmed, not empty, at most `LIMITS.nameLength`. */
export const Name = z.string().trim().min(1, "Must not be empty").max(LIMITS.nameLength);

/** A note a member types: trimmed, possibly empty, at most `LIMITS.noteLength`. */
export const Note = z.string().trim().max(LIMITS.noteLength);

/** One thing wrong with a request, named by the path of the field it concerns. */
export const FieldIssue = z.object({
  path: z.array(z.union([z.string(), z.number()])),
  message: z.string(),
  /** What is wrong, as a word a screen can match, where the API has one (T2.5's readings). */
  code: z.string().optional(),
});
export type FieldIssue = z.infer<typeof FieldIssue>;

/** The body of every refusal the API gives. */
export const ErrorBody = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    issues: z.array(FieldIssue).optional(),
  }),
});
export type ErrorBody = z.infer<typeof ErrorBody>;
