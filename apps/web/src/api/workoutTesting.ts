import {
  isNewer,
  newId,
  type PutWorkoutRequest,
  type Workout,
  type WorkoutExerciseRow,
  type WorkoutRow,
  type WorkoutSetRow,
} from "@fitnessflare/schema";
import type { WorkoutDraft } from "./workoutStore";

/*
 * For the tests of the workout store and its sender (T3.8): invented
 * workouts, and a server in memory that keeps rows as `upsertNewer()` does
 * (the plan's §7.3): a row is replaced only by a higher `rev`. Only test
 * files import this.
 */

export const ALEX = "0190a000-0000-7000-8000-00000000a1e5";
export const ROBIN = "0190a000-0000-7000-8000-0000000b0b1e";

export const STARTED = "2026-12-21T17:00:00.000Z";
export const minute = (n: number) => new Date(Date.parse(STARTED) + n * 60_000).toISOString();

/** A workout of one exercise and `sets` planned work sets, as a phone starts it. */
export function draftWorkout(sets = 3): WorkoutDraft {
  const workout: WorkoutRow = {
    id: newId(),
    rev: 1,
    deletedAt: null,
    localDate: "2026-12-21",
    startedAt: STARTED,
    endedAt: null,
    name: "Strength day",
    kind: "strength",
    routineId: null,
    result: null,
    note: null,
  };
  const exercise: WorkoutExerciseRow = {
    id: newId(),
    rev: 1,
    deletedAt: null,
    sort: 0,
    exerciseRef: `catalog:${newId()}`,
    name: "Back squat",
    records: "weight_reps",
    superset: null,
    note: null,
  };
  return {
    workout,
    exercises: [exercise],
    sets: Array.from({ length: sets }, (_, index) => plannedSet(exercise.id, index)),
  };
}

export function plannedSet(exerciseId: string, sort: number): WorkoutSetRow {
  return {
    id: newId(),
    rev: 1,
    deletedAt: null,
    workoutExerciseId: exerciseId,
    sort,
    kind: "work",
    weightKg: 60,
    reps: 5,
    durationS: null,
    distanceM: null,
    effort: null,
    doneAt: null,
  };
}

/** The draft with its set at `index` done at `at`. */
export function tick(draft: WorkoutDraft, index: number, at: string): WorkoutDraft {
  return {
    ...draft,
    sets: draft.sets.map((set, i) => (i === index ? { ...set, doneAt: at } : set)),
  };
}

type Row = { id: string; rev: number };

/**
 * One member's workouts as the server keeps them. `put()` takes a write as
 * `PUT /workouts/:id` does and answers the workout whole.
 */
export function memoryServer() {
  const workouts = new Map<string, WorkoutRow>();
  const exercises = new Map<string, WorkoutExerciseRow & { workoutId: string }>();
  const sets = new Map<string, WorkoutSetRow & { workoutId: string }>();
  let writes = 0;

  const keep = <T extends Row>(table: Map<string, T>, row: T) => {
    const stored = table.get(row.id);
    if (isNewer(row.rev, stored?.rev ?? null)) table.set(row.id, row);
  };

  const answer = (id: string): Workout => {
    const workout = workouts.get(id);
    if (!workout) throw new Error("No such workout");
    const own = <T extends { workoutId: string }>(table: Map<string, T>) =>
      [...table.values()]
        .filter((row) => row.workoutId === id)
        .map(({ workoutId: _w, ...row }) => row);
    const allSets = own(sets) as WorkoutSetRow[];
    const done = allSets.filter((set) => set.doneAt !== null && set.deletedAt === null);
    return structuredClone({
      workout: {
        ...workout,
        setsDone: done.length,
        volumeKg: done.reduce((sum, set) => sum + (set.weightKg ?? 0) * (set.reps ?? 0), 0),
        durationS: null,
      },
      exercises: own(exercises) as WorkoutExerciseRow[],
      sets: allSets,
    });
  };

  return {
    put(body: PutWorkoutRequest): Workout {
      writes++;
      const copy = structuredClone(body);
      keep(workouts, copy.workout);
      for (const row of copy.exercises) keep(exercises, { ...row, workoutId: copy.workout.id });
      for (const row of copy.sets) keep(sets, { ...row, workoutId: copy.workout.id });
      return answer(copy.workout.id);
    },
    answer,
    /** A change made on another device, straight into what the server holds. */
    changeSet(id: string, change: Partial<WorkoutSetRow>) {
      const set = sets.get(id);
      if (set) sets.set(id, { ...set, ...change, rev: set.rev + 1 });
    },
    deleteWorkout(id: string, at: string) {
      const workout = workouts.get(id);
      if (workout) workouts.set(id, { ...workout, deletedAt: at, rev: workout.rev + 1 });
    },
    /** The done sets of every workout, deleted ones left out: what a record or a sum reads. */
    doneSets: () => [...sets.values()].filter((set) => set.doneAt !== null && !set.deletedAt),
    allSets: () => [...sets.values()],
    get writes() {
      return writes;
    },
  };
}

/** A value a test knows is there. */
export function must<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) throw new Error("Expected a value");
  return value;
}
