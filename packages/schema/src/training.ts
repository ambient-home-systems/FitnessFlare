import { z } from "zod";
import { daysBetween, LocalDate, WEEKDAYS, type Weekday, weekdayOf } from "./dates";
import { Visibility } from "./food";
import { Id } from "./id";
import { LIMITS, Name, Note, Timestamp } from "./primitives";
import { TimedResult, TimerShape } from "./timers";
import { DEFAULT_ZONE_SETTINGS, ZoneSettings } from "./zones";

/** A pound in kilograms, exactly (the international pound of 1959). */
const LB_KG = 0.45359237;

/*
 * Training's shared vocabulary (Phase 3 plan §4 to §7; T3.4): the lists an
 * exercise is described by, references to an exercise, a member's own
 * exercises and their settings, routines, plans, and a workout with the
 * shapes of its one write, `PUT /workouts/:id` (plan §7.3).
 *
 * The lists are this project's own and are checked here, never with `CHECK`
 * in the database, so they can grow. The 17 muscles are those of Free
 * Exercise DB's schema, which are facts of anatomy rather than design; the
 * catalog import (T3.5) maps each source's words onto these keys.
 *
 * Weights are kilograms, distances metres and times seconds, whatever the
 * member types in, and nothing is rounded before it is stored.
 */

// ---------------------------------------------------------------------------
// The lists.

export const MUSCLES = [
  "abdominals",
  "abductors",
  "adductors",
  "biceps",
  "calves",
  "chest",
  "forearms",
  "glutes",
  "hamstrings",
  "lats",
  "lower_back",
  "middle_back",
  "neck",
  "quadriceps",
  "shoulders",
  "traps",
  "triceps",
] as const;
export const Muscle = z.enum(MUSCLES);
export type Muscle = z.infer<typeof Muscle>;

export const EQUIPMENT = [
  "barbell",
  "dumbbell",
  "kettlebell",
  "machine",
  "cable",
  "bands",
  "ez_bar",
  "medicine_ball",
  "exercise_ball",
  "foam_roller",
  "bodyweight",
  "other",
] as const;
export const Equipment = z.enum(EQUIPMENT);
export type Equipment = z.infer<typeof Equipment>;

export const EXERCISE_CATEGORIES = [
  "strength",
  "powerlifting",
  "olympic",
  "strongman",
  "plyometrics",
  "cardio",
  "stretching",
] as const;
export const ExerciseCategory = z.enum(EXERCISE_CATEGORIES);
export type ExerciseCategory = z.infer<typeof ExerciseCategory>;

export const EXERCISE_LEVELS = ["beginner", "intermediate", "advanced"] as const;
export const ExerciseLevel = z.enum(EXERCISE_LEVELS);
export type ExerciseLevel = z.infer<typeof ExerciseLevel>;

/**
 * What a set of an exercise records (plan §4.2): weight and reps; reps
 * alone (bodyweight); weight added, or taken off when assisted, and reps;
 * time; distance and time.
 */
export const SET_RECORDS = [
  "weight_reps",
  "reps",
  "weighted_reps",
  "time",
  "distance_time",
] as const;
export const SetRecords = z.enum(SET_RECORDS);
export type SetRecords = z.infer<typeof SetRecords>;

/** The fields a set of each kind holds. A field not listed is null. */
export const SET_FIELDS = {
  weight_reps: ["weightKg", "reps"],
  reps: ["reps"],
  weighted_reps: ["weightKg", "reps"],
  time: ["durationS"],
  distance_time: ["distanceM", "durationS"],
} as const satisfies Record<SetRecords, readonly SetField[]>;
export type SetField = "weightKg" | "reps" | "durationS" | "distanceM";

/**
 * What a set records when its source does not say (Free Exercise DB does
 * not): this project's own table, from the category and the equipment
 * (plan §4.2). The member can change it for themselves.
 */
export function recordsFor(category: ExerciseCategory, equipment: Equipment): SetRecords {
  if (category === "stretching") return "time";
  if (category === "cardio") return equipment === "machine" ? "distance_time" : "time";
  if (equipment === "bodyweight") return "reps";
  if (equipment === "bands" || equipment === "foam_roller" || equipment === "exercise_ball") {
    return "reps";
  }
  return "weight_reps";
}

/** Where a catalog exercise came from (plan §4.4). */
export const EXERCISE_SOURCES = ["free_exercise_db", "wger"] as const;
export const ExerciseSource = z.enum(EXERCISE_SOURCES);
export type ExerciseSource = z.infer<typeof ExerciseSource>;

/**
 * The licenses a catalog exercise or picture may carry (plan §4.3). An entry
 * under any other is not imported. Every one but `unlicense` and `cc0` asks
 * for its author to be credited.
 */
export const CONTENT_LICENSES = [
  "unlicense",
  "cc0",
  "cc-by-4.0",
  "cc-by-sa-3.0",
  "cc-by-sa-4.0",
] as const;
export const ContentLicense = z.enum(CONTENT_LICENSES);
export type ContentLicense = z.infer<typeof ContentLicense>;

export function needsCredit(license: ContentLicense): boolean {
  return license !== "unlicense" && license !== "cc0";
}

// ---------------------------------------------------------------------------
// References to an exercise (plan §4.1): `catalog:<id>` or `own:<id>`.

export type ExerciseRefParts = { kind: "catalog" | "own"; id: string };

const REF = /^(catalog|own):(.+)$/;

/** The parts of a reference, or null when it is not one. */
export function parseExerciseRef(ref: string): ExerciseRefParts | null {
  const match = REF.exec(ref);
  if (!match) return null;
  const id = match[2] as string;
  if (!Id.safeParse(id).success) return null;
  return { kind: match[1] as "catalog" | "own", id };
}

export function exerciseRef(kind: "catalog" | "own", id: string): string {
  return `${kind}:${id}`;
}

export const ExerciseRef = z
  .string()
  .refine((ref) => parseExerciseRef(ref) !== null, "Not an exercise");
export type ExerciseRef = z.infer<typeof ExerciseRef>;

// ---------------------------------------------------------------------------
// Exercises.

export const MuscleList = z
  .array(Muscle)
  .max(LIMITS.exerciseMuscles)
  .refine((list) => new Set(list).size === list.length, "A muscle is there twice");

/** A catalog exercise's short form: what the phone keeps and searches (plan §4.4). */
export const CatalogExerciseSummary = z.object({
  id: Id,
  ref: ExerciseRef,
  name: z.string(),
  category: ExerciseCategory,
  equipment: Equipment,
  level: ExerciseLevel.nullable(),
  records: SetRecords,
  primaryMuscles: MuscleList,
  secondaryMuscles: MuscleList,
  hasPicture: z.boolean(),
  retired: z.boolean(),
});
export type CatalogExerciseSummary = z.infer<typeof CatalogExerciseSummary>;

/** A picture of a catalog exercise, with its own credit. */
export const CatalogExerciseImage = z.object({
  id: Id,
  sort: z.number().int().min(0),
  contentType: z.string(),
  width: z.number().int().positive().nullable(),
  height: z.number().int().positive().nullable(),
  license: ContentLicense,
  author: z.string().nullable(),
  sourceUrl: z.url().nullable(),
});
export type CatalogExerciseImage = z.infer<typeof CatalogExerciseImage>;

/** A catalog exercise whole, asked for one at a time. */
export const CatalogExercise = CatalogExerciseSummary.extend({
  source: ExerciseSource,
  instructions: z.array(z.string()).max(LIMITS.instructionSteps),
  license: ContentLicense,
  author: z.string().nullable(),
  sourceUrl: z.url().nullable(),
  images: z.array(CatalogExerciseImage),
});
export type CatalogExercise = z.infer<typeof CatalogExercise>;

export const OwnInstructions = z.string().trim().max(LIMITS.ownInstructionsLength);

const OwnExerciseFields = {
  name: Name,
  visibility: Visibility,
  category: ExerciseCategory,
  equipment: Equipment,
  records: SetRecords,
  primaryMuscles: MuscleList,
  secondaryMuscles: MuscleList,
  instructions: OwnInstructions,
};

/**
 * A member's own exercise (plan §4.1): the household's unless its maker
 * marks it private, changed only by its maker. It never names who made it,
 * only whether it is the caller's own.
 */
export const OwnExercise = z.object({
  id: Id,
  ref: ExerciseRef,
  mine: z.boolean(),
  ...OwnExerciseFields,
  archived: z.boolean(),
  version: z.number().int().positive(),
  createdAt: Timestamp,
  updatedAt: Timestamp,
});
export type OwnExercise = z.infer<typeof OwnExercise>;

/** `POST /exercises`: a new exercise with the client's ID. */
export const CreateExerciseRequest = z.object({ id: Id, ...OwnExerciseFields }).strict();
export type CreateExerciseRequest = z.infer<typeof CreateExerciseRequest>;

/** `PUT /exercises/:id`: the whole exercise, naming the version read. */
export const UpdateExerciseRequest = z
  .object({ version: z.number().int().positive(), ...OwnExerciseFields, archived: z.boolean() })
  .strict();
export type UpdateExerciseRequest = z.infer<typeof UpdateExerciseRequest>;

/** An exercise's weight step in kilograms (feature spec §38.7). */
export const StepKg = z.number().positive().max(LIMITS.stepKg);

/** The step a suggestion adds where the exercise has none of its own (feature spec §58, Default). */
export const STEP_KG = 2.5;
export const STEP_LB = 5;

/** The usual step for a member lifting in `unit`, in kilograms. */
export function usualStepKg(unit: "kg" | "lb"): number {
  return unit === "kg" ? STEP_KG : STEP_LB * LB_KG;
}

/**
 * A member's own settings for an exercise, theirs or anyone's (plan §4.1):
 * starred, a usual rest, the step a suggestion adds, what its sets record
 * for them (null: the exercise's own), and a private note.
 */
export const ExerciseSettingsFields = {
  starred: z.boolean(),
  restSeconds: z.number().int().min(0).max(LIMITS.restSeconds).nullable(),
  stepKg: StepKg.nullable(),
  records: SetRecords.nullable(),
  note: Note.nullable(),
};
export const ExerciseSettings = z.object({
  exerciseRef: ExerciseRef,
  ...ExerciseSettingsFields,
  version: z.number().int().positive(),
});
export type ExerciseSettings = z.infer<typeof ExerciseSettings>;

/** `PUT /exercise-settings/:ref`: the whole row; `version` null makes it. */
export const PutExerciseSettingsRequest = z
  .object({ version: z.number().int().positive().nullable(), ...ExerciseSettingsFields })
  .strict();
export type PutExerciseSettingsRequest = z.infer<typeof PutExerciseSettingsRequest>;

// ---------------------------------------------------------------------------
// Sets.

/** A set's kind (plan §6.1). Only a done work or drop set counts. */
export const SET_KINDS = ["warmup", "work", "drop"] as const;
export const SetKind = z.enum(SET_KINDS);
export type SetKind = z.infer<typeof SetKind>;

// A weight's range depends on what the set records, and is checked by `setProblem()`.
const WeightKg = z.number().min(-LIMITS.addedKg).max(LIMITS.liftedKg);
const Reps = z.number().int().min(0).max(LIMITS.setReps);
const DurationS = z.number().min(1).max(LIMITS.setSeconds);
const DistanceM = z.number().positive().max(LIMITS.setMetres);

/** A set's numbers. Each is null where what the exercise records leaves it out. */
export const SetValues = z.object({
  weightKg: WeightKg.nullable(),
  reps: Reps.nullable(),
  durationS: DurationS.nullable(),
  distanceM: DistanceM.nullable(),
});
export type SetValues = z.infer<typeof SetValues>;

export type SetProblem = "extra_field" | "weight_range" | "missing_field";

/**
 * Why a set does not fit what its exercise records (feature spec §43.3 and
 * §38.7), or null when it does. A field the kind leaves out must be null; a
 * weight lifted is 0 to `LIMITS.liftedKg`, and a weight added or taken off
 * at most `LIMITS.addedKg` either way; a done set has every field its kind
 * holds, but distance and time, where either may be left empty, not both.
 * A done set of weight added with no weight is bodyweight alone.
 */
export function setProblem(
  set: SetValues & { done: boolean },
  records: SetRecords,
): SetProblem | null {
  const fields: readonly SetField[] = SET_FIELDS[records];
  for (const field of ["weightKg", "reps", "durationS", "distanceM"] as const) {
    if (!fields.includes(field) && set[field] !== null) return "extra_field";
  }
  if (set.weightKg !== null) {
    const [min, max] =
      records === "weighted_reps" ? [-LIMITS.addedKg, LIMITS.addedKg] : [0, LIMITS.liftedKg];
    if (set.weightKg < min || set.weightKg > max) return "weight_range";
  }
  if (!set.done) return null;
  if (records === "distance_time") {
    return set.distanceM === null && set.durationS === null ? "missing_field" : null;
  }
  if (records === "weighted_reps") return set.reps === null ? "missing_field" : null;
  return fields.some((field) => set[field] === null) ? "missing_field" : null;
}

/** A superset's letter: exercises sharing one are walked in turn (plan §6.1). */
export const SupersetLetter = z.string().regex(/^[A-Z]$/, "Not a superset letter");

// ---------------------------------------------------------------------------
// Routines (plan §5, §6.4).

/**
 * How a suggestion for a routine's exercise moves (plan §6.4): none (the
 * last workout's set again); add the step when every work set reached its
 * planned reps; or work within a range of reps, adding the step once every
 * work set reaches the top. `progression.ts` works them out.
 */
export const ProgressionRule = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("none") }).strict(),
  z.object({ kind: z.literal("add_when_done") }).strict(),
  z
    .object({
      kind: z.literal("reps_then_weight"),
      minReps: z.number().int().min(1).max(100),
      maxReps: z.number().int().min(1).max(100),
    })
    .strict()
    .refine((rule) => rule.minReps < rule.maxReps, "The top of the range must be above its bottom"),
]);
export type ProgressionRule = z.infer<typeof ProgressionRule>;

/**
 * A set planned in a routine (feature spec §49): its kind, and its reps,
 * time or distance; a work set may carry a starting weight, used only until
 * the exercise has been logged once.
 */
export const PlannedSet = SetValues.extend({ id: Id, kind: SetKind }).strict();
export type PlannedSet = z.infer<typeof PlannedSet>;

/**
 * An exercise in a routine, with a copy of its name and of what its sets
 * record, so a routine keeps an exercise that was retired or deleted.
 */
export const RoutineItem = z
  .object({
    id: Id,
    exerciseRef: ExerciseRef,
    name: Name,
    records: SetRecords,
    superset: SupersetLetter.nullable(),
    note: Note.nullable(),
    rule: ProgressionRule,
    sets: z.array(PlannedSet).max(LIMITS.routineSets),
  })
  .strict()
  .superRefine((item, ctx) => {
    item.sets.forEach((set, index) => {
      const problem = setProblem({ ...set, done: false }, item.records);
      if (problem) ctx.addIssue({ code: "custom", message: problem, path: ["sets", index] });
      if (set.kind !== "work" && set.weightKg !== null) {
        ctx.addIssue({
          code: "custom",
          message: "Only a work set has a starting weight",
          path: ["sets", index],
        });
      }
    });
  });
export type RoutineItem = z.infer<typeof RoutineItem>;

const distinct = (ids: string[]) => new Set(ids).size === ids.length;

const RoutineFields = {
  name: Name,
  note: Note.nullable(),
  items: z
    .array(RoutineItem)
    .max(LIMITS.routineExercises)
    .refine(
      (items) => distinct(items.flatMap((item) => [item.id, ...item.sets.map((set) => set.id)])),
      "Each item and set once",
    ),
  /** A timer to run the routine with (plan §8), or null. */
  timer: TimerShape.nullable(),
};

export const Routine = z.object({
  id: Id,
  ...RoutineFields,
  archived: z.boolean(),
  version: z.number().int().positive(),
  createdAt: Timestamp,
  updatedAt: Timestamp,
});
export type Routine = z.infer<typeof Routine>;

export const CreateRoutineRequest = z.object({ id: Id, ...RoutineFields }).strict();
export type CreateRoutineRequest = z.infer<typeof CreateRoutineRequest>;

export const UpdateRoutineRequest = z
  .object({ version: z.number().int().positive(), ...RoutineFields, archived: z.boolean() })
  .strict();
export type UpdateRoutineRequest = z.infer<typeof UpdateRoutineRequest>;

// ---------------------------------------------------------------------------
// Plans (plan §6.5).

/** One week of a plan's cycle: a routine's ID or null on each weekday. */
export const PlanWeek = z
  .object(
    Object.fromEntries(WEEKDAYS.map((day) => [day, Id.nullable()])) as Record<
      Weekday,
      z.ZodNullable<typeof Id>
    >,
  )
  .strict();
export type PlanWeek = z.infer<typeof PlanWeek>;

const PlanFields = {
  name: Name,
  weeks: z.array(PlanWeek).min(1).max(LIMITS.planWeeks),
  startsOn: LocalDate,
  endsOn: LocalDate.nullable(),
};

const endsAfterStart = (plan: { startsOn: string; endsOn: string | null }) =>
  plan.endsOn === null || plan.endsOn >= plan.startsOn;

export const TrainingPlan = z
  .object({
    id: Id,
    ...PlanFields,
    version: z.number().int().positive(),
    createdAt: Timestamp,
    updatedAt: Timestamp,
  })
  .refine(endsAfterStart, { message: "Ends before it starts", path: ["endsOn"] });
export type TrainingPlan = z.infer<typeof TrainingPlan>;

export const CreatePlanRequest = z
  .object({ id: Id, ...PlanFields })
  .strict()
  .refine(endsAfterStart, { message: "Ends before it starts", path: ["endsOn"] });
export type CreatePlanRequest = z.infer<typeof CreatePlanRequest>;

export const UpdatePlanRequest = z
  .object({ version: z.number().int().positive(), ...PlanFields })
  .strict()
  .refine(endsAfterStart, { message: "Ends before it starts", path: ["endsOn"] });
export type UpdatePlanRequest = z.infer<typeof UpdatePlanRequest>;

type PlanLike = Pick<TrainingPlan, "id" | "weeks" | "startsOn" | "endsOn">;

/**
 * The plan in force on a day: the one that starts latest on or before it
 * (plan §5), or null when there is none or that one has ended. Two plans
 * starting the same day are told apart by ID, the later made first, so the
 * answer never depends on the order given.
 */
export function planInForce<P extends PlanLike>(plans: readonly P[], day: LocalDate): P | null {
  let best: P | null = null;
  for (const plan of plans) {
    if (plan.startsOn > day) continue;
    if (
      best === null ||
      plan.startsOn > best.startsOn ||
      (plan.startsOn === best.startsOn && plan.id > best.id)
    ) {
      best = plan;
    }
  }
  if (best === null || (best.endsOn !== null && best.endsOn < day)) return null;
  return best;
}

/**
 * Which week of its cycle a plan is in on a day, from 0. Weeks are counted
 * in sevens of days from the plan's first day (Default).
 */
export function planWeekIndex(plan: PlanLike, day: LocalDate): number {
  const days = daysBetween(plan.startsOn, day);
  return Math.floor(days / 7) % plan.weeks.length;
}

/** The routine a plan puts on a day, or null for a day off or a day it does not cover. */
export function routineOnDay(plans: readonly PlanLike[], day: LocalDate): string | null {
  const plan = planInForce(plans, day);
  if (!plan) return null;
  const week = plan.weeks[planWeekIndex(plan, day)] as PlanWeek;
  return week[weekdayOf(day)];
}

// ---------------------------------------------------------------------------
// The answers of the routes for own exercises, exercise settings, routines
// and plans (T3.6).

/** `GET /exercises`: the member's own and the household's, archived ones left out. */
export const ExercisesQuery = z
  .object({ whose: z.enum(["all", "mine", "household"]).default("all") })
  .strict();
export type ExercisesQuery = z.infer<typeof ExercisesQuery>;

export const ExercisesResponse = z.object({ exercises: z.array(OwnExercise) });
export type ExercisesResponse = z.infer<typeof ExercisesResponse>;

export const ExerciseResponse = z.object({ exercise: OwnExercise });
export type ExerciseResponse = z.infer<typeof ExerciseResponse>;

export const ExerciseSettingsListResponse = z.object({ settings: z.array(ExerciseSettings) });
export type ExerciseSettingsListResponse = z.infer<typeof ExerciseSettingsListResponse>;

export const ExerciseSettingsResponse = z.object({ settings: ExerciseSettings });
export type ExerciseSettingsResponse = z.infer<typeof ExerciseSettingsResponse>;

export const RoutinesResponse = z.object({ routines: z.array(Routine) });
export type RoutinesResponse = z.infer<typeof RoutinesResponse>;

export const RoutineResponse = z.object({ routine: Routine });
export type RoutineResponse = z.infer<typeof RoutineResponse>;

export const TrainingPlansResponse = z.object({ plans: z.array(TrainingPlan) });
export type TrainingPlansResponse = z.infer<typeof TrainingPlansResponse>;

export const TrainingPlanResponse = z.object({ plan: TrainingPlan });
export type TrainingPlanResponse = z.infer<typeof TrainingPlanResponse>;

/**
 * `GET /training-plans/on/:date`: the plan in force on a day, which week of
 * its cycle the day is in (from 0), and the routine it puts on the day.
 */
export const PlanOnDayResponse = z.object({
  plan: TrainingPlan.nullable(),
  week: z.number().int().min(0).nullable(),
  routineId: Id.nullable(),
});
export type PlanOnDayResponse = z.infer<typeof PlanOnDayResponse>;

// ---------------------------------------------------------------------------
// Workouts and their one write (plan §7.3).

export const WORKOUT_KINDS = ["strength", "timed"] as const;
export const WorkoutKind = z.enum(WORKOUT_KINDS);
export type WorkoutKind = z.infer<typeof WorkoutKind>;

/** A row's `rev`: raised by the phone on every change to that row. */
export const Rev = z.number().int().min(1).max(LIMITS.rev);

/** What every synced row carries: its ID, its `rev`, and when it was deleted, if it was. */
const Synced = { id: Id, rev: Rev, deletedAt: Timestamp.nullable() };

/** A workout as the phone sends it: the row alone. */
export const WorkoutRow = z
  .object({
    ...Synced,
    localDate: LocalDate,
    startedAt: Timestamp,
    endedAt: Timestamp.nullable(),
    name: Name,
    kind: WorkoutKind,
    routineId: Id.nullable(),
    result: TimedResult.nullable(),
    note: Note.nullable(),
  })
  .strict()
  .refine(
    (row) => {
      if (row.endedAt === null) return true;
      const seconds = (Date.parse(row.endedAt) - Date.parse(row.startedAt)) / 1000;
      return seconds > 0 && seconds <= LIMITS.workoutSeconds;
    },
    { message: "A workout lasts more than nothing and at most a day", path: ["endedAt"] },
  );
export type WorkoutRow = z.infer<typeof WorkoutRow>;

/** An exercise in a workout, with copies of its name and of what its sets record. */
export const WorkoutExerciseRow = z
  .object({
    ...Synced,
    sort: z.number().int().min(0).max(10_000),
    exerciseRef: ExerciseRef,
    name: Name,
    records: SetRecords,
    superset: SupersetLetter.nullable(),
    note: Note.nullable(),
  })
  .strict();
export type WorkoutExerciseRow = z.infer<typeof WorkoutExerciseRow>;

/** A set in a workout. It is planned until it has `doneAt`. */
export const WorkoutSetRow = z
  .object({
    ...Synced,
    workoutExerciseId: Id,
    sort: z.number().int().min(0).max(10_000),
    kind: SetKind,
    ...SetValues.shape,
    /** How hard it felt, 1 to 10, when the member says. */
    effort: z.number().int().min(1).max(10).nullable(),
    doneAt: Timestamp.nullable(),
  })
  .strict();
export type WorkoutSetRow = z.infer<typeof WorkoutSetRow>;

/**
 * `PUT /workouts/:id`: the workout and those of its exercises and sets that
 * changed, each whole with its `rev`. The server keeps a row only where the
 * `rev` sent is higher than the one it holds. Sending the same body twice
 * changes nothing the second time. A body larger than a workout's caps is
 * refused; a workout of more is sent in parts, as plan §7.5 tries.
 */
export const PutWorkoutRequest = z
  .object({
    workout: WorkoutRow,
    exercises: z.array(WorkoutExerciseRow).max(LIMITS.workoutExercises),
    sets: z.array(WorkoutSetRow).max(LIMITS.workoutSets),
  })
  .strict()
  .refine(
    (body) =>
      distinct([
        body.workout.id,
        ...body.exercises.map((row) => row.id),
        ...body.sets.map((row) => row.id),
      ]),
    "Each row once",
  )
  .superRefine((body, ctx) => {
    const records = new Map(body.exercises.map((row) => [row.id, row.records]));
    body.sets.forEach((set, index) => {
      const kind = records.get(set.workoutExerciseId);
      // An exercise not in the body is checked by the server against the one it holds.
      if (kind === undefined || set.deletedAt !== null) return;
      const problem = setProblem({ ...set, done: set.doneAt !== null }, kind);
      if (problem) ctx.addIssue({ code: "custom", message: problem, path: ["sets", index] });
    });
  });
export type PutWorkoutRequest = z.infer<typeof PutWorkoutRequest>;

/**
 * A workout as the server holds it: every row, deleted ones too (so a phone
 * can mark them taken), with its summaries worked out from the sets that
 * count (`workoutSummary()` in `strength.ts`).
 */
export const Workout = z.object({
  workout: z.object({
    id: Id,
    rev: Rev,
    deletedAt: Timestamp.nullable(),
    localDate: LocalDate,
    startedAt: Timestamp,
    endedAt: Timestamp.nullable(),
    name: z.string(),
    kind: WorkoutKind,
    routineId: Id.nullable(),
    result: TimedResult.nullable(),
    note: z.string().nullable(),
    setsDone: z.number().int().min(0),
    volumeKg: z.number().min(0),
    durationS: z.number().min(0).nullable(),
  }),
  exercises: z.array(WorkoutExerciseRow),
  sets: z.array(WorkoutSetRow),
});
export type Workout = z.infer<typeof Workout>;

/** The answer to `PUT /workouts/:id` and `GET /workouts/:id`. */
export const WorkoutResponse = Workout;
export type WorkoutResponse = Workout;

/**
 * Which rows of a write the server has taken (plan §7.3): every row whose
 * stored `rev` is at least the one sent. A row the answer does not hold is
 * not taken, and is sent again.
 */
export function takenRows(sent: PutWorkoutRequest, answer: Workout): Set<string> {
  const stored = new Map<string, number>([
    [answer.workout.id, answer.workout.rev],
    ...answer.exercises.map((row) => [row.id, row.rev] as [string, number]),
    ...answer.sets.map((row) => [row.id, row.rev] as [string, number]),
  ]);
  const taken = new Set<string>();
  for (const row of [sent.workout, ...sent.exercises, ...sent.sets]) {
    const rev = stored.get(row.id);
    if (rev !== undefined && rev >= row.rev) taken.add(row.id);
  }
  return taken;
}

/**
 * Whether a row sent should replace the one stored (plan §7.3, the rule of
 * `upsertNewer()`): yes when nothing is stored, or the `rev` sent is higher.
 */
export function isNewer(sentRev: number, storedRev: number | null): boolean {
  return storedRev === null || sentRev > storedRev;
}

// ---------------------------------------------------------------------------
// A member's training settings (plan §5: `member_settings.settings.training`;
// feature spec §54). Every one is a Default.

/**
 * A plate size the member owns, in kilograms, and how many pairs of it
 * where they have said: null is as many as a weight needs.
 */
export const PlateStock = z
  .object({
    kg: z.number().positive().max(LIMITS.plateKg),
    pairs: z.number().int().min(1).max(LIMITS.platePairs).nullable(),
  })
  .strict();
export type PlateStock = z.infer<typeof PlateStock>;

export const ONE_REP_FORMULAS = ["epley", "brzycki"] as const;
export const OneRepFormula = z.enum(ONE_REP_FORMULAS);
export type OneRepFormula = z.infer<typeof OneRepFormula>;

export const LiftUnit = z.enum(["lb", "kg"]);
export type LiftUnit = z.infer<typeof LiftUnit>;

export const TrainingSettings = z
  .object({
    /** The unit weights are lifted in: what every training screen types and shows. */
    weightUnit: LiftUnit,
    barKg: z.number().min(0).max(LIMITS.barKg),
    /** The unit the plates are marked in, which may differ from `weightUnit`. */
    plateUnit: LiftUnit,
    plates: z
      .array(PlateStock)
      .max(LIMITS.plateSizes)
      .refine(
        (plates) =>
          new Set(plates.map((plate) => Math.round(plate.kg * 1e6))).size === plates.length,
        "A plate size is there twice",
      ),
    restSeconds: z.number().int().min(0).max(LIMITS.restSeconds),
    restAfterSet: z.boolean(),
    oneRepFormula: OneRepFormula,
    effort: z.boolean(),
    keepAwake: z.boolean(),
    sound: z.boolean(),
    showOnToday: z.boolean(),
    /** Heart-rate zones (feature spec §67, T3.16): absent in settings saved before, read as the default. */
    zones: ZoneSettings.default(DEFAULT_ZONE_SETTINGS),
    /**
     * "Weather on my activities" (feature spec §75.2, T3.27): used only when the
     * install has weather on. Absent in settings saved before, read as on.
     */
    weather: z.boolean().default(true),
  })
  .strict();
export type TrainingSettings = z.infer<typeof TrainingSettings>;

/** The common commercial plate sizes in kilograms (feature spec §54): as many pairs as a weight needs. */
export const KG_PLATES: PlateStock[] = [25, 20, 15, 10, 5, 2.5, 1.25].map((kg) => ({
  kg,
  pairs: null,
}));

/** The common commercial plate sizes in pounds, held as kilograms. */
export const LB_PLATES: PlateStock[] = [45, 35, 25, 10, 5, 2.5].map((lb) => ({
  kg: lb * LB_KG,
  pairs: null,
}));

/** A standard bar: 20 kg, or 45 lb. */
export const KG_BAR = 20;
export const LB_BAR = 45 * LB_KG;

/**
 * A new member's training settings (feature spec §54), lifting in the
 * pounds or kilograms of their body weight unit, pounds for stones and
 * pounds (§38.3).
 */
export function defaultTrainingSettings(bodyWeightUnit: "lb" | "kg" | "st"): TrainingSettings {
  const unit = bodyWeightUnit === "kg" ? "kg" : "lb";
  return {
    weightUnit: unit,
    barKg: unit === "kg" ? KG_BAR : LB_BAR,
    plateUnit: unit,
    plates: structuredClone(unit === "kg" ? KG_PLATES : LB_PLATES),
    restSeconds: 120,
    restAfterSet: true,
    oneRepFormula: "epley",
    effort: false,
    keepAwake: true,
    sound: true,
    showOnToday: true,
    zones: structuredClone(DEFAULT_ZONE_SETTINGS),
    weather: true,
  };
}
