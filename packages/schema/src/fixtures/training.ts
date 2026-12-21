import type { TimerShape } from "../timers";
import {
  type CatalogExercise,
  type CatalogExerciseSummary,
  exerciseRef,
  type OwnExercise,
  type PlanWeek,
  type PutWorkoutRequest,
  type Routine,
  type TrainingPlan,
  type Workout,
  type WorkoutSetRow,
} from "../training";
import { FIXTURE_DATE, FIXTURE_GROUP, FIXTURE_TIME, fixtureId } from "./ids";

/*
 * Training (T3.4): invented exercises in the catalog's short form and whole,
 * two of Alex's own exercises, a routine, a plan and a workout as the phone
 * sends it and as the server answers it. The exercises' words are written
 * for these fixtures and come from no source; the real catalog is never in
 * this repository (Phase 3 plan §4.3).
 */

const id = (n: number) => fixtureId(FIXTURE_GROUP.training, n);
const LB = 0.45359237;

// Catalog exercises: 1 to 9.
const summary = (
  n: number,
  fields: Omit<CatalogExerciseSummary, "id" | "ref" | "retired" | "hasPicture"> & {
    hasPicture?: boolean;
  },
): CatalogExerciseSummary => ({
  id: id(n),
  ref: exerciseRef("catalog", id(n)),
  hasPicture: false,
  retired: false,
  ...fields,
});

export const squat = summary(1, {
  name: "Back squat",
  category: "strength",
  equipment: "barbell",
  level: "intermediate",
  records: "weight_reps",
  primaryMuscles: ["quadriceps"],
  secondaryMuscles: ["glutes", "hamstrings", "lower_back"],
  hasPicture: true,
});

export const benchPress = summary(2, {
  name: "Bench press",
  category: "strength",
  equipment: "barbell",
  level: "beginner",
  records: "weight_reps",
  primaryMuscles: ["chest"],
  secondaryMuscles: ["shoulders", "triceps"],
});

export const pullUp = summary(3, {
  name: "Pull-up",
  category: "strength",
  equipment: "bodyweight",
  level: "intermediate",
  records: "weighted_reps",
  primaryMuscles: ["lats"],
  secondaryMuscles: ["biceps", "middle_back"],
});

export const plank = summary(4, {
  name: "Plank",
  category: "strength",
  equipment: "bodyweight",
  level: "beginner",
  records: "time",
  primaryMuscles: ["abdominals"],
  secondaryMuscles: [],
});

/** A retired exercise: its source no longer has it, and workouts still name it. */
export const retiredRow = {
  ...summary(5, {
    name: "Rowing machine",
    category: "cardio",
    equipment: "machine",
    level: null,
    records: "distance_time",
    primaryMuscles: ["middle_back"],
    secondaryMuscles: ["biceps", "quadriceps"],
  }),
  retired: true,
};

export const catalogSummaries: CatalogExerciseSummary[] = [
  squat,
  benchPress,
  pullUp,
  plank,
  retiredRow,
];

/** The squat whole, with one picture under a license that asks for credit. */
export const squatWhole: CatalogExercise = {
  ...squat,
  source: "wger",
  instructions: [
    "Stand with the bar across the upper back and the feet a little wider than the hips.",
    "Bend at the hips and knees until the thighs are level with the floor.",
    "Stand back up, keeping the back straight.",
  ],
  license: "cc-by-sa-4.0",
  author: "An invented author",
  sourceUrl: "https://example.com/exercise/1",
  images: [
    {
      id: id(9),
      sort: 0,
      contentType: "image/png",
      width: 800,
      height: 600,
      license: "cc-by-sa-4.0",
      author: "An invented author",
      sourceUrl: "https://example.com/image/1",
    },
  ],
};

// Alex's own exercises: 10 to 19.
const own = (
  n: number,
  fields: Omit<
    OwnExercise,
    "id" | "ref" | "mine" | "archived" | "version" | "createdAt" | "updatedAt"
  >,
): OwnExercise => ({
  id: id(n),
  ref: exerciseRef("own", id(n)),
  mine: true,
  archived: false,
  version: 1,
  createdAt: FIXTURE_TIME,
  updatedAt: FIXTURE_TIME,
  ...fields,
});

export const sandbagCarry = own(10, {
  name: "Sandbag carry",
  visibility: "household",
  category: "strongman",
  equipment: "other",
  records: "distance_time",
  primaryMuscles: ["forearms", "traps"],
  secondaryMuscles: [],
  instructions: "Hug the bag to the chest and walk.",
});

export const doorwayStretch = own(11, {
  name: "Doorway stretch",
  visibility: "private",
  category: "stretching",
  equipment: "bodyweight",
  records: "time",
  primaryMuscles: ["chest"],
  secondaryMuscles: ["shoulders"],
  instructions: "",
});

export const ownExercises: OwnExercise[] = [sandbagCarry, doorwayStretch];

// A routine: 20 to 49.
export const strengthDay: Routine = {
  id: id(20),
  name: "Strength day A",
  note: null,
  items: [
    {
      id: id(21),
      exerciseRef: squat.ref,
      name: squat.name,
      records: "weight_reps",
      superset: null,
      note: null,
      rule: { kind: "add_when_done" },
      sets: [
        { id: id(22), kind: "warmup", weightKg: null, reps: 8, durationS: null, distanceM: null },
        { id: id(23), kind: "work", weightKg: 135 * LB, reps: 5, durationS: null, distanceM: null },
        { id: id(24), kind: "work", weightKg: 135 * LB, reps: 5, durationS: null, distanceM: null },
        { id: id(25), kind: "work", weightKg: 135 * LB, reps: 5, durationS: null, distanceM: null },
      ],
    },
    {
      id: id(26),
      exerciseRef: pullUp.ref,
      name: pullUp.name,
      records: "weighted_reps",
      superset: "A",
      note: "With the band",
      rule: { kind: "reps_then_weight", minReps: 6, maxReps: 10 },
      sets: [
        { id: id(27), kind: "work", weightKg: -15 * LB, reps: 6, durationS: null, distanceM: null },
        { id: id(28), kind: "work", weightKg: -15 * LB, reps: 6, durationS: null, distanceM: null },
      ],
    },
    {
      id: id(29),
      exerciseRef: plank.ref,
      name: plank.name,
      records: "time",
      superset: "A",
      note: null,
      rule: { kind: "none" },
      sets: [
        { id: id(30), kind: "work", weightKg: null, reps: null, durationS: 45, distanceM: null },
      ],
    },
  ],
  timer: null,
  archived: false,
  version: 1,
  createdAt: FIXTURE_TIME,
  updatedAt: FIXTURE_TIME,
};

const intervalShape: TimerShape = {
  kind: "intervals",
  workSeconds: 40,
  restSeconds: 20,
  rounds: 10,
};

export const intervalDay: Routine = {
  id: id(40),
  name: "Intervals",
  note: null,
  items: [],
  timer: intervalShape,
  archived: false,
  version: 1,
  createdAt: FIXTURE_TIME,
  updatedAt: FIXTURE_TIME,
};

export const routines: Routine[] = [strengthDay, intervalDay];

// A plan: 50 to 59. Two weeks: strength on Monday and Thursday, intervals on Saturday of the second.
const week = (days: Partial<PlanWeek>): PlanWeek => ({
  monday: null,
  tuesday: null,
  wednesday: null,
  thursday: null,
  friday: null,
  saturday: null,
  sunday: null,
  ...days,
});

export const twoWeekPlan: TrainingPlan = {
  id: id(50),
  name: "Autumn",
  weeks: [
    week({ monday: strengthDay.id, thursday: strengthDay.id }),
    week({ monday: strengthDay.id, thursday: strengthDay.id, saturday: intervalDay.id }),
  ],
  startsOn: FIXTURE_DATE,
  endsOn: null,
  version: 1,
  createdAt: FIXTURE_TIME,
  updatedAt: FIXTURE_TIME,
};

// A workout: 60 to 99. Started from the routine on the fixture day, squats done, one set deleted.
const at = (minutes: number) => new Date(Date.parse(FIXTURE_TIME) + minutes * 60_000).toISOString();

export const workoutPut: PutWorkoutRequest = {
  workout: {
    id: id(60),
    rev: 3,
    deletedAt: null,
    localDate: FIXTURE_DATE,
    startedAt: at(0),
    endedAt: at(42),
    name: strengthDay.name,
    kind: "strength",
    routineId: strengthDay.id,
    result: null,
    note: null,
  },
  exercises: [
    {
      id: id(61),
      rev: 1,
      deletedAt: null,
      sort: 0,
      exerciseRef: squat.ref,
      name: squat.name,
      records: "weight_reps",
      superset: null,
      note: null,
    },
  ],
  sets: [
    ...[
      { kg: 75 * LB, reps: 8, kind: "warmup" as const, minute: 3 },
      { kg: 135 * LB, reps: 5, kind: "work" as const, minute: 8 },
      { kg: 135 * LB, reps: 5, kind: "work" as const, minute: 12 },
      { kg: 135 * LB, reps: 4, kind: "work" as const, minute: 16 },
    ].map(
      (row, index): WorkoutSetRow => ({
        id: id(62 + index),
        rev: 2,
        deletedAt: null,
        workoutExerciseId: id(61),
        sort: index,
        kind: row.kind,
        weightKg: row.kg,
        reps: row.reps,
        durationS: null,
        distanceM: null,
        effort: null,
        doneAt: at(row.minute),
      }),
    ),
    // A planned set removed at the finish (feature spec §43.7): sent as a deleted row.
    {
      id: id(66),
      rev: 4,
      deletedAt: at(42),
      workoutExerciseId: id(61),
      sort: 4,
      kind: "work",
      weightKg: 135 * LB,
      reps: 5,
      durationS: null,
      distanceM: null,
      effort: null,
      doneAt: null,
    },
  ],
};

/**
 * The server's answer to `workoutPut`: three work sets done, 135 lb × (5 +
 * 5 + 4) = 1890 lb of volume, 42 minutes.
 */
export const workout: Workout = {
  workout: {
    ...workoutPut.workout,
    setsDone: 3,
    volumeKg: 135 * LB * 14,
    durationS: 42 * 60,
  },
  exercises: workoutPut.exercises,
  sets: workoutPut.sets,
};
