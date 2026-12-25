import {
  type Bests,
  bestsMadeIn,
  bestsOf,
  type ExerciseHistoryResponse,
  type ExerciseRecordsResponse,
  isAhead,
  isNewer,
  type LastSetsResponse,
  LIMITS,
  type LocalDate,
  NO_BESTS,
  type OneRepFormula,
  type PastSetRow,
  type PastWorkout,
  type PutWorkoutRequest,
  type SetKind,
  type SetRecords,
  setProblem,
  type TimedResult,
  trainingSettingsOf,
  type Workout,
  type WorkoutExerciseRow,
  type WorkoutKind,
  type WorkoutSetRow,
  workoutDuration,
} from "@fitnessflare/schema";
import { and, asc, desc, eq, gte, isNull, lte, type SQL, sql } from "drizzle-orm";
import { IdTaken } from "../core/errors";
import { workoutExercises, workoutSets, workouts } from "../core/schema";
import type { Scope } from "../core/scope";
import { getSettings } from "./profile";

// Workouts on the server (T3.7, Phase 3 plan §5, §6 and §7.3; feature spec
// §43, §47, §48 and §53).
//
// A workout's three tables are written only by `putWorkout()`, through the
// scope's `upsertNewer()`: every row carries the phone's `rev`, a row is
// replaced only by a higher one, and deleting is a change (`deleted_at`).
// So the same write twice changes nothing, a late write cannot undo a newer
// one, and no set is written twice, since a set is its ID. Deleted rows are
// kept; nothing here but `getWorkout()` and the write's answer reads them.
//
// Records are worked out when read, from done work and drop sets whose
// set, exercise in the workout and workout are none of them deleted: a
// corrected set corrects them, and nothing is stored that could go stale.

type WorkoutRowStored = typeof workouts.$inferSelect;
type ExerciseRowStored = typeof workoutExercises.$inferSelect;
type SetRowStored = typeof workoutSets.$inferSelect;

/** `column IN (the IDs)`, the list passed as one JSON parameter (CLAUDE.md: at most 100 bound). */
function inList(column: SQL | typeof workoutSets.workoutId, values: Iterable<string>): SQL {
  return sql`${column} IN (SELECT value FROM json_each(${JSON.stringify([...values])}))`;
}

// ---------------------------------------------------------------------------
// Rows to the API's shapes.

function toWorkout(
  row: WorkoutRowStored,
  exercises: readonly ExerciseRowStored[],
  sets: readonly SetRowStored[],
): Workout {
  return {
    workout: {
      id: row.id,
      rev: row.rev,
      deletedAt: row.deletedAt,
      localDate: row.localDate,
      startedAt: row.startedAt,
      endedAt: row.endedAt,
      name: row.name,
      kind: row.kind as WorkoutKind,
      routineId: row.routineId,
      result: row.result === null ? null : (JSON.parse(row.result) as TimedResult),
      note: row.note,
      setsDone: row.setsDone,
      volumeKg: row.volumeKg,
      durationS: row.durationS,
    },
    exercises: [...exercises].sort(bySort).map(toExerciseRow),
    sets: [...sets].sort(bySort).map(toSetRow),
  };
}

const bySort = (a: { sort: number; id: string }, b: { sort: number; id: string }) =>
  a.sort - b.sort || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

function toExerciseRow(row: ExerciseRowStored): WorkoutExerciseRow {
  return {
    id: row.id,
    rev: row.rev,
    deletedAt: row.deletedAt,
    sort: row.sort,
    exerciseRef: row.exerciseRef,
    name: row.name,
    records: row.records as SetRecords,
    superset: row.superset,
    note: row.note,
  };
}

function toSetRow(row: SetRowStored): WorkoutSetRow {
  return {
    id: row.id,
    rev: row.rev,
    deletedAt: row.deletedAt,
    workoutExerciseId: row.workoutExerciseId,
    sort: row.sort,
    kind: row.kind as SetKind,
    weightKg: row.weightKg,
    reps: row.reps,
    durationS: row.durationS,
    distanceM: row.distanceM,
    effort: row.effort,
    doneAt: row.doneAt,
  };
}

// ---------------------------------------------------------------------------
// The one write.

export type PutWorkoutRefusal =
  /** The workout's day is more than a day past the server's UTC date. */
  | "ahead"
  /** More exercises or sets than a workout holds, deleted ones counted. */
  | "too_many"
  /** A set names an exercise that is neither in the body nor in this workout. */
  | "no_exercise"
  /** A set does not fit what its exercise records. */
  | "set_problem";

export type PutWorkoutResult =
  | { workout: Workout }
  | { refused: PutWorkoutRefusal }
  | { idTaken: true };

/**
 * `PUT /workouts/:id` (plan §7.3): the workout and those of its exercises and
 * sets that changed, each whole with its `rev`, in one batch. Each row is
 * kept only where nothing of its ID is stored or the `rev` sent is higher;
 * the sets' copies of their exercise's reference and their workout's day,
 * and the workout's summaries, are worked out again in the same batch.
 * Answers the workout as now stored, deleted rows included.
 *
 * Refused whole, with nothing written: a day ahead; past a workout's caps
 * (its stored rows and the new ones counted together); a set whose
 * exercise is neither sent nor stored in this workout, or that does not fit
 * what its exercise records. An ID already used by anyone else's row, or by
 * one of the member's under another workout, answers `idTaken`, and says
 * nothing about that row.
 */
export async function putWorkout(
  scope: Scope,
  body: PutWorkoutRequest,
  now: Date,
): Promise<PutWorkoutResult> {
  scope.mustWrite(workouts);
  const id = body.workout.id;
  if (isAhead(body.workout.localDate, now)) return { refused: "ahead" };

  const [[storedWorkout], storedExercises, storedSets] = await scope.read([
    scope.rows(workouts, eq(workouts.id, id)),
    scope.rows(workoutExercises, eq(workoutExercises.workoutId, id)),
    scope.rows(workoutSets, eq(workoutSets.workoutId, id)),
  ]);

  // The caps hold every row of the workout, deleted ones too (LIMITS).
  const exerciseIds = new Set([...storedExercises, ...body.exercises].map((row) => row.id));
  const setIds = new Set([...storedSets, ...body.sets].map((row) => row.id));
  if (exerciseIds.size > LIMITS.workoutExercises || setIds.size > LIMITS.workoutSets) {
    return { refused: "too_many" };
  }

  // The workout's exercises as they will be: those stored, with those sent
  // that are newer in their place.
  const exercises = new Map<string, { exerciseRef: string; records: SetRecords }>();
  for (const row of storedExercises) {
    exercises.set(row.id, { exerciseRef: row.exerciseRef, records: row.records as SetRecords });
  }
  const storedRev = new Map(storedExercises.map((row) => [row.id, row.rev]));
  for (const row of body.exercises) {
    if (isNewer(row.rev, storedRev.get(row.id) ?? null)) {
      exercises.set(row.id, { exerciseRef: row.exerciseRef, records: row.records });
    }
  }
  const localDate =
    storedWorkout && !isNewer(body.workout.rev, storedWorkout.rev)
      ? storedWorkout.localDate
      : body.workout.localDate;

  const setRev = new Map(storedSets.map((row) => [row.id, row.rev]));
  for (const set of body.sets) {
    const exercise = exercises.get(set.workoutExerciseId);
    if (exercise === undefined) return { refused: "no_exercise" };
    // A set whose exercise was sent was checked with the body; one whose
    // exercise is stored is checked here, against the one stored.
    if (set.deletedAt !== null || !isNewer(set.rev, setRev.get(set.id) ?? null)) continue;
    if (setProblem({ ...set, done: set.doneAt !== null }, exercise.records) !== null) {
      return { refused: "set_problem" };
    }
  }

  const w = body.workout;
  const writes = [
    ...scope.upsertNewer(workouts, [
      {
        id,
        localDate: w.localDate,
        startedAt: w.startedAt,
        endedAt: w.endedAt,
        name: w.name,
        kind: w.kind,
        routineId: w.routineId,
        result: w.result === null ? null : JSON.stringify(w.result),
        note: w.note,
        durationS: workoutDuration(w.startedAt, w.endedAt),
        rev: w.rev,
        deletedAt: w.deletedAt,
      },
    ]),
    ...scope.upsertNewer(
      workoutExercises,
      body.exercises.map((row) => ({
        id: row.id,
        workoutId: id,
        sort: row.sort,
        exerciseRef: row.exerciseRef,
        name: row.name,
        records: row.records,
        superset: row.superset,
        note: row.note,
        rev: row.rev,
        deletedAt: row.deletedAt,
      })),
      { parent: "workoutId" },
    ),
    ...scope.upsertNewer(
      workoutSets,
      body.sets.map((row) => ({
        id: row.id,
        workoutId: id,
        workoutExerciseId: row.workoutExerciseId,
        // Copies, set again below from the rows as stored.
        exerciseRef: exercises.get(row.workoutExerciseId)?.exerciseRef ?? "",
        localDate,
        sort: row.sort,
        kind: row.kind,
        weightKg: row.weightKg,
        reps: row.reps,
        durationS: row.durationS,
        distanceM: row.distanceM,
        effort: row.effort,
        doneAt: row.doneAt,
        rev: row.rev,
        deletedAt: row.deletedAt,
      })),
      { parent: "workoutId" },
    ),
    keepSetCopies(scope, id),
    workOutSummaries(scope, id),
  ] as const;

  try {
    await scope.write(writes as unknown as Parameters<Scope["write"]>[0]);
  } catch (error) {
    if (error instanceof IdTaken) return { idTaken: true };
    throw error;
  }
  const workout = await getWorkout(scope, id);
  // The batch either wrote the workout or found it the member's own.
  if (workout === null) throw new Error("A workout just written could not be read");
  return { workout };
}

/**
 * Each set of the workout takes its exercise's reference and its workout's
 * day as now stored, so an exercise's history is read from the sets' own
 * index. scope.derive(): an UPDATE whose values are subqueries of two other
 * tables, each held to the profile by `own()`.
 */
function keepSetCopies(scope: Scope, workoutId: string) {
  return scope.derive(
    workoutSets,
    eq(workoutSets.workoutId, workoutId),
    [workoutExercises, workouts],
    (own) => ({
      exerciseRef: sql`COALESCE((SELECT ${workoutExercises.exerciseRef} FROM ${workoutExercises}
        WHERE ${workoutExercises.id} = ${workoutSets.workoutExerciseId} AND ${own(workoutExercises)}),
        ${workoutSets.exerciseRef})`,
      localDate: sql`COALESCE((SELECT ${workouts.localDate} FROM ${workouts}
        WHERE ${workouts.id} = ${workoutSets.workoutId} AND ${own(workouts)}),
        ${workoutSets.localDate})`,
    }),
  );
}

/** The sets that count (`counts()` in `strength.ts`), joined to their live exercise, as SQL. */
const COUNTED = sql`${workoutSets.deletedAt} IS NULL AND ${workoutSets.doneAt} IS NOT NULL
  AND ${workoutSets.kind} <> 'warmup' AND ${workoutExercises.deletedAt} IS NULL`;

/**
 * The workout's sets done and volume, as `workoutSummary()` in `strength.ts`
 * works them out: done work and drop sets, none deleted, whose exercise in
 * the workout is not deleted; weight times reps, weight added counting and
 * an assisted set nothing. scope.derive(): aggregates over two other
 * tables, each held to the profile by `own()`.
 */
function workOutSummaries(scope: Scope, workoutId: string) {
  return summariesWhere(scope, eq(workouts.id, workoutId));
}

/**
 * The summaries of several workouts worked out again, for an import's
 * stage (T3.26), which writes the sets of many workouts in one batch.
 */
export function workoutSummaryWrites(scope: Scope, workoutIds: readonly string[]) {
  return summariesWhere(scope, inList(workouts.id as unknown as SQL, workoutIds));
}

function summariesWhere(scope: Scope, where: SQL) {
  return scope.derive(workouts, where, [workoutSets, workoutExercises], (own) => {
    const from = sql`FROM ${workoutSets} JOIN ${workoutExercises}
      ON ${workoutExercises.id} = ${workoutSets.workoutExerciseId} AND ${own(workoutExercises)}
      WHERE ${own(workoutSets)} AND ${workoutSets.workoutId} = ${workouts.id} AND ${COUNTED}`;
    return {
      setsDone: sql`(SELECT count(*) ${from})`,
      volumeKg: sql`(SELECT COALESCE(SUM(CASE
          WHEN ${workoutExercises.records} IN ('weight_reps', 'weighted_reps')
            AND ${workoutSets.weightKg} IS NOT NULL AND ${workoutSets.reps} IS NOT NULL
          THEN MAX(0, ${workoutSets.weightKg}) * ${workoutSets.reps} ELSE 0 END), 0) ${from})`,
    };
  });
}

// ---------------------------------------------------------------------------
// Reading workouts.

/** A workout of the member's, whole: every row, deleted ones too. Null for one they do not have. */
export async function getWorkout(scope: Scope, id: string): Promise<Workout | null> {
  const [[row], exercises, sets] = await scope.read([
    scope.rows(workouts, eq(workouts.id, id)),
    scope.rows(workoutExercises, eq(workoutExercises.workoutId, id)),
    scope.rows(workoutSets, eq(workoutSets.workoutId, id)),
  ]);
  return row ? toWorkout(row, exercises, sets) : null;
}

/**
 * The member's workouts of a range of days, the latest started first, each
 * whole and with nothing deleted in it: no deleted workout, exercise or set,
 * and no set of a deleted exercise.
 */
export async function listWorkouts(
  scope: Scope,
  from: LocalDate,
  to: LocalDate,
): Promise<Workout[]> {
  const rows = await scope
    .rows(
      workouts,
      gte(workouts.localDate, from),
      lte(workouts.localDate, to),
      isNull(workouts.deletedAt),
    )
    .orderBy(desc(workouts.startedAt), desc(workouts.id));
  if (rows.length === 0) return [];
  const ids = rows.map((row) => row.id);
  const [exercises, sets] = await scope.read([
    scope.rows(
      workoutExercises,
      inList(sql`${workoutExercises.workoutId}`, ids),
      isNull(workoutExercises.deletedAt),
    ),
    scope.rows(workoutSets, inList(workoutSets.workoutId, ids), isNull(workoutSets.deletedAt)),
  ]);
  const live = new Set(exercises.map((row) => row.id));
  return rows.map((row) =>
    toWorkout(
      row,
      exercises.filter((exercise) => exercise.workoutId === row.id),
      sets.filter((set) => set.workoutId === row.id && live.has(set.workoutExerciseId)),
    ),
  );
}

/** A done set of an exercise as the history reads it, with its workout. */
type DoneSet = PastSetRow & {
  workoutId: string;
  exerciseRef: string;
  localDate: string;
  startedAt: string;
  endedAt: string | null;
  workoutName: string;
  workoutKind: string;
};

/**
 * The done sets of some exercises, none deleted and in no deleted exercise
 * or workout, the latest workout first, each workout's in order.
 * scope.query(): a join of the three tables, each held to the profile by
 * `own()`, which `rows()` cannot express.
 */
async function doneSets(
  scope: Scope,
  refs: readonly string[],
  where: { before?: string; workoutIds?: readonly string[]; finished?: boolean } = {},
): Promise<DoneSet[]> {
  const rows = await scope.query([workoutSets, workoutExercises, workouts], (db, own) =>
    db
      .select({
        id: workoutSets.id,
        workoutExerciseId: workoutSets.workoutExerciseId,
        sort: workoutSets.sort,
        kind: workoutSets.kind,
        weightKg: workoutSets.weightKg,
        reps: workoutSets.reps,
        durationS: workoutSets.durationS,
        distanceM: workoutSets.distanceM,
        effort: workoutSets.effort,
        doneAt: workoutSets.doneAt,
        records: workoutExercises.records,
        exerciseRef: workoutSets.exerciseRef,
        workoutId: workoutSets.workoutId,
        localDate: workouts.localDate,
        startedAt: workouts.startedAt,
        endedAt: workouts.endedAt,
        workoutName: workouts.name,
        workoutKind: workouts.kind,
      })
      .from(workoutSets)
      .innerJoin(
        workoutExercises,
        and(eq(workoutExercises.id, workoutSets.workoutExerciseId), own(workoutExercises)),
      )
      .innerJoin(workouts, and(eq(workouts.id, workoutSets.workoutId), own(workouts)))
      .where(
        and(
          own(workoutSets),
          inList(sql`${workoutSets.exerciseRef}`, refs),
          isNull(workoutSets.deletedAt),
          sql`${workoutSets.doneAt} IS NOT NULL`,
          isNull(workoutExercises.deletedAt),
          isNull(workouts.deletedAt),
          where.before === undefined ? undefined : sql`${workouts.startedAt} < ${where.before}`,
          where.workoutIds === undefined
            ? undefined
            : inList(workoutSets.workoutId, where.workoutIds),
          where.finished ? sql`${workouts.endedAt} IS NOT NULL` : undefined,
        ),
      )
      .orderBy(
        desc(workouts.startedAt),
        desc(workouts.id),
        asc(workoutExercises.sort),
        asc(workoutExercises.id),
        asc(workoutSets.sort),
        asc(workoutSets.id),
      ),
  );
  return rows.map((row) => ({
    ...row,
    kind: row.kind as SetKind,
    records: row.records as SetRecords,
    doneAt: row.doneAt as string,
  }));
}

/**
 * The workouts of the member's with a done set of an exercise, the latest
 * started first, `limit` of them, before a moment. scope.query(): an
 * EXISTS over the sets and their exercises, each held to the profile by
 * `own()`.
 */
async function workoutsWith(
  scope: Scope,
  ref: string,
  before: string | undefined,
  limit: number,
): Promise<string[]> {
  const rows = await scope.query([workouts, workoutSets, workoutExercises], (db, own) =>
    db
      .select({ id: workouts.id })
      .from(workouts)
      .where(
        and(
          own(workouts),
          isNull(workouts.deletedAt),
          before === undefined ? undefined : sql`${workouts.startedAt} < ${before}`,
          sql`EXISTS (SELECT 1 FROM ${workoutSets} JOIN ${workoutExercises}
            ON ${workoutExercises.id} = ${workoutSets.workoutExerciseId} AND ${own(workoutExercises)}
            WHERE ${own(workoutSets)} AND ${workoutSets.workoutId} = ${workouts.id}
              AND ${workoutSets.exerciseRef} = ${ref} AND ${workoutSets.deletedAt} IS NULL
              AND ${workoutSets.doneAt} IS NOT NULL AND ${workoutExercises.deletedAt} IS NULL)`,
        ),
      )
      .orderBy(desc(workouts.startedAt), desc(workouts.id))
      .limit(limit),
  );
  return rows.map((row) => row.id);
}

/** Done sets grouped by workout, in the order given. */
function pastWorkouts(sets: readonly DoneSet[]): PastWorkout[] {
  const grouped = new Map<string, PastWorkout>();
  for (const set of sets) {
    let workout = grouped.get(set.workoutId);
    if (!workout) {
      workout = {
        workoutId: set.workoutId,
        localDate: set.localDate,
        startedAt: set.startedAt,
        endedAt: set.endedAt,
        name: set.workoutName,
        kind: set.workoutKind as WorkoutKind,
        sets: [],
      };
      grouped.set(set.workoutId, workout);
    }
    workout.sets.push({
      id: set.id,
      workoutExerciseId: set.workoutExerciseId,
      sort: set.sort,
      kind: set.kind,
      weightKg: set.weightKg,
      reps: set.reps,
      durationS: set.durationS,
      distanceM: set.distanceM,
      effort: set.effort,
      doneAt: set.doneAt,
      records: set.records,
    });
  }
  return [...grouped.values()];
}

/**
 * An exercise's history (feature spec §41.2): the member's workouts with a
 * done set of it, the latest first, a page at a time.
 */
export async function exerciseHistory(
  scope: Scope,
  ref: string,
  before: string | undefined,
): Promise<ExerciseHistoryResponse> {
  const ids = await workoutsWith(scope, ref, before, LIMITS.historyWorkouts + 1);
  const page = ids.slice(0, LIMITS.historyWorkouts);
  const workoutsOf =
    page.length === 0 ? [] : pastWorkouts(await doneSets(scope, [ref], { workoutIds: page }));
  const last = workoutsOf.at(-1);
  return {
    ref,
    workouts: workoutsOf,
    next: ids.length > LIMITS.historyWorkouts && last ? last.startedAt : null,
  };
}

/**
 * The kind an exercise's records are read as: what it recorded the last
 * time it was in a workout (the sets come latest first), and those sets
 * alone, oldest first.
 */
function setsForRecords(sets: readonly DoneSet[]): { records: SetRecords | null; sets: DoneSet[] } {
  const records = sets[0]?.records ?? null;
  return { records, sets: sets.filter((set) => set.records === records).reverse() };
}

async function formulaOf(scope: Scope): Promise<OneRepFormula> {
  return trainingSettingsOf((await getSettings(scope)).settings).oneRepFormula;
}

/**
 * An exercise's records (feature spec §47), worked out from its done sets
 * now, each with the workout it was first made in.
 */
export async function exerciseRecords(scope: Scope, ref: string): Promise<ExerciseRecordsResponse> {
  const [formula, all] = await Promise.all([formulaOf(scope), doneSets(scope, [ref])]);
  const { records, sets } = setsForRecords(all);
  const bests: Bests = records === null ? NO_BESTS : bestsOf(sets, records, formula);
  return {
    ref,
    records,
    formula,
    bests,
    madeIn: bestsMadeIn(records === null ? [] : sets, records ?? "weight_reps", formula, bests),
  };
}

/**
 * For each of a workout's exercises: its latest finished workouts, with
 * their done sets, and its bests over the finished workouts, which are what
 * the phone is given when a workout is opened (plan §6.2: "Last time", the
 * suggestions and a record marked as a set is ticked). A workout still open
 * is in neither, so the one being logged is never its own last time.
 */
export async function lastSets(scope: Scope, refs: readonly string[]): Promise<LastSetsResponse> {
  const [formula, all] = await Promise.all([
    formulaOf(scope),
    doneSets(scope, refs, { finished: true }),
  ]);
  return {
    formula,
    exercises: refs.map((ref) => {
      const ofRef = all.filter((set) => set.exerciseRef === ref);
      const { records, sets } = setsForRecords(ofRef);
      return {
        ref,
        records,
        workouts: pastWorkouts(ofRef).slice(0, LIMITS.lastWorkouts),
        bests: records === null ? NO_BESTS : bestsOf(sets, records, formula),
      };
    }),
  };
}

// ---------------------------------------------------------------------------
// For the permission matrix alone: no route reaches these. A workout's rows
// are deleted by a change, never removed, so a late write cannot bring them
// back (plan §7.3); a member's are removed with the member.

/** A row of the workouts table by its ID, as stored. */
export async function getWorkoutRow(scope: Scope, id: string): Promise<{ id: string } | null> {
  return (await scope.rows(workouts, eq(workouts.id, id)).get()) ?? null;
}

export async function listWorkoutRows(scope: Scope): Promise<{ id: string }[]> {
  return await scope.rows(workouts);
}

export async function getWorkoutExerciseRow(scope: Scope, id: string) {
  return (await scope.rows(workoutExercises, eq(workoutExercises.id, id)).get()) ?? null;
}

export async function listWorkoutExerciseRows(scope: Scope): Promise<{ id: string }[]> {
  return await scope.rows(workoutExercises);
}

export async function getWorkoutSetRow(scope: Scope, id: string) {
  return (await scope.rows(workoutSets, eq(workoutSets.id, id)).get()) ?? null;
}

export async function listWorkoutSetRows(scope: Scope): Promise<{ id: string }[]> {
  return await scope.rows(workoutSets);
}

/** Removes a workout outright, and with it its exercises and sets (the foreign keys cascade). */
export async function removeWorkout(scope: Scope, id: string): Promise<void> {
  scope.mustWrite(workouts);
  await scope.write([scope.remove(workouts, id)]);
}

export async function removeWorkoutExercise(scope: Scope, id: string): Promise<void> {
  scope.mustWrite(workoutExercises);
  await scope.write([scope.remove(workoutExercises, id)]);
}

export async function removeWorkoutSet(scope: Scope, id: string): Promise<void> {
  scope.mustWrite(workoutSets);
  await scope.write([scope.remove(workoutSets, id)]);
}
