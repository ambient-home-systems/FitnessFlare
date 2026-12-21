import { convert, type Weekday } from "@fitnessflare/schema";
import {
  benchPress,
  doorwayStretch,
  fixtureId,
  plank,
  pullUp,
  retiredRow,
  sandbagCarry,
  squat,
  squatWhole,
} from "@fitnessflare/schema/fixtures";
import type {
  CatalogSource,
  ExerciseDetail,
  ExerciseDraft,
  ExerciseListItem,
  PlanView,
  RoutineItemView,
  RoutineView,
  TrainingUnits,
} from "../pages/training/types";

/*
 * Invented training for the mock screens (T3.9): a library, its exercises
 * opened, routines and plans, and the catalog's sources. The names are
 * ordinary exercise names; every instruction, picture, author and link is
 * written for these mocks and comes from no source (Phase 3 plan §4.3). The
 * pictures are drawings made here, standing in for a source's.
 */

/** IDs for the mock's own rows, past the shared fixtures' groups. */
const MOCK_TRAINING_GROUP = 0x7c;
const LB_KG = convert(1, "lb", "kg");
const id = (n: number) => fixtureId(MOCK_TRAINING_GROUP, n);
const catalogRef = (n: number) => `catalog:${id(n)}`;

export const TRAINING_UNITS: TrainingUnits = { lift: "lb", distance: "mi", restSeconds: 90 };

const catalog = (
  n: number,
  name: string,
  equipment: ExerciseListItem["equipment"],
  primaryMuscles: ExerciseListItem["primaryMuscles"],
  secondaryMuscles: ExerciseListItem["secondaryMuscles"] = [],
  starred = false,
): ExerciseListItem => ({
  ref: catalogRef(n),
  name,
  equipment,
  primaryMuscles,
  secondaryMuscles,
  starred,
  mark: null,
});

const fromFixture = (fixture: typeof squat, starred = false): ExerciseListItem => ({
  ref: fixture.ref,
  name: fixture.name,
  equipment: fixture.equipment,
  primaryMuscles: fixture.primaryMuscles,
  secondaryMuscles: fixture.secondaryMuscles,
  starred,
  mark: null,
});

export const SQUAT = fromFixture(squat, true);
export const BENCH = fromFixture(benchPress, true);
export const PULL_UP = fromFixture(pullUp);
export const PLANK = fromFixture(plank);

export const SANDBAG: ExerciseListItem = {
  ref: sandbagCarry.ref,
  name: sandbagCarry.name,
  equipment: sandbagCarry.equipment,
  primaryMuscles: sandbagCarry.primaryMuscles,
  secondaryMuscles: sandbagCarry.secondaryMuscles,
  starred: false,
  mark: "yours",
};

export const DOORWAY: ExerciseListItem = {
  ref: doorwayStretch.ref,
  name: doorwayStretch.name,
  equipment: doorwayStretch.equipment,
  primaryMuscles: doorwayStretch.primaryMuscles,
  secondaryMuscles: doorwayStretch.secondaryMuscles,
  starred: false,
  mark: "private",
};

/** Someone else's in the household: no screen says whose. */
export const BALL_SLAM: ExerciseListItem = {
  ref: `own:${id(40)}`,
  name: "Ball slam into the wall",
  equipment: "medicine_ball",
  primaryMuscles: ["shoulders"],
  secondaryMuscles: ["abdominals", "lats"],
  starred: false,
  mark: "household",
};

export const LIBRARY: ExerciseListItem[] = [
  SQUAT,
  BENCH,
  PULL_UP,
  PLANK,
  catalog(1, "Deadlift", "barbell", ["lower_back"], ["glutes", "hamstrings", "traps"]),
  catalog(2, "Overhead press", "barbell", ["shoulders"], ["triceps"]),
  catalog(3, "Bent-over row", "barbell", ["middle_back"], ["lats", "biceps"]),
  catalog(4, "Dumbbell bench press", "dumbbell", ["chest"], ["shoulders", "triceps"]),
  catalog(5, "Incline bench press", "barbell", ["chest"], ["shoulders", "triceps"]),
  catalog(6, "Press-up", "bodyweight", ["chest"], ["shoulders", "triceps"]),
  catalog(7, "Leg press", "machine", ["quadriceps"], ["glutes", "hamstrings"]),
  catalog(8, "Walking lunge", "dumbbell", ["quadriceps"], ["glutes", "hamstrings"]),
  catalog(9, "Hip thrust", "barbell", ["glutes"], ["hamstrings"]),
  catalog(10, "Standing calf raise", "machine", ["calves"]),
  catalog(11, "Lat pulldown", "cable", ["lats"], ["biceps", "middle_back"]),
  catalog(12, "Dumbbell curl", "dumbbell", ["biceps"], ["forearms"]),
  catalog(13, "Triceps pushdown", "cable", ["triceps"]),
  catalog(14, "Kettlebell swing", "kettlebell", ["glutes"], ["hamstrings", "lower_back"], true),
  catalog(15, "Crunch", "bodyweight", ["abdominals"]),
  catalog(16, "Shoulder shrug", "dumbbell", ["traps"]),
  catalog(17, "Seated cable row", "cable", ["middle_back"], ["lats", "biceps"]),
  catalog(18, "Plié squat", "dumbbell", ["adductors"], ["quadriceps", "glutes"]),
  SANDBAG,
  DOORWAY,
  BALL_SLAM,
].sort((a, b) => a.name.localeCompare(b.name));

/** The household's own alone: the library before the catalog is brought in (§41.1). */
export const OWN_ONLY = LIBRARY.filter((item) => item.mark !== null);

/** The exercises used most lately, newest first, for the chooser. */
export const RECENT = [SQUAT.ref, BENCH.ref, PULL_UP.ref];

/** A drawing standing in for a source's picture: a figure at the bottom or top of a squat. */
function picture(low: boolean): string {
  const hip = low ? 150 : 120;
  const knee = low ? 168 : 175;
  const figure = low
    ? `<path d="M130 70 L122 ${hip} L160 ${knee} L130 230 M122 ${hip} L100 ${knee} L118 230" />`
    : `<path d="M130 70 L126 ${hip} L140 ${knee} L134 230 M126 ${hip} L116 ${knee} L120 230" />`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 260"><rect width="260" height="260" fill="rgb(236 238 241)"/><g fill="none" stroke="rgb(70 78 90)" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"><circle cx="132" cy="50" r="18"/>${figure}<path d="M80 ${low ? 96 : 82} L190 ${low ? 96 : 82}"/></g><path d="M30 236 L230 236" stroke="rgb(150 156 166)" stroke-width="4"/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

const WGER_CREDIT = {
  source: "wger" as const,
  license: "cc-by-sa-4.0" as const,
  author: "A. Example",
  url: "https://example.com/exercise/squat",
};

const settings = { records: null, restSeconds: null, stepKg: null, note: null };

/** A catalog exercise with two licensed pictures, each credited (§41.2). */
export const SQUAT_DETAIL: ExerciseDetail = {
  ...SQUAT,
  category: squatWhole.category,
  records: squatWhole.records,
  level: squatWhole.level,
  retired: false,
  pictures: [
    { src: picture(false), credit: { ...WGER_CREDIT, url: "https://example.com/image/1" } },
    {
      src: picture(true),
      credit: {
        source: "wger",
        license: "cc-by-4.0",
        author: "B. Example",
        url: "https://example.com/image/2",
      },
    },
  ],
  instructions: { kind: "steps", steps: squatWhole.instructions },
  credit: WGER_CREDIT,
  settings: { ...settings, restSeconds: 180, note: "Safety pins at hole 6" },
};

/** A catalog exercise with no licensed picture: the muscle diagram (§41.2). */
export const BENCH_DETAIL: ExerciseDetail = {
  ...BENCH,
  category: "strength",
  records: "weight_reps",
  level: "beginner",
  retired: false,
  pictures: [],
  instructions: {
    kind: "steps",
    steps: [
      "Lie on the bench with the eyes under the bar and the feet flat on the floor.",
      "Lower the bar to the middle of the chest.",
      "Press it back up until the arms are straight.",
    ],
  },
  credit: {
    source: "free_exercise_db",
    license: "unlicense",
    author: null,
    url: "https://example.com/exercise/bench-press",
  },
  settings,
};

/** The member's own, which the household sees. */
export const SANDBAG_DETAIL: ExerciseDetail = {
  ...SANDBAG,
  category: sandbagCarry.category,
  records: sandbagCarry.records,
  level: null,
  retired: false,
  pictures: [],
  instructions: { kind: "text", text: sandbagCarry.instructions },
  credit: null,
  settings: { ...settings, stepKg: 10 * LB_KG },
};

export const DOORWAY_DETAIL: ExerciseDetail = {
  ...DOORWAY,
  category: doorwayStretch.category,
  records: doorwayStretch.records,
  level: null,
  retired: false,
  pictures: [],
  instructions: { kind: "text", text: "" },
  credit: null,
  settings,
};

export const BALL_SLAM_DETAIL: ExerciseDetail = {
  ...BALL_SLAM,
  category: "plyometrics",
  records: "reps",
  level: null,
  retired: false,
  pictures: [],
  instructions: {
    kind: "text",
    text: "Stand an arm's length from a wall.\nThrow the ball down hard at the foot of the wall, catch it, and go again.",
  },
  credit: null,
  settings,
};

/** A catalog exercise its source has dropped (§41.1). */
export const RETIRED_DETAIL: ExerciseDetail = {
  ref: retiredRow.ref,
  name: retiredRow.name,
  equipment: retiredRow.equipment,
  primaryMuscles: retiredRow.primaryMuscles,
  secondaryMuscles: retiredRow.secondaryMuscles,
  starred: false,
  mark: null,
  category: retiredRow.category,
  records: retiredRow.records,
  level: null,
  retired: true,
  pictures: [],
  instructions: {
    kind: "steps",
    steps: ["Strap the feet in.", "Push with the legs, then pull the handle to the ribs."],
  },
  credit: {
    source: "free_exercise_db",
    license: "unlicense",
    author: null,
    url: null,
  },
  settings,
};

/** The library's names, for the editor to say when one is typed again. */
export const TAKEN_NAMES = LIBRARY.map((item) => item.name);

export const NEW_DRAFT: ExerciseDraft = {
  name: "",
  records: "weight_reps",
  equipment: "barbell",
  category: "strength",
  primaryMuscles: [],
  secondaryMuscles: [],
  instructions: "",
  private: false,
};

export const SANDBAG_DRAFT: ExerciseDraft = {
  name: sandbagCarry.name,
  records: sandbagCarry.records,
  equipment: sandbagCarry.equipment,
  category: sandbagCarry.category,
  primaryMuscles: sandbagCarry.primaryMuscles,
  secondaryMuscles: sandbagCarry.secondaryMuscles,
  instructions: sandbagCarry.instructions,
  private: false,
};

// Routines.

const set = (
  n: number,
  kind: "warmup" | "work" | "drop",
  fields: { lb?: number; reps?: number; seconds?: number; metres?: number },
) => ({
  id: id(100 + n),
  kind,
  weightKg: fields.lb === undefined ? null : fields.lb * LB_KG,
  reps: fields.reps ?? null,
  durationS: fields.seconds ?? null,
  distanceM: fields.metres ?? null,
});

const STEP = 5 * LB_KG;

export const SQUAT_ITEM: RoutineItemView = {
  id: id(60),
  exerciseRef: SQUAT.ref,
  name: SQUAT.name,
  records: "weight_reps",
  superset: null,
  note: null,
  rule: { kind: "add_when_done" },
  stepKg: STEP,
  retired: false,
  sets: [
    set(1, "warmup", { reps: 8 }),
    set(2, "work", { lb: 135, reps: 5 }),
    set(3, "work", { lb: 135, reps: 5 }),
    set(4, "work", { lb: 135, reps: 5 }),
  ],
};

export const BENCH_ITEM: RoutineItemView = {
  id: id(61),
  exerciseRef: BENCH.ref,
  name: BENCH.name,
  records: "weight_reps",
  superset: null,
  note: "Pause each rep on the chest",
  rule: { kind: "reps_then_weight", minReps: 6, maxReps: 10 },
  stepKg: STEP,
  retired: false,
  sets: [
    set(5, "work", { lb: 95, reps: 6 }),
    set(6, "work", { lb: 95, reps: 6 }),
    set(7, "drop", { reps: 10 }),
  ],
};

export const PULL_UP_ITEM: RoutineItemView = {
  id: id(62),
  exerciseRef: PULL_UP.ref,
  name: PULL_UP.name,
  records: "weighted_reps",
  superset: "A",
  note: "With the band",
  rule: { kind: "reps_then_weight", minReps: 6, maxReps: 10 },
  stepKg: STEP,
  retired: false,
  sets: [set(8, "work", { lb: -15, reps: 6 }), set(9, "work", { lb: -15, reps: 6 })],
};

export const PLANK_ITEM: RoutineItemView = {
  id: id(63),
  exerciseRef: PLANK.ref,
  name: PLANK.name,
  records: "time",
  superset: "A",
  note: null,
  rule: { kind: "none" },
  stepKg: STEP,
  retired: false,
  sets: [set(10, "work", { seconds: 45 }), set(11, "work", { seconds: 45 })],
};

export const ROWER_ITEM: RoutineItemView = {
  id: id(64),
  exerciseRef: RETIRED_DETAIL.ref,
  name: RETIRED_DETAIL.name,
  records: "distance_time",
  superset: null,
  note: null,
  rule: { kind: "none" },
  stepKg: STEP,
  retired: true,
  sets: [set(12, "work", { metres: 2000 })],
};

export const STRENGTH_A: RoutineView = {
  id: id(70),
  name: "Strength day A",
  note: "Warm up on the bike for five minutes first.",
  items: [SQUAT_ITEM, BENCH_ITEM, PULL_UP_ITEM, PLANK_ITEM],
  timer: null,
  lastUsed: "2026-11-26",
  onPlan: ["monday", "thursday"],
};

export const STRENGTH_B: RoutineView = {
  id: id(71),
  name: "Strength day B",
  note: null,
  items: [
    { ...SQUAT_ITEM, id: id(65) },
    { ...PULL_UP_ITEM, id: id(66), superset: null },
    { ...ROWER_ITEM, id: id(67) },
  ],
  timer: null,
  lastUsed: "2026-11-28",
  onPlan: [],
};

export const INTERVALS: RoutineView = {
  id: id(72),
  name: "Intervals",
  note: null,
  items: [],
  timer: { label: "40 s on, 20 s off, 10 rounds", target: { to: "/mock/training/timers" } },
  lastUsed: null,
  onPlan: ["saturday"],
};

export const ROUTINES: RoutineView[] = [INTERVALS, STRENGTH_A, STRENGTH_B];

/** A hundred routines, the most there can be. */
export const ROUTINES_AT_CAP: RoutineView[] = Array.from({ length: 100 }, (_, n) => ({
  ...STRENGTH_A,
  id: id(300 + n),
  name: `Routine ${String(n + 1).padStart(3, "0")}`,
  lastUsed: null,
}));

/** Thirty exercises in one routine, the most there can be. */
export const THIRTY_ITEMS: RoutineItemView[] = Array.from({ length: 30 }, (_, n) => {
  const item = LIBRARY[n % LIBRARY.length] as ExerciseListItem;
  return {
    ...SQUAT_ITEM,
    id: id(500 + n),
    exerciseRef: item.ref,
    name: item.name,
    rule: { kind: "none" as const },
    sets: [set(200 + n, "work", { lb: 50, reps: 10 })],
  };
});

/** Twenty planned sets on one exercise, the most there can be. */
export const TWENTY_SETS: RoutineItemView = {
  ...SQUAT_ITEM,
  sets: Array.from({ length: 20 }, (_, n) =>
    set(250 + n, n < 2 ? "warmup" : "work", { lb: n < 2 ? undefined : 135, reps: 5 }),
  ),
};

export const TIMERS = [{ value: "intervals", label: "40 s on, 20 s off, 10 rounds" }];

// Plans. The mock's today is Monday 30 Nov 2026.

const week = (days: Partial<Record<Weekday, string>>): Record<Weekday, string | null> => ({
  monday: days.monday ?? null,
  tuesday: days.tuesday ?? null,
  wednesday: days.wednesday ?? null,
  thursday: days.thursday ?? null,
  friday: days.friday ?? null,
  saturday: days.saturday ?? null,
  sunday: days.sunday ?? null,
});

const A = STRENGTH_A.name;
const B = STRENGTH_B.name;

export const ONE_WEEK: PlanView = {
  name: "Twice a week",
  weeks: [week({ monday: A, thursday: A })],
  startsOn: "2026-11-02",
  endsOn: null,
  currentWeek: 1,
  today: "monday",
  routineDeleted: false,
};

export const FOUR_WEEKS: PlanView = {
  name: "Winter block",
  weeks: [
    week({ monday: A, thursday: B }),
    week({ monday: B, thursday: A, saturday: INTERVALS.name }),
    week({ monday: A, thursday: B }),
    week({ tuesday: INTERVALS.name, saturday: INTERVALS.name }),
  ],
  startsOn: "2026-11-23",
  endsOn: null,
  currentWeek: 2,
  today: "monday",
  routineDeleted: false,
};

export const AHEAD: PlanView = { ...FOUR_WEEKS, startsOn: "2026-12-07", currentWeek: null };
export const WITH_END: PlanView = { ...ONE_WEEK, endsOn: "2026-12-20" };
export const DELETED: PlanView = {
  ...ONE_WEEK,
  weeks: [week({ monday: A })],
  routineDeleted: true,
};

export const PLAN_ROUTINES = ROUTINES.map((routine) => ({ id: routine.id, name: routine.name }));

const draftWeek = (days: Partial<Record<Weekday, string>>) => week(days);

export const ONE_WEEK_DRAFT = {
  name: ONE_WEEK.name,
  weeks: [draftWeek({ monday: STRENGTH_A.id, thursday: STRENGTH_A.id })],
  startsOn: "2026-11-30",
  endsOn: "" as const,
};

export const FOUR_WEEK_DRAFT = {
  name: FOUR_WEEKS.name,
  weeks: [
    draftWeek({ monday: STRENGTH_A.id, thursday: STRENGTH_B.id }),
    draftWeek({ monday: STRENGTH_B.id, thursday: STRENGTH_A.id, saturday: INTERVALS.id }),
    draftWeek({ monday: STRENGTH_A.id, thursday: STRENGTH_B.id }),
    draftWeek({ tuesday: INTERVALS.id, saturday: INTERVALS.id }),
  ],
  startsOn: "2026-11-30",
  endsOn: "2027-02-28",
};

// The catalog's sources (§55).

export const SOURCES_NEVER: CatalogSource[] = [
  {
    source: "free_exercise_db",
    license: "unlicense",
    licenseUrl: "https://example.com/free-exercise-db/license",
    url: "https://example.com/free-exercise-db",
    pictures: false,
    last: null,
  },
  {
    source: "wger",
    license: "cc-by-sa-4.0",
    licenseUrl: "https://example.com/wger/license",
    url: "https://example.com/wger",
    pictures: true,
    last: null,
  },
];

export const SOURCES_BROUGHT: CatalogSource[] = [
  {
    ...(SOURCES_NEVER[0] as CatalogSource),
    last: { day: "16 Dec 2026", exercises: 871, pictures: 0 },
  },
  {
    ...(SOURCES_NEVER[1] as CatalogSource),
    last: { day: "16 Dec 2026", exercises: 812, pictures: 409 },
  },
];
