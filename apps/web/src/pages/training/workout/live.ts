import {
  type Equipment,
  LIMITS,
  type LocalDate,
  type PastWorkout,
  type PlateStock,
  type ProgressionRule,
  platesFor,
  type Routine,
  roundToStep,
  type SetKind,
  type SetRecords,
  type SetValues,
  type SuggestionReason,
  setProblem,
  suggestSets,
  type WorkoutExerciseRow,
  type WorkoutRow,
  type WorkoutSetRow,
  warmUpSets,
} from "@fitnessflare/schema";
import type { WorkoutDraft } from "../../../api/workoutStore";

/*
 * A workout changed as the member logs it (T3.14; feature spec §42 to §46):
 * each function takes a draft, as the phone's store holds it, and answers it
 * as it should be. None writes anything; the page hands them to the store's
 * `change()`, which raises the `rev` of each row that changed. Rows are
 * deleted by a change (`deletedAt`), never dropped, so a deletion is sent too.
 */

/** Makes a row's ID: `newId()` in the app, a counter in tests. */
export type IdMaker = () => string;

/** The equipment lifted on a bar, for which plates are offered (feature spec §46.2, Default). */
export const BAR_EQUIPMENT: readonly Equipment[] = ["barbell", "ez_bar"];

/** An exercise as a workout takes it from the library: its name and what its sets record. */
export type ExerciseChoice = { ref: string; name: string; records: SetRecords };

/** What the phone holds of an exercise's past (`LastSetsResponse`'s entry), or nothing. */
export type ExercisePast = { workouts: PastWorkout[] } | undefined;

const live = <T extends { deletedAt: string | null }>(row: T) => row.deletedAt === null;
const bySort = <T extends { sort: number }>(a: T, b: T) => a.sort - b.sort;

/** The workout's exercises still in it, in order. */
export function exercisesOf(draft: WorkoutDraft): WorkoutExerciseRow[] {
  return draft.exercises.filter(live).sort(bySort);
}

/** An exercise's sets still in it, in order. */
export function setsOf(draft: WorkoutDraft, exerciseId: string): WorkoutSetRow[] {
  return draft.sets.filter((set) => live(set) && set.workoutExerciseId === exerciseId).sort(bySort);
}

/** Every set still in the workout, exercise by exercise, in order. */
export function allSets(draft: WorkoutDraft): WorkoutSetRow[] {
  return exercisesOf(draft).flatMap((exercise) => setsOf(draft, exercise.id));
}

/** The sort of each listed row, numbered again from 0; rows already in place are left as they are. */
function numbered<T extends { id: string; sort: number }>(order: T[], all: T[]): T[] {
  const place = new Map(order.map((row, index) => [row.id, index]));
  return all.map((row) => {
    const sort = place.get(row.id);
    return sort === undefined || sort === row.sort ? row : { ...row, sort };
  });
}

const blank: SetValues = { weightKg: null, reps: null, durationS: null, distanceM: null };

/** Only the fields an exercise records, the rest null, so a set always fits its exercise. */
export function fitted(values: SetValues, records: SetRecords): SetValues {
  const keep = (field: keyof SetValues) => {
    switch (records) {
      case "weight_reps":
      case "weighted_reps":
        return field === "weightKg" || field === "reps";
      case "reps":
        return field === "reps";
      case "time":
        return field === "durationS";
      case "distance_time":
        return field === "distanceM" || field === "durationS";
    }
  };
  return {
    weightKg: keep("weightKg") ? values.weightKg : null,
    reps: keep("reps") ? values.reps : null,
    durationS: keep("durationS") ? values.durationS : null,
    distanceM: keep("distanceM") ? values.distanceM : null,
  };
}

/** A new planned set. */
function plannedSet(
  id: string,
  exerciseId: string,
  sort: number,
  kind: SetKind,
  values: SetValues,
): WorkoutSetRow {
  return {
    id,
    rev: 1,
    deletedAt: null,
    workoutExerciseId: exerciseId,
    sort,
    kind,
    ...values,
    effort: null,
    doneAt: null,
  };
}

/** A new exercise in a workout. */
function exerciseRow(
  id: string,
  sort: number,
  choice: ExerciseChoice,
  superset: string | null = null,
): WorkoutExerciseRow {
  return {
    id,
    rev: 1,
    deletedAt: null,
    sort,
    exerciseRef: choice.ref,
    name: choice.name,
    records: choice.records,
    superset,
    note: null,
  };
}

/** An empty workout's name: the part of the day, and "workout" (§42). */
export type PartOfDay = "morning" | "afternoon" | "evening";

/** Which part of the day an hour is in: before noon, before five, then evening. */
export function partOfDay(hour: number): PartOfDay {
  if (hour < 12) return "morning";
  if (hour < 17) return "afternoon";
  return "evening";
}

/** A workout with nothing in it yet. */
export function emptyDraft({
  id,
  name,
  date,
  startedAt,
}: {
  id: string;
  name: string;
  date: LocalDate;
  startedAt: string;
}): WorkoutDraft {
  const workout: WorkoutRow = {
    id,
    rev: 1,
    deletedAt: null,
    localDate: date,
    startedAt,
    endedAt: null,
    name,
    kind: "strength",
    routineId: null,
    result: null,
    note: null,
  };
  return { workout, exercises: [], sets: [] };
}

/** The done sets of an exercise's latest finished workout that recorded as it does now. */
function lastSetsOf(past: ExercisePast, records: SetRecords) {
  const latest = past?.workouts.find((workout) =>
    workout.sets.some((set) => set.records === records),
  );
  return latest ? latest.sets.filter((set) => set.records === records) : [];
}

/** The work sets of an exercise's latest finished workouts, the latest first (`suggestSets()`'s history). */
export function workHistory(past: ExercisePast, records: SetRecords) {
  return (past?.workouts ?? [])
    .map((workout) =>
      workout.sets
        .filter((set) => set.kind === "work" && set.records === records)
        .map((set) => ({ weightKg: set.weightKg, reps: set.reps })),
    )
    .filter((sets) => sets.length > 0);
}

/** The same set last time (§43.2): the nth of its kind against the nth of that kind. */
export function lastTimeOf(
  past: ExercisePast,
  records: SetRecords,
  kind: SetKind,
  nth: number,
): SetValues | null {
  const same = lastSetsOf(past, records).filter((set) => set.kind === kind);
  const set = same[nth];
  return set
    ? { weightKg: set.weightKg, reps: set.reps, durationS: set.durationS, distanceM: set.distanceM }
    : null;
}

/**
 * A routine's exercise planned for today (§42, §45): its planned sets, each
 * work set filled from the suggestion, and warm-up and drop sets repeating
 * last time's. Nothing is suggested in a workout typed for an earlier day:
 * the routine's own numbers are used there.
 */
export function plannedFrom(
  item: Routine["items"][number],
  past: ExercisePast,
  stepKg: number,
  suggest: boolean,
): { values: SetValues; kind: SetKind }[] {
  const work = item.sets.filter((set) => set.kind === "work");
  const suggested = suggest
    ? suggestSets({
        rule: item.rule,
        records: item.records,
        stepKg,
        planned: work.map((set) => ({ weightKg: set.weightKg, reps: set.reps })),
        history: workHistory(past, item.records),
      })
    : [];
  const seen: Record<SetKind, number> = { work: 0, warmup: 0, drop: 0 };
  return item.sets.map((set) => {
    const nth = seen[set.kind]++;
    const own: SetValues = {
      weightKg: set.weightKg,
      reps: set.reps,
      durationS: set.durationS,
      distanceM: set.distanceM,
    };
    if (set.kind === "work") {
      const suggestion = suggested[nth];
      const values = suggestion
        ? { ...own, weightKg: suggestion.weightKg, reps: suggestion.reps ?? own.reps }
        : own;
      return { kind: set.kind, values: fitted(values, item.records) };
    }
    const last = suggest ? lastTimeOf(past, item.records, set.kind, nth) : null;
    return { kind: set.kind, values: fitted(last ?? own, item.records) };
  });
}

/** A workout started from a routine (§42): its exercises, order, groups and planned sets. */
export function draftFromRoutine({
  routine,
  base,
  pastOf,
  stepOf,
  suggest,
  newId,
}: {
  routine: Routine;
  base: WorkoutDraft;
  pastOf: (ref: string) => ExercisePast;
  stepOf: (ref: string) => number;
  suggest: boolean;
  newId: IdMaker;
}): WorkoutDraft {
  const exercises: WorkoutExerciseRow[] = [];
  const sets: WorkoutSetRow[] = [];
  routine.items.slice(0, LIMITS.workoutExercises).forEach((item, index) => {
    const exercise = exerciseRow(
      newId(),
      index,
      { ref: item.exerciseRef, name: item.name, records: item.records },
      item.superset,
    );
    exercises.push(exercise);
    plannedFrom(item, pastOf(item.exerciseRef), stepOf(item.exerciseRef), suggest).forEach(
      (set, sort) => {
        if (sets.length < LIMITS.workoutSets) {
          sets.push(plannedSet(newId(), exercise.id, sort, set.kind, set.values));
        }
      },
    );
  });
  return {
    workout: {
      ...base.workout,
      name: routine.name,
      routineId: routine.id,
      // Run with its timer it is a timed workout, its result kept with it (§51).
      kind: routine.timer && routine.timer.kind !== "rest" ? "timed" : "strength",
    },
    exercises,
    sets,
  };
}

/** "Do it again" (§48): the same exercises and done sets, planned, in a new workout. */
export function draftAgain(from: WorkoutDraft, base: WorkoutDraft, newId: IdMaker): WorkoutDraft {
  const exercises: WorkoutExerciseRow[] = [];
  const sets: WorkoutSetRow[] = [];
  exercisesOf(from).forEach((old, index) => {
    const exercise = exerciseRow(
      newId(),
      index,
      { ref: old.exerciseRef, name: old.name, records: old.records },
      old.superset,
    );
    exercises.push(exercise);
    setsOf(from, old.id)
      .filter((set) => set.doneAt !== null)
      .forEach((set, sort) => {
        sets.push(
          plannedSet(newId(), exercise.id, sort, set.kind, {
            weightKg: set.weightKg,
            reps: set.reps,
            durationS: set.durationS,
            distanceM: set.distanceM,
          }),
        );
      });
  });
  return {
    workout: {
      ...base.workout,
      name: from.workout.name,
      routineId: from.workout.routineId,
    },
    exercises,
    sets,
  };
}

/** Which field a tick finds empty, for the row to mark (§43.2), or null. */
export function missingField(
  set: SetValues,
  records: SetRecords,
): "weight" | "reps" | "time" | "distance" | null {
  if (setProblem({ ...set, done: true }, records) !== "missing_field") return null;
  switch (records) {
    case "weight_reps":
      return set.weightKg === null ? "weight" : "reps";
    case "weighted_reps":
    case "reps":
      return "reps";
    case "time":
      return "time";
    case "distance_time":
      return "distance";
  }
}

const mapSet = (
  draft: WorkoutDraft,
  setId: string,
  edit: (set: WorkoutSetRow) => WorkoutSetRow,
): WorkoutDraft => ({
  ...draft,
  sets: draft.sets.map((set) => (set.id === setId && live(set) ? edit(set) : set)),
});

const mapExercise = (
  draft: WorkoutDraft,
  exerciseId: string,
  edit: (exercise: WorkoutExerciseRow) => WorkoutExerciseRow,
): WorkoutDraft => ({
  ...draft,
  exercises: draft.exercises.map((exercise) =>
    exercise.id === exerciseId && live(exercise) ? edit(exercise) : exercise,
  ),
});

/**
 * Ticks a set or takes its tick back (§43.2): done at `at` with what the
 * row shows; again, planned. A set with a required field empty is left as it
 * is; `missingField()` says which.
 */
export function tick(draft: WorkoutDraft, setId: string, at: string): WorkoutDraft {
  const set = draft.sets.find((row) => row.id === setId);
  const exercise = set && draft.exercises.find((row) => row.id === set.workoutExerciseId);
  if (!set || !exercise) return draft;
  if (set.doneAt !== null) return mapSet(draft, setId, (row) => ({ ...row, doneAt: null }));
  if (missingField(set, exercise.records)) return draft;
  return mapSet(draft, setId, (row) => ({ ...row, doneAt: at }));
}

/** Changes a set's numbers; a done set stays done (§43.2). */
export function setValues(
  draft: WorkoutDraft,
  setId: string,
  values: Partial<SetValues> & { effort?: number | null },
): WorkoutDraft {
  return mapSet(draft, setId, (set) => ({ ...set, ...values }));
}

/** "Add set" (§43.2): a planned work set repeating the set above it. */
export function addSet(draft: WorkoutDraft, exerciseId: string, newId: IdMaker): WorkoutDraft {
  if (allSets(draft).length >= LIMITS.workoutSets) return draft;
  const exercise = draft.exercises.find((row) => row.id === exerciseId);
  if (!exercise) return draft;
  const sets = setsOf(draft, exerciseId);
  const above = sets.at(-1);
  const values = above
    ? {
        weightKg: above.weightKg,
        reps: above.reps,
        durationS: above.durationS,
        distanceM: above.distanceM,
      }
    : blank;
  return {
    ...draft,
    sets: [
      ...draft.sets,
      plannedSet(
        newId(),
        exerciseId,
        (above?.sort ?? -1) + 1,
        "work",
        fitted(values, exercise.records),
      ),
    ],
  };
}

/** The sets an exercise starts with when added part way (§43.5): last time's, planned, or one empty set. */
function setsForAdded(
  choice: ExerciseChoice,
  past: ExercisePast,
): { kind: SetKind; values: SetValues }[] {
  const last = lastSetsOf(past, choice.records);
  if (last.length === 0) return [{ kind: "work", values: fitted(blank, choice.records) }];
  return last.slice(0, LIMITS.routineSets).map((set) => ({
    kind: set.kind,
    values: fitted(
      {
        weightKg: set.weightKg,
        reps: set.reps,
        durationS: set.durationS,
        distanceM: set.distanceM,
      },
      choice.records,
    ),
  }));
}

/** "Add exercise" (§43.1): each chosen exercise at the foot, with its sets, up to the caps. */
export function addExercises(
  draft: WorkoutDraft,
  choices: readonly ExerciseChoice[],
  pastOf: (ref: string) => ExercisePast,
  newId: IdMaker,
): WorkoutDraft {
  const exercises = [...draft.exercises];
  const sets = [...draft.sets];
  let count = exercisesOf(draft).length;
  let setCount = allSets(draft).length;
  let sort = (exercisesOf(draft).at(-1)?.sort ?? -1) + 1;
  for (const choice of choices) {
    if (count >= LIMITS.workoutExercises) break;
    const exercise = exerciseRow(newId(), sort++, choice);
    exercises.push(exercise);
    count++;
    setsForAdded(choice, pastOf(choice.ref)).forEach((set, index) => {
      if (setCount >= LIMITS.workoutSets) return;
      sets.push(plannedSet(newId(), exercise.id, index, set.kind, set.values));
      setCount++;
    });
  }
  return { ...draft, exercises, sets };
}

/**
 * "Replace" (§43.5): the new exercise takes the card's place, its group and
 * note; the planned sets move to it where it records the same thing, and the
 * old one keeps its done sets on its own card, under it. With none done, the
 * old one leaves the workout.
 */
export function replaceExercise(
  draft: WorkoutDraft,
  exerciseId: string,
  choice: ExerciseChoice,
  pastOf: (ref: string) => ExercisePast,
  newId: IdMaker,
  at: string,
): WorkoutDraft {
  const old = draft.exercises.find((row) => row.id === exerciseId && live(row));
  if (!old) return draft;
  const sets = setsOf(draft, old.id);
  const done = sets.filter((set) => set.doneAt !== null);
  const planned = sets.filter((set) => set.doneAt === null);
  const replacement = { ...exerciseRow(newId(), old.sort, choice, old.superset), note: old.note };
  const same = choice.records === old.records;

  let next: WorkoutDraft = { ...draft, exercises: [...draft.exercises, replacement] };
  if (same && planned.length > 0) {
    next = {
      ...next,
      sets: next.sets.map((set) =>
        planned.some((row) => row.id === set.id)
          ? { ...set, workoutExerciseId: replacement.id }
          : set,
      ),
    };
  } else {
    // Planned sets that do not fit the new exercise go; it starts as it would when added.
    next = {
      ...next,
      sets: [
        ...next.sets.map((set) =>
          planned.some((row) => row.id === set.id) ? { ...set, deletedAt: at } : set,
        ),
        ...setsForAdded(choice, pastOf(choice.ref)).map((set, index) =>
          plannedSet(newId(), replacement.id, index, set.kind, set.values),
        ),
      ],
    };
  }
  if (done.length === 0) {
    next = mapExercise(next, old.id, (row) => ({ ...row, deletedAt: at }));
  } else {
    // The old card stays, under the new one, out of the group.
    next = mapExercise(next, old.id, (row) => ({ ...row, superset: null }));
  }
  const order = exercisesOf(next).filter((row) => row.id !== replacement.id && row.id !== old.id);
  const at_ = exercisesOf(draft).findIndex((row) => row.id === old.id);
  const placed = [
    ...order.slice(0, at_),
    replacement,
    ...(done.length > 0 ? [{ ...old, superset: null }] : []),
    ...order.slice(at_),
  ];
  return { ...next, exercises: numbered(placed, next.exercises) };
}

/** The exercises in blocks: a superset's cards together, any other card alone. */
function blocksOf(exercises: WorkoutExerciseRow[]): WorkoutExerciseRow[][] {
  const blocks: WorkoutExerciseRow[][] = [];
  for (const exercise of exercises) {
    const last = blocks.at(-1);
    if (exercise.superset !== null && last?.[0]?.superset === exercise.superset) {
      last.push(exercise);
    } else {
      blocks.push([exercise]);
    }
  }
  return blocks;
}

/**
 * "Move up" and "Move down" (§43.1): inside a superset a card moves among its
 * group; a card alone, or a group as one, moves past the next block.
 */
export function moveExercise(
  draft: WorkoutDraft,
  exerciseId: string,
  direction: -1 | 1,
): WorkoutDraft {
  const order = exercisesOf(draft);
  const blocks = blocksOf(order);
  const blockIndex = blocks.findIndex((block) => block.some((row) => row.id === exerciseId));
  const block = blocks[blockIndex];
  if (!block) return draft;
  const inBlock = block.findIndex((row) => row.id === exerciseId);
  if (block.length > 1 && block[inBlock + direction]) {
    const swapped = [...block];
    [swapped[inBlock], swapped[inBlock + direction]] = [
      swapped[inBlock + direction] as WorkoutExerciseRow,
      swapped[inBlock] as WorkoutExerciseRow,
    ];
    blocks[blockIndex] = swapped;
  } else {
    const other = blockIndex + direction;
    if (other < 0 || other >= blocks.length) return draft;
    [blocks[blockIndex], blocks[other]] = [
      blocks[other] as WorkoutExerciseRow[],
      blocks[blockIndex] as WorkoutExerciseRow[],
    ];
  }
  return { ...draft, exercises: numbered(blocks.flat(), draft.exercises) };
}

/** The first letter no group of the workout uses. */
function freeLetter(exercises: WorkoutExerciseRow[]): string {
  const used = new Set(exercises.map((row) => row.superset));
  for (let code = 65; code <= 90; code++) {
    const letter = String.fromCharCode(code);
    if (!used.has(letter)) return letter;
  }
  return "Z";
}

/**
 * "Superset with…" (§43.4): the exercise and those chosen share one letter,
 * the exercise's own group's when it has one, and sit together where the
 * first of them is.
 */
export function makeSuperset(
  draft: WorkoutDraft,
  exerciseId: string,
  others: readonly string[],
): WorkoutDraft {
  const order = exercisesOf(draft);
  const self = order.find((row) => row.id === exerciseId);
  if (!self || others.length === 0) return draft;
  const letter = self.superset ?? freeLetter(order);
  const members = new Set([exerciseId, ...others]);
  for (const row of order) if (row.superset === letter) members.add(row.id);
  const first = order.findIndex((row) => members.has(row.id));
  const grouped = order.filter((row) => members.has(row.id));
  const rest = order.filter((row) => !members.has(row.id));
  const placed = [...rest.slice(0, first), ...grouped, ...rest.slice(first)];
  const exercises = draft.exercises.map((row) =>
    members.has(row.id) && live(row) ? { ...row, superset: letter } : row,
  );
  return { ...draft, exercises: numbered(placed, exercises) };
}

/** "Leave superset" (§43.4): out of its group, after it; a group left with one is no group. */
export function leaveSuperset(draft: WorkoutDraft, exerciseId: string): WorkoutDraft {
  const self = draft.exercises.find((row) => row.id === exerciseId);
  const letter = self?.superset;
  if (!self || !letter) return draft;
  const group = exercisesOf(draft).filter((row) => row.superset === letter);
  const left = group.filter((row) => row.id !== exerciseId);
  const order = exercisesOf(draft).filter((row) => row.id !== exerciseId);
  const lastOfGroup = order.findIndex((row) => row.id === left.at(-1)?.id);
  const placed = [...order.slice(0, lastOfGroup + 1), self, ...order.slice(lastOfGroup + 1)];
  const exercises = draft.exercises.map((row) => {
    if (row.id === exerciseId) return { ...row, superset: null };
    if (left.length === 1 && row.id === left[0]?.id) return { ...row, superset: null };
    return row;
  });
  return { ...draft, exercises: numbered(placed, exercises) };
}

/** A set's kind, from its row's menu (§43.2). */
export function setKind(draft: WorkoutDraft, setId: string, kind: SetKind): WorkoutDraft {
  return mapSet(draft, setId, (set) => ({ ...set, kind }));
}

/** Removes a set: deleted, so it is sent, and offered back by Undo (§38.1). */
export function removeSet(draft: WorkoutDraft, setId: string, at: string): WorkoutDraft {
  return mapSet(draft, setId, (set) => ({ ...set, deletedAt: at }));
}

/** Undo puts back rows deleted at `at`, as they were. */
export function restoreDeleted(draft: WorkoutDraft, at: string): WorkoutDraft {
  return {
    ...draft,
    exercises: draft.exercises.map((row) =>
      row.deletedAt === at ? { ...row, deletedAt: null } : row,
    ),
    sets: draft.sets.map((row) => (row.deletedAt === at ? { ...row, deletedAt: null } : row)),
  };
}

/** Renames the workout (§42). An empty name keeps the one it had. */
export function rename(draft: WorkoutDraft, name: string): WorkoutDraft {
  const trimmed = name.trim();
  if (trimmed === "") return draft;
  return { ...draft, workout: { ...draft.workout, name: trimmed.slice(0, 200) } };
}

/** A note on the workout, or on one exercise in it (§43.5). Empty clears it. */
export function setNote(
  draft: WorkoutDraft,
  exerciseId: string | null,
  note: string,
): WorkoutDraft {
  const value = note.trim() === "" ? null : note.trim().slice(0, LIMITS.noteLength);
  if (exerciseId === null) return { ...draft, workout: { ...draft.workout, note: value } };
  return mapExercise(draft, exerciseId, (row) => ({ ...row, note: value }));
}

/** A weight the member can make: from the plates on a bar, otherwise the exercise's step. */
export function rounder(
  bar: { barKg: number; stock: readonly PlateStock[] } | null,
  stepKg: number,
): (kg: number) => number {
  if (bar) return (kg) => platesFor(kg, bar.barKg, bar.stock).totalKg;
  return (kg) => roundToStep(kg, stepKg);
}

/**
 * "Add warm-ups" (§46.1): warm-up sets above the first work set, by the
 * shared rule. Pressed again, it replaces the warm-ups not yet done and
 * leaves done ones alone.
 */
export function addWarmUps(
  draft: WorkoutDraft,
  exerciseId: string,
  barKg: number,
  round: (kg: number) => number,
  newId: IdMaker,
  at: string,
): WorkoutDraft {
  const sets = setsOf(draft, exerciseId);
  const first = sets.find((set) => set.kind === "work" && set.weightKg !== null);
  if (!first || first.weightKg === null) return draft;
  const warmUps = warmUpSets(first.weightKg, barKg, round);
  const kept = sets.filter((set) => !(set.kind === "warmup" && set.doneAt === null));
  const firstAt = kept.findIndex((set) => set.id === first.id);
  const added = warmUps.map((set) =>
    plannedSet(newId(), exerciseId, 0, "warmup", {
      ...blank,
      weightKg: set.weightKg,
      reps: set.reps,
    }),
  );
  const order = [...kept.slice(0, firstAt), ...added, ...kept.slice(firstAt)];
  const room = LIMITS.workoutSets - (allSets(draft).length - (sets.length - kept.length));
  const placed = order.filter((set) => !added.includes(set) || added.indexOf(set) < room);
  const removed = sets.filter((set) => set.kind === "warmup" && set.doneAt === null);
  const withRemoved = draft.sets.map((set) =>
    removed.some((row) => row.id === set.id) ? { ...set, deletedAt: at } : set,
  );
  const all = [...withRemoved, ...added.filter((set) => placed.includes(set))];
  return { ...draft, sets: numbered(placed, all) };
}

/**
 * The set to do next (§43.4): after the last one ticked, the first planned
 * set of the exercise that comes next in the round of its group, or else the
 * first planned set in the workout.
 */
export function nextSet(draft: WorkoutDraft): string | null {
  const order = exercisesOf(draft);
  const planned = (exerciseId: string) =>
    setsOf(draft, exerciseId).find((set) => set.doneAt === null);
  const done = allSets(draft).filter((set) => set.doneAt !== null);
  const latest = done.sort((a, b) => (a.doneAt as string).localeCompare(b.doneAt as string)).at(-1);
  if (latest) {
    const exercise = order.find((row) => row.id === latest.workoutExerciseId);
    if (exercise?.superset) {
      const group = order.filter((row) => row.superset === exercise.superset);
      const index = group.findIndex((row) => row.id === exercise.id);
      for (let step = 1; step <= group.length; step++) {
        const candidate = group[(index + step) % group.length];
        const set = candidate && planned(candidate.id);
        if (set) return set.id;
      }
    } else if (exercise) {
      const set = planned(exercise.id);
      if (set) return set.id;
    }
  }
  for (const exercise of order) {
    const set = planned(exercise.id);
    if (set) return set.id;
  }
  return null;
}

/**
 * Whether ticking this set starts a rest (§43.4, §44): a work or drop set, and
 * in a superset only after the last exercise of the round.
 */
export function restsAfter(draft: WorkoutDraft, setId: string): boolean {
  const set = draft.sets.find((row) => row.id === setId);
  if (!set || set.kind === "warmup") return false;
  const order = exercisesOf(draft);
  const exercise = order.find((row) => row.id === set.workoutExerciseId);
  if (!exercise?.superset) return true;
  const group = order.filter((row) => row.superset === exercise.superset);
  return group.at(-1)?.id === exercise.id;
}

/** The suggestion's case for an exercise of a workout, worked out again as its sets were planned (§45). */
export function suggestionOf(
  exercise: WorkoutExerciseRow,
  rule: ProgressionRule | null,
  routinePlanned: { weightKg: number | null; reps: number | null }[] | null,
  past: ExercisePast,
  stepKg: number,
): SuggestionReason {
  const history = workHistory(past, exercise.records);
  const [first] = suggestSets({
    rule: rule ?? { kind: "none" },
    records: exercise.records,
    stepKg,
    planned:
      routinePlanned && routinePlanned.length > 0
        ? routinePlanned
        : [{ weightKg: null, reps: null }],
    history,
  });
  return first?.reason ?? { kind: "never_logged" };
}

/** Where a workout ends when "Still going?" is answered "Finish it" (§43.6): its last done set, or its start. */
export function lastDoneAt(draft: WorkoutDraft): string | null {
  const times = allSets(draft)
    .map((set) => set.doneAt)
    .filter((at): at is string => at !== null)
    .sort();
  return times.at(-1) ?? null;
}
