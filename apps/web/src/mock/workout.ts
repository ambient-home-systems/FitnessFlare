import { addDays, LB_BAR, LB_PLATES, type LocalDate, type PlateStock } from "@fitnessflare/schema";
import type {
  ExerciseHistory,
  ExerciseView,
  FinishSummary,
  RoutineChoice,
  SetNumbers,
  SetView,
  TrainingUnits,
  WorkoutSummary,
  WorkoutView,
} from "../pages/training/workout/types";
import type { Target } from "../ui/AppLink";
import { MOCK_NOW, MOCK_ZONE } from "./checkIn";
import { MOCK_TODAY } from "./today";

/*
 * T3.10's invented training for the workout mock screens: Alex's workouts,
 * sets and records, in pounds and miles. Every name and number is made up
 * for these screens. The exercises borrow the shared fixtures' names (Back
 * squat, Bench press, Pull-up, Plank, Rowing machine) and add a few.
 */

export { MOCK_NOW, MOCK_TODAY, MOCK_ZONE };

const LB = 0.45359237;
/** Pounds held as kilograms, as every weight is stored. */
export const lb = (n: number) => n * LB;

export const UNITS: TrainingUnits = { weight: "lb", distance: "mi" };
export const KG_UNITS: TrainingUnits = { weight: "kg", distance: "km" };

/** A step of 5 lb, the usual one for a member lifting in pounds. */
const STEP = lb(5);

/** The workout began 24 minutes before the mock's now (12:40 in New York). */
export const STARTED = "2026-11-30T17:16:00Z";

const WORKOUT_LINK: Target = { to: "/mock/training/workout" };
const HISTORY_LINK: Target = { to: "/mock/training/history", search: { scene: "finished" } };

const none: SetNumbers = { weightKg: null, reps: null, durationS: null, distanceM: null };

let counter = 0;
/** A set, planned unless `done`. */
function set(
  fields: Partial<SetView> & { weight?: number; added?: number },
  last: (Partial<SetNumbers> & { weight?: number }) | null = null,
): SetView {
  counter += 1;
  const { weight, added, ...rest } = fields;
  return {
    id: `set-${counter}`,
    kind: "work",
    done: false,
    effort: null,
    records: [],
    ...none,
    weightKg: weight !== undefined ? lb(weight) : added !== undefined ? lb(added) : null,
    last:
      last === null
        ? null
        : {
            ...none,
            ...last,
            weightKg: last.weight !== undefined ? lb(last.weight) : (last.weightKg ?? null),
          },
    ...rest,
  };
}

/** `n` sets made by `make`. */
const times = (n: number, make: (index: number) => SetView) =>
  Array.from({ length: n }, (_, index) => make(index));

function exercise(fields: Partial<ExerciseView> & Pick<ExerciseView, "id" | "name">): ExerciseView {
  return {
    records: "weight_reps",
    superset: null,
    memberNote: null,
    todayNote: null,
    suggestion: null,
    sets: [],
    bar: false,
    stepKg: STEP,
    ...fields,
  };
}

// The exercises, each in a few states.

const squatPlanned = () =>
  exercise({
    id: "squat",
    name: "Back squat",
    bar: true,
    suggestion: { kind: "all_reached", sets: 3, reps: 5, stepKg: STEP },
    sets: times(3, () => set({ weight: 225, reps: 5 }, { weight: 220, reps: 5 })),
  });

const squatDone = () =>
  exercise({
    id: "squat",
    name: "Back squat",
    bar: true,
    suggestion: { kind: "all_reached", sets: 3, reps: 5, stepKg: STEP },
    sets: times(3, () => set({ weight: 225, reps: 5, done: true }, { weight: 220, reps: 5 })),
  });

const benchPlanned = () =>
  exercise({
    id: "bench",
    name: "Bench press",
    bar: true,
    suggestion: { kind: "fell_short", done: [8, 7, 6], target: 8 },
    sets: times(3, () => set({ weight: 155, reps: 8 }, { weight: 155, reps: 7 })),
  });

const benchPart = () =>
  exercise({
    id: "bench",
    name: "Bench press",
    bar: true,
    suggestion: { kind: "fell_short", done: [8, 7, 6], target: 8 },
    sets: [
      set({ weight: 155, reps: 8, done: true }, { weight: 155, reps: 8 }),
      set({ weight: 155, reps: 8 }, { weight: 155, reps: 7 }),
      set({ weight: 155, reps: 8 }, { weight: 155, reps: 6 }),
    ],
  });

const pullUps = (done = 0) =>
  exercise({
    id: "pull-up",
    name: "Pull-up",
    records: "weighted_reps",
    suggestion: { kind: "in_range", minReps: 6, maxReps: 10 },
    sets: times(3, (index) =>
      set({ added: 20, reps: 7, done: index < done }, { weight: 20, reps: 7 }),
    ),
  });

const plank = (counting = false) =>
  exercise({
    id: "plank",
    name: "Plank",
    records: "time",
    suggestion: { kind: "same_as_last" },
    sets: [
      set({ durationS: 60, done: true }, { durationS: 60 }),
      set(
        {
          durationS: 60,
          counting: counting ? { startedAt: "2026-11-30T17:39:22Z", plannedS: 60 } : undefined,
        },
        { durationS: 55 },
      ),
    ],
  });

const pushUps = () =>
  exercise({
    id: "push-up",
    name: "Push-up",
    records: "reps",
    suggestion: { kind: "same_as_last" },
    sets: times(2, (index) => set({ reps: 20, done: index === 0 }, { reps: 18 })),
  });

const rowing = (retired = false) =>
  exercise({
    id: "row",
    name: "Rowing machine",
    records: "distance_time",
    retired,
    sets: [
      set({ distanceM: 2000, durationS: 480, done: true }, { distanceM: 2000, durationS: 492 }),
    ],
  });

const dips = () =>
  exercise({
    id: "dip",
    name: "Assisted dip",
    records: "weighted_reps",
    suggestion: { kind: "same_as_last" },
    sets: times(3, (index) =>
      set({ added: -30, reps: 8, done: index < 2 }, { weight: -40, reps: 8 }),
    ),
  });

/** A workout with these exercises, open and on the server. */
function workout(exercises: ExerciseView[], fields: Partial<WorkoutView> = {}): WorkoutView {
  return {
    id: "workout-today",
    name: "Upper and lower",
    date: MOCK_TODAY,
    startedAt: STARTED,
    endedAt: null,
    routineName: "Upper and lower",
    note: null,
    exercises,
    sync: { kind: "sent" },
    ...fields,
  };
}

export const WORKOUTS = {
  empty: () => workout([], { name: "Afternoon workout", routineName: null }),
  fromRoutine: () => workout([squatPlanned(), benchPlanned(), pullUps(), plank()]),
  partWay: () => workout([squatDone(), benchPart(), pullUps(), plank()]),
  kinds: () =>
    workout([
      exercise({
        id: "squat",
        name: "Back squat",
        bar: true,
        suggestion: { kind: "all_reached", sets: 3, reps: 5, stepKg: STEP },
        sets: [
          set({ kind: "warmup", weight: 115, reps: 8, done: true }, { weight: 110, reps: 8 }),
          set({ kind: "warmup", weight: 160, reps: 5, done: true }, { weight: 155, reps: 5 }),
          set({ weight: 225, reps: 5, done: true }, { weight: 220, reps: 5 }),
          set({ weight: 225, reps: 5, done: true }, { weight: 220, reps: 5 }),
          set({ weight: 225, reps: 5 }, { weight: 220, reps: 5 }),
          set({ kind: "drop", weight: 185, reps: 8 }, { weight: 175, reps: 8 }),
        ],
      }),
    ]),
  recordings: (counting = true) =>
    workout([squatDone(), pushUps(), pullUps(1), plank(counting), rowing()], {
      name: "Full body",
      routineName: null,
    }),
  weighted: () => workout([pullUps(2), dips()], { name: "Pull and push", routineName: null }),
  superset: () =>
    workout(
      [
        { ...benchPart(), superset: "A" },
        {
          ...pullUps(1),
          superset: "A",
        },
        plank(),
      ],
      { name: "Upper body", routineName: "Upper body" },
    ),
  records: () =>
    workout([
      exercise({
        id: "squat",
        name: "Back squat",
        bar: true,
        sets: [
          set({ weight: 225, reps: 5, done: true }, { weight: 220, reps: 5 }),
          set(
            { weight: 235, reps: 3, done: true, records: ["heaviest"] },
            { weight: 220, reps: 5 },
          ),
        ],
      }),
      exercise({
        id: "bench",
        name: "Bench press",
        bar: true,
        sets: [
          set({ weight: 160, reps: 8, done: true, records: ["one_rep"] }, { weight: 155, reps: 8 }),
          set(
            { weight: 155, reps: 10, done: true, records: ["reps_at_weight"] },
            { weight: 155, reps: 8 },
          ),
        ],
      }),
      exercise({
        id: "push-up",
        name: "Push-up",
        records: "reps",
        sets: [set({ reps: 24, done: true, records: ["reps"] }, { reps: 20 })],
      }),
    ]),
  fifteen: () =>
    workout(
      [
        exercise({
          id: "curl",
          name: "Dumbbell curl",
          suggestion: { kind: "same_as_last" },
          sets: times(2, () => set({ weight: 25, reps: 15, done: true }, { weight: 25, reps: 15 })),
        }),
      ],
      { name: "Arms", routineName: null },
    ),
  noLast: () =>
    workout([
      squatDone(),
      exercise({
        id: "lunge",
        name: "Walking lunge",
        suggestion: { kind: "never_logged" },
        sets: times(3, () => set({}, null)),
      }),
    ]),
  missing: () =>
    workout([
      exercise({
        id: "lunge",
        name: "Walking lunge",
        suggestion: { kind: "never_logged" },
        sets: [set({ weight: 40, missing: "reps" }, null), set({}, null)],
      }),
    ]),
  effort: () =>
    workout([
      exercise({
        ...squatDone(),
        sets: [
          set({ weight: 225, reps: 5, done: true, effort: 7 }, { weight: 220, reps: 5 }),
          set({ weight: 225, reps: 5, done: true, effort: 8 }, { weight: 220, reps: 5 }),
          set({ weight: 225, reps: 5, done: true }, { weight: 220, reps: 5 }),
        ],
      }),
    ]),
  replaced: () =>
    workout([
      exercise({
        id: "bench",
        name: "Bench press",
        bar: true,
        sets: times(2, () => set({ weight: 155, reps: 8, done: true }, { weight: 155, reps: 8 })),
      }),
      exercise({
        id: "db-bench",
        name: "Dumbbell bench press",
        suggestion: { kind: "never_logged" },
        sets: [set({ reps: 8 }, null)],
      }),
    ]),
  notes: () =>
    workout(
      [
        {
          ...squatDone(),
          memberNote: "Belt from the second work set. Safety pins at hole 4.",
          todayNote: "Left knee a little stiff.",
        },
        benchPart(),
      ],
      { note: "Gym was busy; did the bench in the second room." },
    ),
  retired: () => workout([rowing(true), plank()], { name: "Conditioning", routineName: null }),
  caps: () =>
    workout(
      Array.from({ length: 40 }, (_, index) =>
        exercise({
          id: `exercise-${index + 1}`,
          name: `Exercise ${index + 1}`,
          records: "reps",
          sets: times(10, () => set({ reps: 10, done: true }, null)),
        }),
      ),
      { name: "Long session", routineName: null },
    ),
};

/** The suggestion's every wording, one exercise each (§45), and an exercise added with no connection. */
export function suggestionWorkout(): WorkoutView {
  const lines: [string, ExerciseView["suggestion"], SetView[]][] = [
    ["Overhead press", { kind: "never_logged" }, [set({ weight: 65, reps: 8 }, null)]],
    [
      "Seated row",
      { kind: "same_as_last" },
      [set({ weight: 120, reps: 10 }, { weight: 120, reps: 10 })],
    ],
    [
      "Back squat",
      { kind: "all_reached", sets: 3, reps: 5, stepKg: STEP },
      [set({ weight: 230, reps: 5 }, { weight: 225, reps: 5 })],
    ],
    [
      "Bench press",
      { kind: "fell_short", done: [8, 7, 6], target: 8 },
      [set({ weight: 155, reps: 8 }, { weight: 155, reps: 8 })],
    ],
    [
      "Lat pulldown",
      { kind: "in_range", minReps: 8, maxReps: 12 },
      [set({ weight: 130, reps: 10 }, { weight: 130, reps: 10 })],
    ],
    [
      "Leg press",
      { kind: "top_reached", sets: 3, maxReps: 12, stepKg: STEP, minReps: 8 },
      [set({ weight: 275, reps: 8 }, { weight: 270, reps: 12 })],
    ],
    [
      "Romanian deadlift",
      { kind: "short_twice", target: 8 },
      [set({ weight: 185, reps: 8 }, { weight: 185, reps: 6 })],
    ],
    [
      "Incline press",
      { kind: "ease_off", target: 8, weightKg: lb(165) },
      [set({ weight: 165, reps: 8 }, { weight: 185, reps: 6 })],
    ],
    ["Cable fly", { kind: "needs_connection" }, [set({}, null)]],
  ];
  return workout(
    lines.map(([name, suggestion, sets], index) =>
      exercise({ id: `suggest-${index}`, name, suggestion, sets }),
    ),
    { name: "Every suggestion", routineName: "Push day" },
  );
}

// Warm-ups and plates (§46).

/** Alex's plates: the usual pound set, with two pairs of 45s. */
export const PLATES: PlateStock[] = LB_PLATES.map((plate) =>
  Math.abs(plate.kg - lb(45)) < 1e-6 ? { ...plate, pairs: 2 } : plate,
);
export const BAR = LB_BAR;
export const BARS = [LB_BAR, lb(35), lb(25), lb(15)];

/** A workout whose squat has its warm-ups: none, added, one done then replaced, or two rounding to one. */
export function warmUpWorkout(state: "offered" | "added" | "replaced" | "merged" | "bodyweight") {
  if (state === "bodyweight") return workout([pushUps()], { name: "Push-ups", routineName: null });
  if (state === "merged") {
    return workout(
      [
        exercise({
          id: "squat",
          name: "Back squat",
          bar: true,
          sets: [
            set({ kind: "warmup", weight: 45, reps: 8 }, null),
            set({ kind: "warmup", weight: 55, reps: 2 }, null),
            set({ weight: 65, reps: 8 }, { weight: 65, reps: 8 }),
          ],
        }),
      ],
      { name: "Learning the squat", routineName: null },
    );
  }
  const warmUps =
    state === "offered"
      ? []
      : [
          set({ kind: "warmup", weight: 115, reps: 8, done: state === "replaced" }, null),
          set({ kind: "warmup", weight: state === "replaced" ? 165 : 160, reps: 5 }, null),
          set({ kind: "warmup", weight: state === "replaced" ? 195 : 190, reps: 2 }, null),
        ];
  return workout([
    exercise({
      id: "squat",
      name: "Back squat",
      bar: true,
      suggestion: { kind: "all_reached", sets: 3, reps: 5, stepKg: STEP },
      sets: [
        ...warmUps,
        ...times(3, () =>
          set({ weight: state === "replaced" ? 235 : 225, reps: 5 }, { weight: 220, reps: 5 }),
        ),
      ],
    }),
  ]);
}

// Finishing (§43.7).

export const SUMMARIES: Record<"plain" | "records" | "routine", FinishSummary> = {
  plain: {
    durationS: 52 * 60,
    setsDone: 14,
    volumeKg: lb(9840),
    uncounted: true,
    records: [],
    routineChange: null,
  },
  records: {
    durationS: 58 * 60,
    setsDone: 16,
    volumeKg: lb(11_365),
    uncounted: false,
    records: [
      { exercise: "Back squat", kind: "heaviest" },
      { exercise: "Bench press", kind: "one_rep" },
      { exercise: "Bench press", kind: "workout_volume" },
    ],
    routineChange: null,
  },
  routine: {
    durationS: 61 * 60,
    setsDone: 17,
    volumeKg: lb(10_480),
    uncounted: true,
    records: [],
    routineChange: { added: 1, removed: 0, sets: -1 },
  },
};

// The guide (§52): instructions written for these screens.

export const SQUAT_STEPS = [
  "Stand with the bar across the upper back and the feet a little wider than the hips.",
  "Bend at the hips and knees until the thighs are level with the floor.",
  "Stand back up, keeping the back straight.",
];
export const PLANK_STEPS = [
  "Rest on the forearms and toes, elbows under the shoulders.",
  "Hold the body in one straight line from head to heels.",
];

// Lists: Today, History, the waiting screen.

const yesterday = addDays(MOCK_TODAY, -1);
const summary = (
  id: string,
  name: string,
  date: LocalDate,
  minutes: number | null,
  setsDone: number,
  volumeLb: number,
  fields: Partial<WorkoutSummary> = {},
): WorkoutSummary => ({
  id,
  name,
  date,
  durationS: minutes === null ? null : minutes * 60,
  setsDone,
  volumeKg: lb(volumeLb),
  sync: { kind: "sent" },
  link: minutes === null ? WORKOUT_LINK : HISTORY_LINK,
  ...fields,
});

export const FINISHED = {
  upper: summary("w-1", "Upper body", MOCK_TODAY, 52, 18, 9840),
  morning: summary("w-2", "Morning mobility", MOCK_TODAY, 20, 6, 0),
  lower: summary("w-3", "Lower body", yesterday, 61, 17, 14_220),
  push: summary("w-4", "Push day", addDays(MOCK_TODAY, -3), 47, 15, 8_115),
  pull: summary("w-5", "Pull day", addDays(MOCK_TODAY, -5), 49, 16, 7_930),
  legs: summary("w-6", "Lower body", addDays(MOCK_TODAY, -6), 58, 17, 13_870),
};

export const HISTORY: WorkoutSummary[] = [
  FINISHED.upper,
  FINISHED.lower,
  FINISHED.push,
  FINISHED.pull,
  FINISHED.legs,
];

/** Waiting workouts on this phone (§53.3). */
export function waitingList(count: number, kind: WorkoutSummary["sync"] = { kind: "kept" }) {
  const names = ["Upper body", "Lower body", "Push day", "Pull day"];
  return Array.from({ length: count }, (_, index) =>
    summary(
      `waiting-${index}`,
      names[index % names.length] as string,
      addDays(MOCK_TODAY, -Math.floor(index / 2)),
      50 + (index % 4) * 3,
      14 + (index % 5),
      8000 + index * 210,
      { sync: kind, link: WORKOUT_LINK },
    ),
  );
}

// The start sheet (§42).

export const ROUTINES: RoutineChoice[] = [
  { id: "r-1", name: "Upper and lower", exercises: 4 },
  { id: "r-2", name: "Push day", exercises: 5 },
  { id: "r-3", name: "Pull day", exercises: 5 },
  { id: "r-4", name: "Lower body", exercises: 4 },
];
export const PLANNED_ROUTINE: RoutineChoice = { ...ROUTINES[0], fromPlan: true } as RoutineChoice;

// An exercise's records and history (§47, §48).

const day = (n: number) => addDays(MOCK_TODAY, -n);
const recordLink: Target = { to: "/mock/training/history", search: { scene: "finished" } };

export const EXERCISE_HISTORY: Record<
  "weight" | "reps" | "added" | "assisted" | "time" | "distance" | "none",
  ExerciseHistory
> = {
  weight: {
    name: "Back squat",
    records: "weight_reps",
    formula: "epley",
    held: [
      { kind: "heaviest", value: lb(235), date: day(1), link: recordLink },
      { kind: "one_rep", value: lb(262.5), date: day(8), link: recordLink },
      { kind: "workout_volume", value: lb(5_400), date: day(1), link: recordLink },
    ],
    repsAtWeight: [
      { weightKg: lb(185), reps: 10, date: day(22) },
      { weightKg: lb(205), reps: 8, date: day(15) },
      { weightKg: lb(225), reps: 6, date: day(8) },
      { weightKg: lb(235), reps: 3, date: day(1) },
    ],
    workouts: [
      {
        id: "h-1",
        date: day(1),
        name: "Lower body",
        sets: [w(235, 3), w(225, 5), w(225, 5)],
        link: recordLink,
      },
      {
        id: "h-2",
        date: day(4),
        name: "Upper and lower",
        sets: [w(220, 5), w(220, 5), w(220, 5)],
        link: recordLink,
      },
      {
        id: "h-3",
        date: day(8),
        name: "Lower body",
        sets: [w(225, 6), w(215, 5), w(215, 5)],
        link: recordLink,
      },
    ],
  },
  reps: {
    name: "Push-up",
    records: "reps",
    formula: "epley",
    held: [
      { kind: "reps", value: 24, date: day(1), link: recordLink },
      { kind: "workout_reps", value: 62, date: day(4), link: recordLink },
    ],
    repsAtWeight: [],
    workouts: [
      {
        id: "h-4",
        date: day(1),
        name: "Upper body",
        sets: [r(24), r(20), r(18)],
        link: recordLink,
      },
    ],
  },
  added: {
    name: "Pull-up",
    records: "weighted_reps",
    formula: "epley",
    held: [
      { kind: "most_added", value: lb(35), date: day(6), link: recordLink },
      { kind: "workout_volume", value: lb(480), date: day(6), link: recordLink },
    ],
    repsAtWeight: [
      { weightKg: 0, reps: 12, date: day(13) },
      { weightKg: lb(20), reps: 8, date: day(6) },
      { weightKg: lb(35), reps: 4, date: day(6) },
    ],
    workouts: [
      {
        id: "h-5",
        date: day(6),
        name: "Pull day",
        sets: [a(35, 4), a(20, 8), a(20, 7)],
        link: recordLink,
      },
    ],
  },
  assisted: {
    name: "Assisted dip",
    records: "weighted_reps",
    formula: "epley",
    held: [{ kind: "least_assistance", value: lb(-30), date: day(2), link: recordLink }],
    repsAtWeight: [],
    workouts: [
      {
        id: "h-6",
        date: day(2),
        name: "Push day",
        sets: [a(-30, 8), a(-30, 8), a(-40, 8)],
        link: recordLink,
      },
    ],
  },
  time: {
    name: "Plank",
    records: "time",
    formula: "epley",
    held: [{ kind: "longest_time", value: 95, date: day(3), link: recordLink }],
    repsAtWeight: [],
    workouts: [{ id: "h-7", date: day(3), name: "Core", sets: [t(95), t(60)], link: recordLink }],
  },
  distance: {
    name: "Rowing machine",
    records: "distance_time",
    formula: "epley",
    held: [
      { kind: "longest_distance", value: 5000, date: day(9), link: recordLink },
      { kind: "longest_time", value: 1_260, date: day(9), link: recordLink },
    ],
    repsAtWeight: [],
    workouts: [
      {
        id: "h-8",
        date: day(9),
        name: "Conditioning",
        sets: [{ ...none, distanceM: 5000, durationS: 1_260 }],
        link: recordLink,
      },
    ],
  },
  none: {
    name: "Walking lunge",
    records: "weight_reps",
    formula: "epley",
    held: [],
    repsAtWeight: [],
    workouts: [
      {
        id: "h-9",
        date: day(1),
        name: "Lower body",
        sets: [w(40, 10), w(40, 10)],
        link: recordLink,
      },
    ],
  },
};

function w(pounds: number, reps: number): SetNumbers {
  return { ...none, weightKg: lb(pounds), reps };
}
function a(pounds: number, reps: number): SetNumbers {
  return { ...none, weightKg: lb(pounds), reps };
}
function r(reps: number): SetNumbers {
  return { ...none, reps };
}
function t(seconds: number): SetNumbers {
  return { ...none, durationS: seconds };
}

/** A finished workout, read from History (§48). */
export function finishedWorkout(): WorkoutView {
  const done = (view: ExerciseView): ExerciseView => ({
    ...view,
    suggestion: null,
    sets: view.sets.map((row) => ({ ...row, done: true, counting: undefined })),
  });
  return {
    ...workout(
      [
        done(squatDone()),
        done({
          ...benchPart(),
          sets: [
            set(
              { weight: 160, reps: 8, done: true, records: ["one_rep"] },
              { weight: 155, reps: 8 },
            ),
            set({ weight: 155, reps: 8, done: true }, { weight: 155, reps: 7 }),
            set({ weight: 155, reps: 7, done: true }, { weight: 155, reps: 6 }),
          ],
        }),
        done(pullUps(3)),
      ],
      { name: "Upper and lower", note: "Gym was busy; did the bench in the second room." },
    ),
    date: yesterday,
    startedAt: "2026-11-29T22:05:00Z",
    endedAt: "2026-11-29T23:06:00Z",
  };
}

/** A workout added afterwards for an earlier day (§48): sets typed in, each done as it is typed. */
export function addedWorkout(): WorkoutView {
  return {
    ...workout(
      [
        exercise({
          id: "squat",
          name: "Back squat",
          bar: true,
          sets: [
            set({ weight: 215, reps: 5, done: true }, null),
            set({ weight: 215, reps: 5, done: true }, null),
          ],
        }),
      ],
      { name: "Evening workout", routineName: null },
    ),
    date: addDays(MOCK_TODAY, -2),
    startedAt: "2026-11-28T23:30:00Z",
    endedAt: "2026-11-29T00:20:00Z",
  };
}
