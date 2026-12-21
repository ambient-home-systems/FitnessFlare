import { describe, expect, it } from "vitest";
import { newId } from "./id";
import { DEFAULT_SETTINGS, Settings, trainingSettingsOf } from "./profile";
import {
  defaultTrainingSettings,
  exerciseRef,
  isNewer,
  needsCredit,
  PlanWeek,
  ProgressionRule,
  PutWorkoutRequest,
  parseExerciseRef,
  planInForce,
  planWeekIndex,
  RoutineItem,
  recordsFor,
  routineOnDay,
  setProblem,
  TrainingSettings,
  takenRows,
  type Workout,
} from "./training";

const empty = { weightKg: null, reps: null, durationS: null, distanceM: null };

describe("references to an exercise", () => {
  it("are catalog:<id> or own:<id>", () => {
    const id = newId();
    expect(parseExerciseRef(exerciseRef("catalog", id))).toEqual({ kind: "catalog", id });
    expect(parseExerciseRef(`own:${id}`)).toEqual({ kind: "own", id });
    expect(parseExerciseRef(`food:${id}`)).toBeNull();
    expect(parseExerciseRef("own:not-an-id")).toBeNull();
    expect(parseExerciseRef(id)).toBeNull();
  });
});

describe("what a set records", () => {
  it("is worked out from the category and equipment when the source does not say", () => {
    expect(recordsFor("strength", "barbell")).toBe("weight_reps");
    expect(recordsFor("powerlifting", "dumbbell")).toBe("weight_reps");
    expect(recordsFor("strength", "bodyweight")).toBe("reps");
    expect(recordsFor("plyometrics", "bands")).toBe("reps");
    expect(recordsFor("stretching", "barbell")).toBe("time");
    expect(recordsFor("cardio", "machine")).toBe("distance_time");
    expect(recordsFor("cardio", "bodyweight")).toBe("time");
  });

  it("decides which of a set's fields may be filled, and which a done set needs", () => {
    expect(setProblem({ ...empty, weightKg: 60, reps: 5, done: true }, "weight_reps")).toBeNull();
    expect(setProblem({ ...empty, weightKg: 60, done: false }, "weight_reps")).toBeNull();
    expect(setProblem({ ...empty, weightKg: 60, done: true }, "weight_reps")).toBe("missing_field");
    expect(setProblem({ ...empty, weightKg: 10, reps: 8, done: true }, "reps")).toBe("extra_field");
    expect(
      setProblem({ ...empty, weightKg: -20, reps: 8, done: true }, "weighted_reps"),
    ).toBeNull();
    expect(setProblem({ ...empty, weightKg: -20, reps: 8, done: true }, "weight_reps")).toBe(
      "weight_range",
    );
    expect(setProblem({ ...empty, weightKg: 0, reps: 8, done: true }, "weight_reps")).toBeNull();
    expect(setProblem({ ...empty, weightKg: 1000, reps: 1, done: true }, "weight_reps")).toBeNull();
    expect(setProblem({ ...empty, weightKg: 1001, reps: 1, done: true }, "weight_reps")).toBe(
      "weight_range",
    );
    expect(setProblem({ ...empty, weightKg: 501, reps: 1, done: true }, "weighted_reps")).toBe(
      "weight_range",
    );
    expect(
      setProblem({ ...empty, weightKg: -500, reps: 1, done: true }, "weighted_reps"),
    ).toBeNull();
    // Weight added left empty is bodyweight alone.
    expect(setProblem({ ...empty, reps: 8, done: true }, "weighted_reps")).toBeNull();
    expect(setProblem({ ...empty, durationS: 60, done: true }, "time")).toBeNull();
    // Distance and time: either may be empty, not both.
    expect(setProblem({ ...empty, durationS: 60, done: true }, "distance_time")).toBeNull();
    expect(setProblem({ ...empty, distanceM: 400, done: true }, "distance_time")).toBeNull();
    expect(setProblem({ ...empty, done: true }, "distance_time")).toBe("missing_field");
  });
});

describe("licenses", () => {
  it("ask for credit, but for the public-domain ones", () => {
    expect(needsCredit("unlicense")).toBe(false);
    expect(needsCredit("cc0")).toBe(false);
    expect(needsCredit("cc-by-4.0")).toBe(true);
    expect(needsCredit("cc-by-sa-3.0")).toBe(true);
  });
});

describe("routines", () => {
  const item = {
    id: newId(),
    exerciseRef: exerciseRef("catalog", newId()),
    name: "Bench press",
    records: "weight_reps",
    superset: null,
    note: null,
    rule: { kind: "add_when_done" },
    sets: [{ id: newId(), kind: "work", ...empty, weightKg: 60, reps: 8 }],
  };

  it("take a planned set that fits what the exercise records", () => {
    expect(RoutineItem.safeParse(item).success).toBe(true);
  });

  it("refuse a planned set that does not", () => {
    const bad = { ...item, sets: [{ ...item.sets[0], durationS: 30 }] };
    expect(RoutineItem.safeParse(bad).success).toBe(false);
  });

  it("give a starting weight to a work set only", () => {
    const warm = { ...item, sets: [{ ...item.sets[0], kind: "warmup" }] };
    expect(RoutineItem.safeParse(warm).success).toBe(false);
    const plain = { ...item, sets: [{ ...item.sets[0], kind: "warmup", weightKg: null }] };
    expect(RoutineItem.safeParse(plain).success).toBe(true);
  });

  it("refuse a range of reps upside down", () => {
    expect(
      ProgressionRule.safeParse({ kind: "reps_then_weight", minReps: 12, maxReps: 8 }).success,
    ).toBe(false);
    expect(
      ProgressionRule.safeParse({ kind: "reps_then_weight", minReps: 8, maxReps: 12 }).success,
    ).toBe(true);
  });
});

describe("plans", () => {
  const blank: PlanWeek = PlanWeek.parse({
    monday: null,
    tuesday: null,
    wednesday: null,
    thursday: null,
    friday: null,
    saturday: null,
    sunday: null,
  });
  const routineA = newId();
  const routineB = newId();
  const autumn = {
    id: "00000000-0000-7000-8000-000000000001",
    weeks: [
      { ...blank, monday: routineA },
      { ...blank, thursday: routineA },
    ],
    startsOn: "2026-12-01",
    endsOn: null,
  };
  const holidays = {
    id: "00000000-0000-7000-8000-000000000002",
    weeks: [{ ...blank, thursday: routineB }],
    startsOn: "2026-12-20",
    endsOn: "2026-12-31",
  };

  it("are in force from the latest start on or before the day", () => {
    expect(planInForce([autumn, holidays], "2026-11-30")).toBeNull();
    expect(planInForce([autumn, holidays], "2026-12-10")).toBe(autumn);
    expect(planInForce([holidays, autumn], "2026-12-24")).toBe(holidays);
    // After the latest plan has ended, nothing: the earlier one does not come back.
    expect(planInForce([autumn, holidays], "2027-01-05")).toBeNull();
  });

  it("tell apart two plans starting the same day the same way whatever the order", () => {
    const later = { ...autumn, id: "00000000-0000-7000-8000-000000000003" };
    expect(planInForce([autumn, later], "2026-12-05")).toBe(later);
    expect(planInForce([later, autumn], "2026-12-05")).toBe(later);
  });

  it("count the cycle's weeks in sevens of days from the plan's first day", () => {
    expect(planWeekIndex(autumn, "2026-12-01")).toBe(0);
    expect(planWeekIndex(autumn, "2026-12-07")).toBe(0);
    expect(planWeekIndex(autumn, "2026-12-08")).toBe(1);
    expect(planWeekIndex(autumn, "2026-12-15")).toBe(0);
  });

  it("put a routine on a day", () => {
    // 10 Dec 2026 is a Thursday in the second week.
    expect(routineOnDay([autumn], "2026-12-10")).toBe(routineA);
    // 3 Dec is a Thursday in the first week, which has nothing then.
    expect(routineOnDay([autumn], "2026-12-03")).toBeNull();
    expect(routineOnDay([autumn, holidays], "2026-12-24")).toBe(routineB);
  });
});

describe("a workout's one write", () => {
  const workoutId = newId();
  const exerciseId = newId();
  const setId = newId();
  const at = "2026-11-02T12:00:00.000Z";
  const body = {
    workout: {
      id: workoutId,
      rev: 2,
      deletedAt: null,
      localDate: "2026-11-02",
      startedAt: at,
      endedAt: null,
      name: "Strength",
      kind: "strength",
      routineId: null,
      result: null,
      note: null,
    },
    exercises: [
      {
        id: exerciseId,
        rev: 1,
        deletedAt: null,
        sort: 0,
        exerciseRef: exerciseRef("catalog", newId()),
        name: "Bench press",
        records: "weight_reps",
        superset: null,
        note: null,
      },
    ],
    sets: [
      {
        id: setId,
        rev: 3,
        deletedAt: null,
        workoutExerciseId: exerciseId,
        sort: 0,
        kind: "work",
        ...empty,
        weightKg: 60,
        reps: 8,
        effort: null,
        doneAt: at,
      },
    ],
  };

  it("takes a workout with its changed rows", () => {
    expect(PutWorkoutRequest.safeParse(body).success).toBe(true);
  });

  it("refuses a workout that ends before it starts or lasts more than a day", () => {
    const ends = (endedAt: string) => ({ ...body, workout: { ...body.workout, endedAt } });
    expect(PutWorkoutRequest.safeParse(ends("2026-11-02T13:00:00.000Z")).success).toBe(true);
    expect(PutWorkoutRequest.safeParse(ends(at)).success).toBe(false);
    expect(PutWorkoutRequest.safeParse(ends("2026-11-03T12:00:00.000Z")).success).toBe(true);
    expect(PutWorkoutRequest.safeParse(ends("2026-11-03T12:00:01.000Z")).success).toBe(false);
  });

  it("refuses a row twice", () => {
    const twice = { ...body, sets: [body.sets[0], body.sets[0]] };
    expect(PutWorkoutRequest.safeParse(twice).success).toBe(false);
  });

  it("refuses a done set missing what its exercise records, but not a deleted one", () => {
    const missing = { ...body, sets: [{ ...body.sets[0], reps: null }] };
    expect(PutWorkoutRequest.safeParse(missing).success).toBe(false);
    const deleted = { ...body, sets: [{ ...body.sets[0], reps: null, deletedAt: at }] };
    expect(PutWorkoutRequest.safeParse(deleted).success).toBe(true);
  });

  it("refuses more sets than a workout holds, and a rev of 0", () => {
    const many = {
      ...body,
      sets: Array.from({ length: 401 }, (_, n) => ({ ...body.sets[0], id: newId(), sort: n })),
    };
    expect(PutWorkoutRequest.safeParse(many).success).toBe(false);
    expect(
      PutWorkoutRequest.safeParse({ ...body, workout: { ...body.workout, rev: 0 } }).success,
    ).toBe(false);
  });

  it("keeps a row only when the rev sent is higher than the one held", () => {
    expect(isNewer(1, null)).toBe(true);
    expect(isNewer(3, 2)).toBe(true);
    expect(isNewer(2, 2)).toBe(false);
    expect(isNewer(1, 2)).toBe(false);
  });

  it("marks taken every row the answer holds at the rev sent or higher", () => {
    const sent = PutWorkoutRequest.parse(body);
    const answer = {
      workout: { ...sent.workout, rev: 5, setsDone: 1, volumeKg: 480, durationS: null },
      exercises: sent.exercises,
      // The set came back at a lower rev: another phone's change was kept; the set was not taken.
      sets: [{ ...sent.sets[0], rev: 2 }],
    } as Workout;
    expect(takenRows(sent, answer)).toEqual(new Set([workoutId, exerciseId]));
    // An answer that holds none of the rows takes none of them.
    expect(takenRows(sent, { ...answer, exercises: [], sets: [] }).has(setId)).toBe(false);
  });
});

describe("training settings", () => {
  it("start in the pounds or kilograms of the body weight unit, and validate", () => {
    const pounds = defaultTrainingSettings("lb");
    expect(TrainingSettings.parse(pounds)).toEqual(pounds);
    expect(pounds.weightUnit).toBe("lb");
    expect(pounds.barKg / 0.45359237).toBeCloseTo(45, 9);
    expect(defaultTrainingSettings("st").weightUnit).toBe("lb");
    const kilograms = defaultTrainingSettings("kg");
    expect(kilograms).toMatchObject({ weightUnit: "kg", plateUnit: "kg", barKg: 20 });
    expect(kilograms.plates.map((plate) => plate.kg)).toEqual([25, 20, 15, 10, 5, 2.5, 1.25]);
    expect(kilograms.plates.every((plate) => plate.pairs === null)).toBe(true);
  });

  it("are given for a member who has saved none, from their units", () => {
    expect(trainingSettingsOf({ units: { ...DEFAULT_SETTINGS.units, weight: "kg" } })).toEqual(
      defaultTrainingSettings("kg"),
    );
    const saved = { ...defaultTrainingSettings("lb"), effort: true };
    expect(trainingSettingsOf({ units: DEFAULT_SETTINGS.units, training: saved })).toBe(saved);
  });

  it("refuse a plate size twice", () => {
    const twice = {
      ...defaultTrainingSettings("kg"),
      plates: [
        { kg: 20, pairs: null },
        { kg: 20, pairs: 2 },
      ],
    };
    expect(TrainingSettings.safeParse(twice).success).toBe(false);
  });

  it("read a settings row saved before them as before, with miles", () => {
    const old = {
      ...DEFAULT_SETTINGS,
      units: { weight: "kg", height: "cm", water: "ml", energy: "kcal" },
    };
    delete (old as { training?: unknown }).training;
    const read = Settings.parse(old);
    expect(read.units.distance).toBe("mi");
    expect(read.training).toBeUndefined();
  });
});
