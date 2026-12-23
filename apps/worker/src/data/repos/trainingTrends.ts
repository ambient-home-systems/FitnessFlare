import {
  activityEnergy,
  bestsOf,
  type DistanceTrendResponse,
  type DistanceTrendRow,
  EnergySource,
  LIMITS,
  type Muscle,
  MuscleList,
  parseExerciseRef,
  type SetKind,
  type SetRecords,
  SPORTS,
  Sport,
  type StrengthTrendDay,
  type StrengthTrendExercise,
  type StrengthTrendResponse,
  TimedResult,
  type TrainingTrendDay,
  type TransferRow,
  trainingSettingsOf,
  type WorkoutKind,
  type ZoneTrendDay,
} from "@fitnessflare/schema";
import { and, asc, eq, gte, isNotNull, isNull, lte, type SQL, sql } from "drizzle-orm";
import type { SQLiteColumn } from "drizzle-orm/sqlite-core";
import {
  activities,
  catalogExercises,
  exercises,
  shoes,
  workoutExercises,
  workoutSets,
  workouts,
} from "../core/schema";
import type { Scope } from "../core/scope";
import { weightsFor } from "./activities";
import { getSettings } from "./profile";

// Training in Trends on the server (T3.19; Phase 3 plan §11.1, feature spec
// §72): four sections, each a range in and a row a day out (a row an
// activity for Distance), and the two files of this app's own format their
// downloads save. As Phase 2's sections (`trends.ts`), the sums are worked out
// in SQL with `scope.query()`: each use says why, keeps every table it names
// to the profile with `own()`, and has its matrix case in
// `test/trends/training.test.ts`. The phone groups the days into weeks.
//
// What counts, everywhere here: a workout that is finished and not deleted;
// a set that is done, not deleted, of an exercise not deleted in such a
// workout; for Strength's work sets, only work and drop sets (§47). Nothing
// deleted is read, nor anything of a workout still open.

const between = (column: SQLiteColumn, from: string, to: string) =>
  and(gte(column, from), lte(column, to));

/** `column IN (the values)`, the list passed as one JSON parameter (at most 100 bound). */
function inList(column: SQLiteColumn, values: Iterable<string>): SQL {
  return sql`${column} IN (SELECT value FROM json_each(${JSON.stringify([...values])}))`;
}

/** A workout that counts: finished and not deleted. */
const finished = () => and(isNull(workouts.deletedAt), isNotNull(workouts.endedAt));

/** A set that counts for Strength: done, not deleted, a work or drop set (§47). */
const workSet = () =>
  and(
    isNull(workoutSets.deletedAt),
    isNotNull(workoutSets.doneAt),
    inList(workoutSets.kind, ["work", "drop"]),
  );

/** What a set records that carries a weight lifted with reps: Strength's picker offers these alone. */
const LIFTED: readonly SetRecords[] = ["weight_reps", "weighted_reps"];

// ---------------------------------------------------------------------------
// Training days.

/**
 * Each day with a finished workout or an activity: how many of each and
 * their minutes, a workout's length and an activity's moving time. Two
 * aggregates by day, which `rows()` cannot give, each kept to the profile by
 * `own()`.
 */
export async function trainingDaysTrend(
  scope: Scope,
  from: string,
  to: string,
): Promise<TrainingTrendDay[]> {
  const [lifted, moved] = await scope.read([
    scope.query([workouts], (db, own) =>
      db
        .select({
          date: workouts.localDate,
          count: sql<number>`count(*)`,
          seconds: sql<number>`total(${workouts.durationS})`,
        })
        .from(workouts)
        .where(and(own(workouts), finished(), between(workouts.localDate, from, to)))
        .groupBy(workouts.localDate),
    ),
    scope.query([activities], (db, own) =>
      db
        .select({
          date: activities.localDate,
          count: sql<number>`count(*)`,
          seconds: sql<number>`total(${activities.movingS})`,
        })
        .from(activities)
        .where(and(own(activities), between(activities.localDate, from, to)))
        .groupBy(activities.localDate),
    ),
  ]);
  const days = new Map<string, TrainingTrendDay>();
  const dayOf = (date: string) => {
    const held = days.get(date) ?? { date, workouts: 0, activities: 0, minutes: 0 };
    days.set(date, held);
    return held;
  };
  for (const row of lifted) {
    const day = dayOf(row.date);
    day.workouts = row.count;
    day.minutes += row.seconds / 60;
  }
  for (const row of moved) {
    const day = dayOf(row.date);
    day.activities = row.count;
    day.minutes += row.seconds / 60;
  }
  return [...days.values()].sort((a, b) => a.date.localeCompare(b.date));
}

// ---------------------------------------------------------------------------
// Strength.

/** The primary muscles of each exercise named, as the member can read it: the catalog's, or the household library's. */
async function primaryMuscles(
  scope: Scope,
  refs: Iterable<string>,
): Promise<Map<string, Muscle[]>> {
  const catalogIds: string[] = [];
  const ownIds: string[] = [];
  for (const ref of refs) {
    const parts = parseExerciseRef(ref);
    if (parts?.kind === "catalog") catalogIds.push(parts.id);
    else if (parts?.kind === "own") ownIds.push(parts.id);
  }
  const [fromCatalog, fromLibrary] = await Promise.all([
    catalogIds.length === 0
      ? []
      : scope
          .catalogFields(
            { id: catalogExercises.id, muscles: catalogExercises.primaryMuscles },
            catalogExercises,
          )
          .where(inList(catalogExercises.id, catalogIds)),
    ownIds.length === 0 ? [] : scope.library(exercises, inList(exercises.id, ownIds)),
  ]);
  const read = (text: string): Muscle[] => {
    const parsed = MuscleList.safeParse(JSON.parse(text));
    return parsed.success ? parsed.data : [];
  };
  const muscles = new Map<string, Muscle[]>();
  for (const row of fromCatalog) muscles.set(`catalog:${row.id}`, read(row.muscles));
  for (const row of fromLibrary) muscles.set(`own:${row.id}`, read(row.primaryMuscles));
  return muscles;
}

/**
 * Strength (§72): a row a day with a finished workout that lifted (one of
 * the strength kind, or any with a work set), its workouts, work sets and
 * volume as the workouts' own summaries count them; work sets a muscle; and
 * for the picked exercise, its best estimated maximum and heaviest set on
 * each day it was done.
 */
export async function strengthTrend(
  scope: Scope,
  from: string,
  to: string,
  asked: string | undefined,
): Promise<StrengthTrendResponse> {
  const [days, byExercise, settings] = await Promise.all([
    // A day's workouts and their summaries: an aggregate, kept to the
    // profile by `own()`. `sets_done` and `volume_kg` are the workout's own,
    // worked out by the write that stored its sets (T3.7).
    scope.query([workouts], (db, own) =>
      db
        .select({
          date: workouts.localDate,
          count: sql<number>`count(*)`,
          workSets: sql<number>`total(${workouts.setsDone})`,
          volumeKg: sql<number>`total(${workouts.volumeKg})`,
        })
        .from(workouts)
        .where(
          and(
            own(workouts),
            finished(),
            between(workouts.localDate, from, to),
            sql`(${workouts.kind} = 'strength' OR ${workouts.setsDone} > 0)`,
          ),
        )
        .groupBy(workouts.localDate)
        .orderBy(asc(workouts.localDate)),
    ),
    // Work sets by day and exercise, with the name and what it recorded in
    // the latest workout of the day that had it: an aggregate over a join of
    // the three tables, each held to the profile by `own()`. With exactly
    // one max(), SQLite takes the bare columns from the row that holds it.
    scope.query([workoutSets, workoutExercises, workouts], (db, own) =>
      db
        .select({
          date: workoutSets.localDate,
          ref: workoutSets.exerciseRef,
          sets: sql<number>`count(*)`,
          latest: sql<string>`max(${workouts.startedAt})`,
          name: workoutExercises.name,
          records: workoutExercises.records,
        })
        .from(workoutSets)
        .innerJoin(
          workoutExercises,
          and(
            eq(workoutExercises.id, workoutSets.workoutExerciseId),
            own(workoutExercises),
            isNull(workoutExercises.deletedAt),
          ),
        )
        .innerJoin(workouts, and(eq(workouts.id, workoutSets.workoutId), own(workouts), finished()))
        .where(and(own(workoutSets), workSet(), between(workoutSets.localDate, from, to)))
        .groupBy(workoutSets.localDate, workoutSets.exerciseRef),
    ),
    getSettings(scope),
  ]);

  // Each exercise's work sets in the range, and its name and kind as last done.
  const totals = new Map<
    string,
    { sets: number; latest: string; name: string; records: SetRecords }
  >();
  for (const row of byExercise) {
    const held = totals.get(row.ref);
    const records = row.records as SetRecords;
    if (!held) totals.set(row.ref, { sets: row.sets, latest: row.latest, name: row.name, records });
    else {
      held.sets += row.sets;
      if (row.latest > held.latest)
        Object.assign(held, { latest: row.latest, name: row.name, records });
    }
  }
  const offered: StrengthTrendExercise[] = [...totals.entries()]
    .filter(([, total]) => LIFTED.includes(total.records))
    .sort(([, a], [, b]) => b.sets - a.sets || a.name.localeCompare(b.name))
    .map(([ref, total]) => ({ ref, name: total.name }));
  const picked =
    asked !== undefined && offered.some((e) => e.ref === asked) ? asked : (offered[0]?.ref ?? null);

  const [muscles, bests] = await Promise.all([
    primaryMuscles(scope, totals.keys()),
    picked === null
      ? new Map<string, StrengthTrendDay["best"]>()
      : bestsByDay(
          scope,
          from,
          to,
          picked,
          (totals.get(picked) as { records: SetRecords }).records,
          trainingSettingsOf(settings.settings).oneRepFormula,
        ),
  ]);

  const muscleSets = new Map<string, Partial<Record<Muscle, number>>>();
  for (const row of byExercise) {
    const day = muscleSets.get(row.date) ?? {};
    muscleSets.set(row.date, day);
    for (const muscle of muscles.get(row.ref) ?? []) day[muscle] = (day[muscle] ?? 0) + row.sets;
  }
  return {
    exercises: offered,
    exercise: picked,
    days: days.map((day) => ({
      date: day.date,
      workouts: day.count,
      workSets: day.workSets,
      volumeKg: day.volumeKg,
      muscles: muscleSets.get(day.date) ?? {},
      best: bests.get(day.date) ?? null,
    })),
  };
}

/**
 * The picked exercise's best estimated maximum and heaviest set on each day
 * of the range it was done, from its work sets that recorded what it
 * recorded last, with the member's formula (as its records are, §47).
 * scope.query(): a join of the three tables, each held to the profile by
 * `own()`, which `rows()` cannot express.
 */
async function bestsByDay(
  scope: Scope,
  from: string,
  to: string,
  ref: string,
  records: SetRecords,
  formula: Parameters<typeof bestsOf>[2],
): Promise<Map<string, StrengthTrendDay["best"]>> {
  const sets = await scope.query([workoutSets, workoutExercises, workouts], (db, own) =>
    db
      .select({
        date: workoutSets.localDate,
        workoutId: workoutSets.workoutId,
        kind: workoutSets.kind,
        weightKg: workoutSets.weightKg,
        reps: workoutSets.reps,
        durationS: workoutSets.durationS,
        distanceM: workoutSets.distanceM,
        effort: workoutSets.effort,
        doneAt: workoutSets.doneAt,
      })
      .from(workoutSets)
      .innerJoin(
        workoutExercises,
        and(
          eq(workoutExercises.id, workoutSets.workoutExerciseId),
          own(workoutExercises),
          isNull(workoutExercises.deletedAt),
          eq(workoutExercises.records, records),
        ),
      )
      .innerJoin(workouts, and(eq(workouts.id, workoutSets.workoutId), own(workouts), finished()))
      .where(
        and(
          own(workoutSets),
          workSet(),
          eq(workoutSets.exerciseRef, ref),
          between(workoutSets.localDate, from, to),
        ),
      ),
  );
  const byDay = new Map<string, typeof sets>();
  for (const set of sets) {
    const day = byDay.get(set.date) ?? [];
    byDay.set(set.date, day);
    day.push(set);
  }
  const out = new Map<string, StrengthTrendDay["best"]>();
  for (const [date, day] of byDay) {
    const bests = bestsOf(
      day.map((set) => ({ ...set, kind: set.kind as SetKind })),
      records,
      formula,
    );
    if (bests.oneRepKg !== null || bests.heaviestKg !== null) {
      out.set(date, { oneRepKg: bests.oneRepKg, heaviestKg: bests.heaviestKg });
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Distance.

/** The sport Distance opens on with none asked (§72, Default): Running, or the one with the most activities. */
function openingSport(counts: { sport: Sport; count: number }[]): Sport | null {
  if (counts.some((c) => c.sport === "run")) return "run";
  const most = [...counts].sort(
    (a, b) => b.count - a.count || SPORTS.indexOf(a.sport) - SPORTS.indexOf(b.sport),
  )[0];
  return most?.sport ?? null;
}

/**
 * Distance (§72): the sports with an activity with a distance in the range,
 * and the activities of the one read, each with its distance, moving time
 * and average heart rate. An activity typed with no distance is in none of
 * it: it has nothing to add to a distance or a pace.
 */
export async function distanceTrend(
  scope: Scope,
  from: string,
  to: string,
  asked: Sport | undefined,
): Promise<DistanceTrendResponse> {
  // Activities a sport: an aggregate, kept to the profile by `own()`.
  const counted = await scope.query([activities], (db, own) =>
    db
      .select({ sport: activities.sport, count: sql<number>`count(*)` })
      .from(activities)
      .where(
        and(
          own(activities),
          isNotNull(activities.distanceM),
          between(activities.localDate, from, to),
        ),
      )
      .groupBy(activities.sport),
  );
  const counts = counted.flatMap((row) => {
    const sport = Sport.safeParse(row.sport);
    return sport.success ? [{ sport: sport.data, count: row.count }] : [];
  });
  const sports = SPORTS.filter((sport) => counts.some((c) => c.sport === sport));
  const sport = asked !== undefined && sports.includes(asked) ? asked : openingSport(counts);
  if (sport === null) return { sports, sport, rows: [] };
  const rows = await scope
    .rows(
      activities,
      eq(activities.sport, sport),
      isNotNull(activities.distanceM),
      between(activities.localDate, from, to),
    )
    .orderBy(asc(activities.startedAt), asc(activities.id));
  return {
    sports,
    sport,
    rows: rows.map(
      (row): DistanceTrendRow => ({
        id: row.id,
        date: row.localDate,
        startedAt: row.startedAt,
        name: row.name,
        metres: row.distanceM as number,
        seconds: row.movingS,
        avgHr: row.avgHr,
      }),
    ),
  };
}

// ---------------------------------------------------------------------------
// Heart-rate zones.

/**
 * Each day's time in zones 1 to 5 and below zone 1, summed over its
 * activities as each kept its zones (§67.3), on days where one has any. An
 * aggregate over the JSON the activity keeps, kept to the profile by `own()`.
 */
export async function zonesTrend(scope: Scope, from: string, to: string): Promise<ZoneTrendDay[]> {
  const zone = (path: string) =>
    sql<number>`total(json_extract(${activities.zoneSeconds}, ${path}))`;
  const rows = await scope.query([activities], (db, own) =>
    db
      .select({
        date: activities.localDate,
        z1: zone("$.zones[0]"),
        z2: zone("$.zones[1]"),
        z3: zone("$.zones[2]"),
        z4: zone("$.zones[3]"),
        z5: zone("$.zones[4]"),
        below: zone("$.below"),
      })
      .from(activities)
      .where(
        and(
          own(activities),
          isNotNull(activities.zoneSeconds),
          between(activities.localDate, from, to),
        ),
      )
      .groupBy(activities.localDate)
      .orderBy(asc(activities.localDate)),
  );
  return rows.map((row) => ({
    date: row.date,
    seconds: [row.z1, row.z2, row.z3, row.z4, row.z5],
    below: row.below,
  }));
}

// ---------------------------------------------------------------------------
// The downloads: training's two files of this app's own format (T3.16).

/** Workouts read a page at a time: at most 400 sets each, so a page holds at most 20,000 rows. */
const WORKOUT_PAGE = 50;

/**
 * The `workouts` file for a range: a row a set, for each finished workout
 * not deleted, in order of its day and start, its exercises and sets in
 * their order; done sets alone, none deleted nor of a deleted exercise. A
 * workout with no such set, as a logged timer is, is one row naming it.
 *
 * `exercise_id` keeps a catalog exercise's reference, which names the same
 * exercise wherever the file is read. A member's own exercise is named only
 * when `linkOwn` is set, for a file that travels with the `exercises` file
 * (T3.26); alone, as a Trends download is, it has nothing to name.
 */
export async function* workoutFileRows(
  scope: Scope,
  from: string,
  to: string,
  linkOwn = false,
): AsyncGenerator<TransferRow<"workouts">> {
  let after: { localDate: string; startedAt: string; id: string } | null = null;
  for (;;) {
    const page: (typeof workouts.$inferSelect)[] = await scope
      .rows(
        workouts,
        finished(),
        between(workouts.localDate, from, to),
        after === null
          ? undefined
          : sql`(${workouts.localDate}, ${workouts.startedAt}, ${workouts.id}) > (${after.localDate}, ${after.startedAt}, ${after.id})`,
      )
      .orderBy(asc(workouts.localDate), asc(workouts.startedAt), asc(workouts.id))
      .limit(WORKOUT_PAGE);
    if (page.length === 0) return;
    const ids = page.map((w) => w.id);
    const [moves, sets] = await scope.read([
      scope
        .rows(
          workoutExercises,
          inList(workoutExercises.workoutId, ids),
          isNull(workoutExercises.deletedAt),
        )
        .orderBy(asc(workoutExercises.sort), asc(workoutExercises.id)),
      scope
        .rows(
          workoutSets,
          inList(workoutSets.workoutId, ids),
          isNull(workoutSets.deletedAt),
          isNotNull(workoutSets.doneAt),
        )
        .orderBy(asc(workoutSets.sort), asc(workoutSets.id)),
    ]);
    for (const workout of page) yield* workoutRows(workout, moves, sets, linkOwn);
    if (page.length < WORKOUT_PAGE) return;
    after = page[page.length - 1] as (typeof page)[number];
  }
}

function* workoutRows(
  workout: typeof workouts.$inferSelect,
  moves: (typeof workoutExercises.$inferSelect)[],
  sets: (typeof workoutSets.$inferSelect)[],
  linkOwn: boolean,
): Generator<TransferRow<"workouts">> {
  const result = workout.result === null ? null : TimedResult.safeParse(JSON.parse(workout.result));
  const seconds = workout.durationS;
  const base = {
    date: workout.localDate,
    workout: workout.name,
    workoutKind: workout.kind as WorkoutKind,
    startedAt: workout.startedAt,
    workoutSeconds:
      seconds !== null && seconds > 0 ? Math.min(seconds, LIMITS.workoutSeconds) : null,
    result: result?.success ? result.data : null,
    note: workout.note === "" ? null : workout.note,
  };
  const empty = {
    exercise: null,
    exerciseId: null,
    superset: null,
    exerciseNote: null,
    set: null,
    setKind: null,
    weightKg: null,
    reps: null,
    seconds: null,
    distanceM: null,
    effort: null,
  };
  let written = 0;
  for (const move of moves) {
    if (move.workoutId !== workout.id) continue;
    const ref = parseExerciseRef(move.exerciseRef);
    const exerciseId = ref?.kind === "catalog" || linkOwn ? move.exerciseRef : null;
    let place = 0;
    for (const set of sets) {
      if (set.workoutExerciseId !== move.id) continue;
      if (
        set.weightKg === null &&
        set.reps === null &&
        set.durationS === null &&
        set.distanceM === null
      ) {
        continue;
      }
      place += 1;
      written += 1;
      yield {
        ...base,
        ...empty,
        exercise: move.name,
        exerciseId,
        superset: move.superset as TransferRow<"workouts">["superset"],
        exerciseNote: move.note === "" ? null : move.note,
        set: place,
        setKind: set.kind as SetKind,
        weightKg: set.weightKg,
        reps: set.reps,
        seconds: set.durationS,
        distanceM: set.distanceM,
        effort: set.effort,
      };
    }
  }
  if (written === 0) yield { ...base, ...empty };
}

/** Activities read a page at a time. */
const ACTIVITY_PAGE = LIMITS.csvPageRows;

/**
 * The `activities` file for a range: a row an activity, in order of its day
 * and ID, with its pair of shoes by name and its energy as the member is
 * shown it (an estimate worked out on its day, with `estimate` as its
 * source). An activity named by the app has its name empty.
 */
export async function* activityFileRows(
  scope: Scope,
  from: string,
  to: string,
): AsyncGenerator<TransferRow<"activities">> {
  const pairs = new Map((await scope.rows(shoes)).map((pair) => [pair.id, pair.name]));
  let after: { localDate: string; id: string } | null = null;
  for (;;) {
    const page: (typeof activities.$inferSelect)[] = await scope
      .rows(
        activities,
        between(activities.localDate, from, to),
        after === null
          ? undefined
          : sql`(${activities.localDate}, ${activities.id}) > (${after.localDate}, ${after.id})`,
      )
      .orderBy(asc(activities.localDate), asc(activities.id))
      .limit(ACTIVITY_PAGE);
    if (page.length === 0) return;
    const weightOn = await weightsFor(
      scope,
      page.map((row) => row.localDate),
    );
    for (const row of page) {
      const sport = Sport.parse(row.sport);
      const energy = activityEnergy(
        {
          sport,
          movingS: row.movingS,
          energyKcal: row.energyKcal,
          energySource: EnergySource.parse(row.energySource),
        },
        weightOn(row.localDate),
      );
      yield {
        date: row.localDate,
        startedAt: row.startedAt,
        sport,
        name: row.name === "" ? null : row.name,
        movingSeconds: row.movingS,
        elapsedSeconds: row.elapsedS,
        distanceM: row.distanceM,
        ascentM: row.ascentM,
        descentM: row.descentM,
        avgHr: row.avgHr,
        maxHr: row.maxHr,
        avgCadence: row.avgCadence,
        avgPower: row.avgPower,
        energyKcal: energy?.kcal ?? null,
        energySource: energy?.source ?? null,
        shoes: row.shoeId === null ? null : (pairs.get(row.shoeId) ?? null),
        note: row.note === "" ? null : row.note,
      };
    }
    if (page.length < ACTIVITY_PAGE) return;
    after = page[page.length - 1] as (typeof page)[number];
  }
}
