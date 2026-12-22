import {
  type Bests,
  bestsOf,
  counts,
  hasWeight,
  isVolumeRecord,
  type LastSetsResponse,
  newRecords,
  type OneRepFormula,
  type Routine,
  type RoutineItem,
  type SetRecords,
  setVolume,
  type Workout,
  type WorkoutSetRow,
  workoutDuration,
  workoutSummary,
} from "@fitnessflare/schema";
import type { WorkoutDraft } from "../../../api/workoutStore";
import type { Target } from "../../../ui/AppLink";
import { exercisesOf, lastTimeOf, setsOf, suggestionOf } from "./live";
import type {
  ExerciseView,
  FinishSummary,
  RecordKindShown,
  SetView,
  SuggestionLine,
  SyncState,
  TrainingUnits,
  WorkoutSummary,
  WorkoutView,
} from "./types";

/*
 * A workout as the phone holds it, or as the server sent it, mapped to what
 * the workout screens are given (T3.14): its cards, each set's "last time"
 * and record, the suggestion's line, and the summary after finishing. Every
 * number is worked out here on the phone, from what it was given when the
 * workout was opened, so it all works with no connection.
 */

/** What the phone holds of an exercise's past: `LastSetsResponse`'s entry. */
export type PastEntry = LastSetsResponse["exercises"][number];

/** What a workout's view is worked out with, beyond the workout itself. */
export type WorkoutContext = {
  units: TrainingUnits;
  formula: OneRepFormula;
  /** The exercise's past, or undefined when the phone holds none. */
  pastOf: (ref: string) => PastEntry | undefined;
  /** The exercise's weight step, in kilograms: its own, or the member's usual one. */
  stepOf: (ref: string) => number;
  /** The member's own note on the exercise. */
  noteOf: (ref: string) => string | null;
  /** Lifted on a bar, so plates are offered (§46.2). */
  barOf: (ref: string) => boolean;
  /** No longer in the library (§43.8). */
  retiredOf: (ref: string) => boolean;
  /** The routine the workout came from, when the phone holds it. */
  routine: Routine | null;
};

/** A row of the server's answer, as the store holds a workout: its summaries aside. */
export function draftOfWorkout(answer: Workout): WorkoutDraft {
  const { setsDone: _s, volumeKg: _v, durationS: _d, ...workout } = answer.workout;
  return { workout, exercises: answer.exercises, sets: answer.sets };
}

/**
 * The bests a set is held against (§47): the phone's answer when the
 * workout is not yet in it; for a finished workout that is, the past
 * workouts the phone holds from before it, so its own sets keep their mark.
 */
export function bestsFor(
  past: PastEntry | undefined,
  records: SetRecords,
  formula: OneRepFormula,
  workout: { id: string; startedAt: string },
): Bests | null {
  if (!past) return null;
  if (!past.workouts.some((w) => w.workoutId === workout.id)) return past.bests;
  return bestsOf(
    past.workouts
      .filter((w) => w.workoutId !== workout.id && w.startedAt < workout.startedAt)
      .flatMap((w) =>
        w.sets
          .filter((set) => set.records === records)
          .map((set) => ({ ...set, workoutId: w.workoutId })),
      ),
    records,
    formula,
  );
}

/** The routine's item for an exercise of the workout, by reference. */
function itemOf(routine: Routine | null, ref: string): RoutineItem | null {
  return routine?.items.find((item) => item.exerciseRef === ref) ?? null;
}

/** The records each done set made as it was ticked, by set ID (§47). */
export function recordsBySet(draft: WorkoutDraft, ctx: WorkoutContext) {
  const marks = new Map<string, RecordKindShown[]>();
  const done = exercisesOf(draft).flatMap((exercise) =>
    setsOf(draft, exercise.id)
      .filter((set) => set.doneAt !== null)
      .map((set) => ({ set, exercise })),
  );
  done.sort((a, b) => (a.set.doneAt as string).localeCompare(b.set.doneAt as string));
  const bests = new Map<string, Bests | null>();
  for (const [index, { set, exercise }] of done.entries()) {
    const key = `${exercise.exerciseRef} ${exercise.records}`;
    if (!bests.has(key)) {
      bests.set(
        key,
        bestsFor(ctx.pastOf(exercise.exerciseRef), exercise.records, ctx.formula, draft.workout),
      );
    }
    const history = bests.get(key);
    if (!history) continue;
    const earlier = done
      .slice(0, index)
      .filter(
        (row) =>
          row.exercise.exerciseRef === exercise.exerciseRef &&
          row.exercise.records === exercise.records,
      )
      .map((row) => row.set);
    const kinds = newRecords(set, exercise.records, history, ctx.formula, earlier);
    if (kinds.length > 0) marks.set(set.id, kinds);
  }
  return marks;
}

/** What the page keeps beside the workout: a field a tick found empty, a timed set counting. */
export type SetExtras = {
  missing: Record<string, SetView["missing"]>;
  counting: Record<string, { startedAt: string; plannedS: number | null }>;
};

const NO_EXTRAS: SetExtras = { missing: {}, counting: {} };

/** The suggestion's line under an exercise's name (§45), or none. */
function lineOf(
  exercise: WorkoutDraft["exercises"][number],
  ctx: WorkoutContext,
): SuggestionLine | null {
  const past = ctx.pastOf(exercise.exerciseRef);
  if (!past) return { kind: "needs_connection" };
  const item = itemOf(ctx.routine, exercise.exerciseRef);
  const planned = item
    ? item.sets
        .filter((set) => set.kind === "work")
        .map((set) => ({ weightKg: set.weightKg, reps: set.reps }))
    : null;
  return suggestionOf(
    exercise,
    item && item.records === exercise.records ? item.rule : null,
    planned,
    past,
    ctx.stepOf(exercise.exerciseRef),
  );
}

/** A workout, as the workout screen draws it. */
export function workoutViewOf(
  draft: WorkoutDraft,
  sync: SyncState,
  ctx: WorkoutContext,
  extras: SetExtras = NO_EXTRAS,
  flags: { changedElsewhere?: boolean; deletedElsewhere?: boolean } = {},
): WorkoutView {
  const marks = recordsBySet(draft, ctx);
  const exercises: ExerciseView[] = exercisesOf(draft).map((exercise) => {
    const past = ctx.pastOf(exercise.exerciseRef);
    const seen = { work: 0, warmup: 0, drop: 0 };
    const sets: SetView[] = setsOf(draft, exercise.id).map((set) => {
      const nth = seen[set.kind]++;
      const view: SetView = {
        id: set.id,
        kind: set.kind,
        done: set.doneAt !== null,
        weightKg: set.weightKg,
        reps: set.reps,
        durationS: set.durationS,
        distanceM: set.distanceM,
        effort: set.effort,
        last: lastTimeOf(past, exercise.records, set.kind, nth),
        records: (marks.get(set.id) ?? []).filter(
          (kind): kind is Exclude<RecordKindShown, "workout_volume"> => kind !== "workout_volume",
        ),
      };
      const missing = extras.missing[set.id];
      if (missing && !view.done) view.missing = missing;
      const counting = extras.counting[set.id];
      if (counting && !view.done) view.counting = counting;
      return view;
    });
    return {
      id: exercise.id,
      name: exercise.name,
      records: exercise.records,
      superset: exercise.superset,
      memberNote: ctx.noteOf(exercise.exerciseRef),
      todayNote: exercise.note,
      suggestion: draft.workout.routineId !== null || past ? lineOf(exercise, ctx) : null,
      sets,
      bar: ctx.barOf(exercise.exerciseRef) && exercise.records === "weight_reps",
      stepKg: ctx.stepOf(exercise.exerciseRef),
      ...(ctx.retiredOf(exercise.exerciseRef) ? { retired: true } : {}),
    };
  });
  return {
    id: draft.workout.id,
    name: draft.workout.name,
    date: draft.workout.localDate,
    startedAt: draft.workout.startedAt,
    endedAt: draft.workout.endedAt,
    routineName: draft.workout.routineId
      ? ctx.routine?.id === draft.workout.routineId
        ? ctx.routine.name
        : null
      : null,
    note: draft.workout.note,
    exercises,
    sync,
    ...(flags.changedElsewhere ? { changedElsewhere: true } : {}),
    ...(flags.deletedElsewhere ? { deletedElsewhere: true } : {}),
  };
}

/** The sets of the exercises still in the workout. */
function liveSets(draft: WorkoutDraft): WorkoutSetRow[] {
  return exercisesOf(draft).flatMap((exercise) => setsOf(draft, exercise.id));
}

/** A workout's sets that count and their volume (§47), as the server works them out. */
export function countsOf(draft: WorkoutDraft): { setsDone: number; volumeKg: number } {
  const records = new Map(draft.exercises.map((row) => [row.id, row.records]));
  return workoutSummary(liveSets(draft), (set) => records.get(set.workoutExerciseId) ?? "reps");
}

/** A workout in a list: on Today, in History, on the waiting screen. */
export function summaryRowOf(draft: WorkoutDraft, sync: SyncState, link: Target): WorkoutSummary {
  const { setsDone, volumeKg } = countsOf(draft);
  return {
    id: draft.workout.id,
    name: draft.workout.name,
    date: draft.workout.localDate,
    durationS: workoutDuration(draft.workout.startedAt, draft.workout.endedAt),
    setsDone,
    volumeKg,
    sync,
    ...(draft.workout.result ? { result: draft.workout.result } : {}),
    link,
  };
}

/** What finishing would change in the routine (§43.7), or null when nothing would. */
export function routineChangeOf(
  draft: WorkoutDraft,
  routine: Routine | null,
): FinishSummary["routineChange"] {
  if (!routine || routine.id !== draft.workout.routineId) return null;
  const doneOf = (id: string) => setsOf(draft, id).filter((set) => set.doneAt !== null);
  // An exercise with nothing done would not go into the routine (routineItemsOf()).
  const exercises = exercisesOf(draft).filter((row) => doneOf(row.id).length > 0);
  const refs = exercises.map((row) => row.exerciseRef);
  const routineRefs = routine.items.map((item) => item.exerciseRef);
  const added = refs.filter((ref) => !routineRefs.includes(ref)).length;
  const removed = routineRefs.filter((ref) => !refs.includes(ref)).length;
  const setCount = exercises.reduce((sum, row) => sum + doneOf(row.id).length, 0);
  const routineSets = routine.items.reduce((sum, item) => sum + item.sets.length, 0);
  const sets = setCount - routineSets;
  const shape = (
    list: { ref: string; superset: string | null; sets: { kind: string; reps: number | null }[] }[],
  ) =>
    JSON.stringify(
      list.map((row) => [row.ref, row.superset !== null, row.sets.map((s) => [s.kind, s.reps])]),
    );
  const same =
    shape(
      exercises.map((row) => ({
        ref: row.exerciseRef,
        superset: row.superset,
        sets: doneOf(row.id).map((set) => ({ kind: set.kind, reps: set.reps })),
      })),
    ) ===
    shape(
      routine.items.map((item) => ({
        ref: item.exerciseRef,
        superset: item.superset,
        sets: item.sets.map((set) => ({ kind: set.kind, reps: set.reps })),
      })),
    );
  if (same) return null;
  return { added, removed, sets };
}

/**
 * The summary after finishing (§43.7): the length, the done sets, the volume,
 * each record made by exercise, and whether the routine would change. Its
 * numbers are the server's, worked out the same way.
 */
export function finishSummaryOf(draft: WorkoutDraft, ctx: WorkoutContext): FinishSummary {
  const { setsDone, volumeKg } = countsOf(draft);
  const marks = recordsBySet(draft, ctx);
  const records: FinishSummary["records"] = [];
  let uncounted = false;
  for (const exercise of exercisesOf(draft)) {
    const done = setsOf(draft, exercise.id).filter((set) => set.doneAt !== null);
    const kinds = new Set<RecordKindShown>();
    for (const set of done) {
      for (const kind of marks.get(set.id) ?? []) kinds.add(kind);
      if (
        set.kind === "warmup" ||
        exercise.records === "reps" ||
        (exercise.records === "weighted_reps" && (set.weightKg ?? 0) <= 0)
      ) {
        uncounted = true;
      }
    }
    if (hasWeight(exercise.records)) {
      const volume = done
        .filter((set) => counts(set))
        .reduce((sum, set) => sum + setVolume(set, exercise.records), 0);
      const history = bestsFor(
        ctx.pastOf(exercise.exerciseRef),
        exercise.records,
        ctx.formula,
        draft.workout,
      );
      if (history && isVolumeRecord(volume, history)) kinds.add("workout_volume");
    }
    for (const kind of kinds) records.push({ exercise: exercise.name, kind });
  }
  return {
    durationS: workoutDuration(draft.workout.startedAt, draft.workout.endedAt) ?? 0,
    setsDone,
    volumeKg,
    uncounted,
    records,
    routineChange: routineChangeOf(draft, ctx.routine),
  };
}

/**
 * A routine's exercises from a workout (§43.7, §48): its exercises in order
 * with their groups, and for each its done sets (all its sets when none is
 * done) as planned sets, with their kind and reps, time or distance. An
 * exercise the routine had keeps its rule, its note and its starting
 * weights; a new one gets the rule a new item gets (§49). Weights come from
 * what is done, so no other weight is kept.
 */
export function routineItemsOf(
  draft: WorkoutDraft,
  routine: Routine | null,
  newId: () => string,
): RoutineItem[] {
  const kept = exercisesOf(draft).filter((exercise) => {
    const all = setsOf(draft, exercise.id);
    // A finished workout gives the routine only what was done; an open one, what is planned.
    return draft.workout.endedAt === null
      ? all.length > 0
      : all.some((set) => set.doneAt !== null);
  });
  return kept.map((exercise) => {
    const was = routine?.items.find(
      (item) => item.exerciseRef === exercise.exerciseRef && item.records === exercise.records,
    );
    const all = setsOf(draft, exercise.id);
    const done = all.filter((set) => set.doneAt !== null);
    let work = 0;
    const startWeights = (was?.sets ?? [])
      .filter((set) => set.kind === "work")
      .map((set) => set.weightKg);
    const sets = (done.length > 0 ? done : all).slice(0, 20).map((set) => {
      const weightKg = set.kind === "work" ? (startWeights[work++] ?? null) : null;
      return {
        id: newId(),
        kind: set.kind,
        weightKg,
        reps: set.reps,
        durationS: set.durationS,
        distanceM: set.distanceM,
      };
    });
    return {
      id: was?.id ?? newId(),
      exerciseRef: exercise.exerciseRef,
      name: exercise.name,
      records: exercise.records,
      superset: exercise.superset,
      note: was?.note ?? null,
      rule:
        was?.rule ??
        (exercise.records === "weight_reps" ? { kind: "add_when_done" } : { kind: "none" }),
      sets,
    };
  });
}
