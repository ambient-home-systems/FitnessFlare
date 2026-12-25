import {
  type ActivityFileRow,
  type BadReason,
  type ExerciseFileRow,
  type ExerciseMatch,
  exerciseNameKey,
  exerciseRef,
  isAhead,
  parseExerciseRef,
  readMomentCell,
  type SetRecords,
  setProblem,
  type WorkoutSetFileRow,
} from "@fitnessflare/schema";
import { and, asc, count, eq, gt, isNull, type SQL, sql } from "drizzle-orm";
import {
  activities,
  catalogExercises,
  exerciseSettings,
  exercises,
  fitnessTests,
  programEnrolments,
  routines,
  workoutExercises,
  workoutSets,
  workouts,
} from "../core/schema";
import type { Scope, Write } from "../core/scope";
import { CLOCK_SLACK_MS } from "./activities";
import { derivedId, type PreparedRow } from "./imports";
import { workoutSummaryWrites } from "./workouts";

// Importing training's files (T3.26, Phase 3 plan §11.3, feature spec §74):
// what the import job needs of the database for a workout file, an
// activities file and an exercises file, always through the member's own
// scope. A workout file is a set a row; its workouts and their exercises
// are given IDs worked out from the job and the row (`derivedId()`), so
// rows read in different stages land in one workout, and every row is
// written through `upsertNewer()` at `rev` 1, so a stage written twice
// changes nothing. Undo writes an unchanged workout's rows again as deleted
// at `rev` 2, since a workout's rows are never removed.

/** `column IN (the IDs)`, the list passed as one JSON parameter (at most 100 bound). */
function inList(column: SQL | typeof workouts.id, values: Iterable<string>): SQL {
  return sql`${column} IN (SELECT value FROM json_each(${JSON.stringify([...values])}))`;
}

// ---------------------------------------------------------------------------
// The library a workout file's names are matched to.

/** What a workout file's names are matched against (feature spec §74.2). */
export type ExerciseLibrary = {
  /** An exercise by its name's key: the member's own first, then the household's, then the catalog's. */
  readonly byName: ReadonlyMap<string, ExerciseMatch>;
  /** Every exercise the member may name, by reference: what an answer may choose. */
  readonly byRef: ReadonlyMap<string, ExerciseMatch>;
  /** How many exercises the member has made, archived ones counted. */
  readonly ownCount: number;
};

/**
 * The library a member's names are matched to: their own exercises and the
 * household's, then the catalog's, none archived or retired, each with what
 * its sets record for this member (their settings for it first).
 */
export async function exerciseLibrary(scope: Scope): Promise<ExerciseLibrary> {
  const [library, catalog, settings] = await scope.read([
    scope
      .library(exercises, eq(exercises.archived, false))
      .orderBy(asc(exercises.name), asc(exercises.id)),
    scope
      .catalogFields(
        {
          id: catalogExercises.id,
          name: catalogExercises.name,
          records: catalogExercises.records,
          retired: catalogExercises.retired,
        },
        catalogExercises,
      )
      .orderBy(asc(catalogExercises.name), asc(catalogExercises.id)),
    scope.rows(exerciseSettings),
  ]);
  const own = await scope.rows(exercises);
  const recordsFor = new Map(
    settings.flatMap((row) => (row.records ? [[row.exerciseRef, row.records] as const] : [])),
  );
  const byName = new Map<string, ExerciseMatch>();
  const byRef = new Map<string, ExerciseMatch>();
  const add = (ref: string, name: string, records: string) => {
    const match = { ref, name, records: (recordsFor.get(ref) ?? records) as SetRecords };
    byRef.set(ref, match);
    const key = exerciseNameKey(name);
    if (!byName.has(key)) byName.set(key, match);
  };
  const mine = library.filter((row) => row.memberId === scope.profileId);
  const theirs = library.filter((row) => row.memberId !== scope.profileId);
  for (const row of [...mine, ...theirs]) add(exerciseRef("own", row.id), row.name, row.records);
  for (const row of catalog) {
    if (!row.retired) add(exerciseRef("catalog", row.id), row.name, row.records);
  }
  return { byName, byRef, ownCount: own.length };
}

// ---------------------------------------------------------------------------
// A row as it will be written.

type Prepared = { ok: true; row: PreparedRow } | { ok: false; reason: BadReason };
const ok = (row: PreparedRow): Prepared => ({ ok: true, row });
const bad = (reason: BadReason): Prepared => ({ ok: false, reason });

/** What a workout file's rows need besides themselves. */
export type WorkoutTools = {
  readonly jobId: string;
  readonly jobTime: number;
  readonly now: Date;
  /** The member's time zone when the import was made: a workout with no start starts at noon there. */
  readonly timeZone: string;
  /** The exercise a name was answered with, "skip" for "Leave these rows out", or null with no answer. */
  readonly exerciseOf: (name: string) => ExerciseMatch | "skip" | null;
};

/** A workout's columns, as each of its rows carries them. */
export type PreparedWorkout = {
  id: string;
  localDate: string;
  startedAt: string;
  endedAt: string;
  name: string;
  kind: string;
  result: string | null;
  note: string | null;
  durationS: number | null;
};

/** The workout a set row belongs to, by its day, name and start (feature spec §74.1). */
function workoutKeyOf(row: WorkoutSetFileRow): string {
  return `${row.date}\n${row.workout ?? ""}\n${row.startedAt ?? ""}`;
}

/** A workout file's name for a workout it does not name (§74.2, Default): the day's. */
export function workoutNameFor(date: string): string {
  return `Workout ${date}`;
}

/**
 * A set of a workout file as its workout, its exercise in the workout and
 * the set, or why it cannot be imported: the day ahead, the name left out
 * or unanswered, or a set that does not fit what its exercise records. A
 * row with no exercise is a workout with no sets.
 */
export async function prepareWorkoutRow(
  row: WorkoutSetFileRow,
  line: number,
  tools: WorkoutTools,
): Promise<Prepared> {
  if (isAhead(row.date, tools.now)) return bad({ why: "date" });
  const key = workoutKeyOf(row);
  const workoutId = await derivedId(`${tools.jobId}\nworkout\n${key}`, tools.jobTime);
  const startedAt =
    row.startedAt ?? (readMomentCell(`${row.date} 12:00`, "ymd", tools.timeZone) as string);
  if (Date.parse(startedAt) > tools.now.getTime() + CLOCK_SLACK_MS) {
    return bad({ why: "range", field: "started_at" });
  }
  const seconds = row.workoutSeconds;
  const workout: PreparedWorkout = {
    id: workoutId,
    localDate: row.date,
    startedAt,
    // Finished, with a length only where the file gave one (§74.2). A workout
    // must end after it starts for the phone to change it, so one with no
    // length ends a second after it starts, and keeps no length of its own.
    endedAt: new Date(Date.parse(startedAt) + (seconds ?? 1) * 1000).toISOString(),
    name: row.workout ?? workoutNameFor(row.date),
    kind: row.workoutKind ?? "strength",
    result: row.result === null ? null : JSON.stringify(row.result),
    note: row.note,
    durationS: seconds,
  };
  const base = { line, day: row.date, key: row.date };
  if (row.exercise === null) return ok({ ...base, values: { workout, exercise: null, set: null } });
  const target = tools.exerciseOf(row.exercise);
  if (target === "skip") return bad({ why: "leftOut" });
  if (target === null) return bad({ why: "missing", field: "exercise" });
  const set = {
    weightKg: row.weightKg,
    reps: row.reps,
    durationS: row.seconds,
    distanceM: row.distanceM,
  };
  if (setProblem({ ...set, done: true }, target.records) !== null) return bad({ why: "records" });
  const exerciseId = await derivedId(
    `${tools.jobId}\nexercise\n${key}\n${exerciseNameKey(row.exercise)}`,
    tools.jobTime,
  );
  return ok({
    ...base,
    values: {
      workout,
      exercise: {
        id: exerciseId,
        exerciseRef: target.ref,
        name: target.name,
        records: target.records,
        superset: row.superset,
        note: row.exerciseNote,
        // The file's order: an exercise sits where its first set is.
        sort: line,
      },
      set: {
        ...set,
        kind: row.setKind ?? "work",
        effort: row.effort,
        sort: row.set ?? line,
        doneAt: workout.endedAt,
      },
    },
  });
}

/**
 * An activity of an activities file as a typed activity (feature spec
 * §74.1): no track comes this way. Its energy keeps where it came from, an
 * estimate left to be worked out when read; its pair of shoes is the
 * member's of that name, if they have one.
 */
export function prepareActivityRow(
  row: ActivityFileRow,
  line: number,
  tools: { now: Date; shoeOf: (name: string) => string | null },
): Prepared {
  if (isAhead(row.date, tools.now)) return bad({ why: "date" });
  if (Date.parse(row.startedAt) > tools.now.getTime() + CLOCK_SLACK_MS) {
    return bad({ why: "range", field: "started_at" });
  }
  const elapsed = row.elapsedSeconds ?? row.movingSeconds;
  const estimate = row.energySource === null || row.energySource === "estimate";
  return ok({
    line,
    day: row.date,
    key: row.date,
    values: {
      localDate: row.date,
      startedAt: row.startedAt,
      endedAt: new Date(Date.parse(row.startedAt) + elapsed * 1000).toISOString(),
      sport: row.sport,
      name: row.name,
      source: "typed",
      fileAssetId: null,
      trackAssetId: null,
      displayAssetId: null,
      fileSha256: null,
      hasPlaces: false,
      distanceM: row.distanceM,
      movingS: row.movingSeconds,
      elapsedS: elapsed,
      ascentM: row.ascentM,
      descentM: row.descentM,
      avgHr: row.avgHr,
      maxHr: row.maxHr,
      avgCadence: row.avgCadence,
      avgPower: row.avgPower,
      energyKcal: estimate ? null : row.energyKcal,
      energySource: estimate ? "estimate" : row.energySource,
      deviceKcal: row.energySource === "device" ? row.energyKcal : null,
      laps: "[]",
      splits: null,
      zoneSeconds: null,
      weather: null,
      shoeId: row.shoes === null ? null : tools.shoeOf(row.shoes),
      testKind: null,
      note: row.note,
    },
  });
}

/**
 * One of an exercises file's rows as the member's own exercise, private, as
 * imported foods are (feature spec §74.1). `room` says whether the member
 * may make one more.
 */
export function prepareExerciseRow(row: ExerciseFileRow, line: number, room: boolean): Prepared {
  if (!room) return bad({ why: "range", field: "name" });
  return ok({
    line,
    day: "",
    key: "",
    values: {
      name: row.name,
      category: row.category,
      equipment: row.equipment,
      records: row.records,
      primaryMuscles: JSON.stringify(row.primaryMuscles ?? []),
      secondaryMuscles: JSON.stringify(row.secondaryMuscles ?? []),
      instructions: row.instructions ?? "",
      visibility: "private",
      archived: false,
    },
  });
}

// ---------------------------------------------------------------------------
// Writing.

/** An exercise a workout file makes the member's own ("Make my own", §74.2). */
export type NewExercise = { id: string; name: string; records: SetRecords };

/** A made exercise's category and equipment, from what it records (Default). */
function madeKind(records: SetRecords): { category: string; equipment: string } {
  if (records === "distance_time") return { category: "cardio", equipment: "other" };
  if (records === "reps" || records === "weighted_reps") {
    return { category: "strength", equipment: "bodyweight" };
  }
  return { category: "strength", equipment: "other" };
}

/** The writes that make the exercises a workout file asked to be made; made again, nothing. */
export async function newExerciseWrites(
  scope: Scope,
  jobId: string,
  made: readonly NewExercise[],
): Promise<Write[]> {
  if (made.length === 0) return [];
  scope.mustWrite(exercises);
  return scope.insertMany(
    exercises,
    made.map((exercise) => ({
      id: exercise.id,
      name: exercise.name,
      ...madeKind(exercise.records),
      records: exercise.records,
      primaryMuscles: "[]",
      secondaryMuscles: "[]",
      instructions: "",
      // Private, as imported foods are; it can be shared from its editor (§74.2).
      visibility: "private",
      archived: false,
      importJobId: jobId,
    })),
    { onConflict: "id" },
  );
}

type WorkoutValues = {
  workout: PreparedWorkout;
  exercise: {
    id: string;
    exerciseRef: string;
    name: string;
    records: string;
    superset: string | null;
    note: string | null;
    sort: number;
  } | null;
  set: {
    weightKg: number | null;
    reps: number | null;
    durationS: number | null;
    distanceM: number | null;
    kind: string;
    effort: number | null;
    sort: number;
    doneAt: string;
  } | null;
};

/**
 * The writes for a stage's rows of a workout file: each workout and each of
 * its exercises once, then the sets, all at `rev` 1 through `upsertNewer()`,
 * and the summaries of the workouts touched worked out again. A row already
 * written is left as it is, so a stage delivered twice writes once.
 */
export function workoutImportWrites(
  scope: Scope,
  jobId: string,
  rows: readonly (PreparedRow & { id: string })[],
): Write[] {
  scope.mustWrite(workouts);
  const workoutRows = new Map<string, PreparedWorkout>();
  const exerciseRows = new Map<
    string,
    NonNullable<WorkoutValues["exercise"]> & { workoutId: string }
  >();
  const setRows: Record<string, unknown>[] = [];
  for (const row of rows) {
    const values = row.values as unknown as WorkoutValues;
    const workoutId = values.workout.id;
    if (!workoutRows.has(workoutId)) workoutRows.set(workoutId, values.workout);
    if (values.exercise === null || values.set === null) continue;
    if (!exerciseRows.has(values.exercise.id)) {
      exerciseRows.set(values.exercise.id, { ...values.exercise, workoutId });
    }
    setRows.push({
      id: row.id,
      workoutId,
      workoutExerciseId: values.exercise.id,
      exerciseRef: values.exercise.exerciseRef,
      localDate: values.workout.localDate,
      ...values.set,
      rev: 1,
      deletedAt: null,
      importJobId: jobId,
    });
  }
  if (workoutRows.size === 0) return [];
  return [
    ...scope.upsertNewer(
      workouts,
      [...workoutRows.values()].map((w) => ({
        ...w,
        routineId: null,
        rev: 1,
        deletedAt: null,
        importJobId: jobId,
      })),
    ),
    ...scope.upsertNewer(
      workoutExercises,
      [...exerciseRows.values()].map((e) => ({ ...e, rev: 1, deletedAt: null })),
      { parent: "workoutId" },
    ),
    ...scope.upsertNewer(workoutSets, setRows as never, { parent: "workoutId" }),
    workoutSummaryWrites(scope, [...workoutRows.keys()]),
  ];
}

// ---------------------------------------------------------------------------
// What an import wrote, and undoing it.

/** What a training import wrote and has not been undone: rows, exercises made, rows changed since. */
export async function trainingImportedCounts(
  scope: Scope,
  kind: "workouts" | "activities" | "exercises",
  importId: string,
): Promise<{ rows: number; foods: number; edited: number }> {
  if (kind === "activities" || kind === "exercises") {
    const table = kind === "activities" ? activities : exercises;
    // scope.query(): counts, which `rows()` would answer with every row. Held to the profile by `own()`.
    const [all, edited] = await scope.read([
      scope.query([table], (db, own) =>
        db
          .select({ n: count() })
          .from(table)
          .where(and(own(table), eq(table.importJobId, importId))),
      ),
      scope.query([table], (db, own) =>
        db
          .select({ n: count() })
          .from(table)
          .where(and(own(table), eq(table.importJobId, importId), gt(table.version, 1))),
      ),
    ]);
    return { rows: all[0]?.n ?? 0, foods: 0, edited: edited[0]?.n ?? 0 };
  }
  // scope.query(): counts over a workout's three tables, each held to the profile by `own()`:
  // the live sets the import wrote, its live workouts with no live set (a row each in the
  // file), the exercises it made, and its live workouts the member has changed since.
  const [sets, setless, made, changed] = await scope.read([
    scope.query([workoutSets], (db, own) =>
      db
        .select({ n: count() })
        .from(workoutSets)
        .where(
          and(
            own(workoutSets),
            eq(workoutSets.importJobId, importId),
            isNull(workoutSets.deletedAt),
          ),
        ),
    ),
    scope.query([workouts, workoutSets], (db, own) =>
      db
        .select({ n: count() })
        .from(workouts)
        .where(
          and(
            own(workouts),
            eq(workouts.importJobId, importId),
            isNull(workouts.deletedAt),
            sql`NOT EXISTS (SELECT 1 FROM ${workoutSets} WHERE ${workoutSets.workoutId} = ${workouts.id}
              AND ${workoutSets.deletedAt} IS NULL AND ${own(workoutSets)})`,
          ),
        ),
    ),
    scope.query([exercises], (db, own) =>
      db
        .select({ n: count() })
        .from(exercises)
        .where(and(own(exercises), eq(exercises.importJobId, importId))),
    ),
    scope.query([workouts, workoutSets, workoutExercises], (db, own) =>
      db
        .select({ n: count() })
        .from(workouts)
        .where(and(own(workouts), eq(workouts.importJobId, importId), changedWorkout(own))),
    ),
  ]);
  return {
    rows: (sets[0]?.n ?? 0) + (setless[0]?.n ?? 0),
    foods: made[0]?.n ?? 0,
    edited: changed[0]?.n ?? 0,
  };
}

/**
 * A workout the member has changed since it was imported: deleted by them,
 * or with it, an exercise of it or a set of it past `rev` 1.
 */
function changedWorkout(
  own: (table: typeof workouts | typeof workoutSets | typeof workoutExercises) => SQL,
) {
  return sql`(${workouts.rev} > 1 OR ${workouts.deletedAt} IS NOT NULL
    OR EXISTS (SELECT 1 FROM ${workoutSets} WHERE ${workoutSets.workoutId} = ${workouts.id}
      AND ${workoutSets.rev} > 1 AND ${own(workoutSets)})
    OR EXISTS (SELECT 1 FROM ${workoutExercises} WHERE ${workoutExercises.workoutId} = ${workouts.id}
      AND ${workoutExercises.rev} > 1 AND ${own(workoutExercises)}))`;
}

/** Workouts looked at in one undo stage, and sets written as deleted in one, at most. */
const UNDO_WORKOUTS = 20;
const UNDO_SETS = 400;
/** Rows removed in one undo stage for the other files. */
const UNDO_ROWS = 500;

export type UndoPage = { writes: Write[]; rows: number; afterFood: string | null };

/**
 * One stage of undoing a training import (feature spec §74.2): the next
 * workouts it wrote that the member has not changed since, written again
 * as deleted at `rev` 2 through `upsertNewer()`; once none is left, the
 * exercises it made that nothing uses, after `afterFood`. For the other two
 * files, rows unchanged since (version 1), keeping an activity a fitness
 * test or a program names.
 */
export async function undoTrainingWrites(
  scope: Scope,
  kind: "workouts" | "activities" | "exercises",
  importId: string,
  afterFood: string | null,
): Promise<UndoPage> {
  if (kind === "workouts") {
    const page = await undoWorkoutPage(scope, importId);
    if (page !== null) return { ...page, afterFood };
    return await undoMadeExercises(scope, importId, afterFood);
  }
  if (kind === "exercises") return await undoMadeExercises(scope, importId, afterFood);
  scope.mustWrite(activities);
  const page = await scope
    .rows(
      activities,
      eq(activities.importJobId, importId),
      eq(activities.version, 1),
      afterFood === null ? undefined : gt(activities.id, afterFood),
    )
    .orderBy(asc(activities.id))
    .limit(UNDO_ROWS);
  if (page.length === 0) return { writes: [], rows: 0, afterFood };
  const ids = page.map((row) => row.id);
  const [tested, enrolments] = await scope.read([
    scope.rows(fitnessTests, inList(fitnessTests.activityId as unknown as SQL, ids)),
    scope.rows(programEnrolments),
  ]);
  const named = new Set(tested.map((row) => row.activityId));
  // A program's marks are JSON on its enrolment: an activity it names stays.
  const marks = enrolments.map((row) => row.done).join("\n");
  const removing = ids.filter((id) => !named.has(id) && !marks.includes(id));
  return {
    writes:
      removing.length === 0
        ? []
        : [scope.removeMany(activities, removing, eq(activities.version, 1) as SQL)],
    rows: removing.length,
    afterFood: (page.at(-1) as { id: string }).id,
  };
}

/** The next unchanged workouts of an import written as deleted, or null when none is left. */
async function undoWorkoutPage(
  scope: Scope,
  importId: string,
): Promise<{ writes: Write[]; rows: number } | null> {
  scope.mustWrite(workouts);
  // scope.query(): the import's live workouts not changed since, by EXISTS over
  // their exercises and sets, each held to the profile by `own()`.
  const page = await scope.query([workouts, workoutSets, workoutExercises], (db, own) =>
    db
      .select()
      .from(workouts)
      .where(
        and(
          own(workouts),
          eq(workouts.importJobId, importId),
          isNull(workouts.deletedAt),
          sql`NOT ${changedWorkout(own)}`,
        ),
      )
      .orderBy(asc(workouts.id))
      .limit(UNDO_WORKOUTS),
  );
  if (page.length === 0) return null;
  const ids = page.map((row) => row.id);
  const [moves, sets] = await scope.read([
    scope.rows(workoutExercises, inList(workoutExercises.workoutId as unknown as SQL, ids)),
    scope.rows(workoutSets, inList(workoutSets.workoutId as unknown as SQL, ids)),
  ]);
  // As many whole workouts as fit, at least one.
  const taking: typeof page = [];
  let setCount = 0;
  for (const workout of page) {
    const n = sets.filter((s) => s.workoutId === workout.id).length;
    if (taking.length > 0 && setCount + n > UNDO_SETS) break;
    taking.push(workout);
    setCount += n;
  }
  const taken = new Set(taking.map((w) => w.id));
  const now = new Date().toISOString();
  const strip = <T extends { memberId: string; createdAt: string; updatedAt: string }>(row: T) => {
    const { memberId: _m, createdAt: _c, updatedAt: _u, ...rest } = row;
    return rest;
  };
  const liveSets = sets.filter((s) => taken.has(s.workoutId) && s.deletedAt === null);
  const rows =
    liveSets.length + taking.filter((w) => !liveSets.some((s) => s.workoutId === w.id)).length;
  return {
    rows,
    writes: [
      ...scope.upsertNewer(
        workouts,
        taking.map((w) => ({ ...strip(w), rev: w.rev + 1, deletedAt: now })),
      ),
      ...scope.upsertNewer(
        workoutExercises,
        moves
          .filter((m) => taken.has(m.workoutId))
          .map((m) => ({ ...strip(m), rev: m.rev + 1, deletedAt: m.deletedAt ?? now })),
        { parent: "workoutId" },
      ),
      ...scope.upsertNewer(
        workoutSets,
        sets
          .filter((s) => taken.has(s.workoutId))
          .map((s) => ({ ...strip(s), rev: s.rev + 1, deletedAt: s.deletedAt ?? now })),
        { parent: "workoutId" },
      ),
    ],
  };
}

/**
 * Removes the next exercises an import made that the member has not changed
 * since and that nothing uses: no workout not deleted, routine or setting
 * of theirs names it.
 */
async function undoMadeExercises(
  scope: Scope,
  importId: string,
  afterFood: string | null,
): Promise<UndoPage> {
  scope.mustWrite(exercises);
  const page = await scope
    .rows(
      exercises,
      eq(exercises.importJobId, importId),
      eq(exercises.version, 1),
      afterFood === null ? undefined : gt(exercises.id, afterFood),
    )
    .orderBy(asc(exercises.id))
    .limit(UNDO_ROWS);
  if (page.length === 0) return { writes: [], rows: 0, afterFood };
  const refs = page.map((row) => exerciseRef("own", row.id));
  const [used, settings, routineRows] = await scope.read([
    scope
      .rows(
        workoutExercises,
        inList(workoutExercises.exerciseRef as unknown as SQL, refs),
        isNull(workoutExercises.deletedAt),
      )
      .groupBy(workoutExercises.exerciseRef),
    scope.rows(exerciseSettings, inList(exerciseSettings.exerciseRef as unknown as SQL, refs)),
    scope.rows(routines),
  ]);
  const items = routineRows.map((row) => row.items).join("\n");
  const keep = new Set([
    ...used.map((row) => row.exerciseRef),
    ...settings.map((row) => row.exerciseRef),
    ...refs.filter((ref) => items.includes(ref)),
  ]);
  const removing = page.filter((row) => !keep.has(exerciseRef("own", row.id))).map((row) => row.id);
  return {
    writes:
      removing.length === 0
        ? []
        : [scope.removeMany(exercises, removing, eq(exercises.version, 1) as SQL)],
    rows: removing.length,
    afterFood: (page.at(-1) as { id: string }).id,
  };
}

/** Whether a reference names an exercise of the library a member may choose (§74.2). */
export function choosable(library: ExerciseLibrary, ref: string): ExerciseMatch | null {
  if (parseExerciseRef(ref) === null) return null;
  return library.byRef.get(ref) ?? null;
}
