import {
  type CreateExerciseRequest,
  type CreatePlanRequest,
  type CreateRoutineRequest,
  type ExerciseSettings,
  exerciseRef,
  LIMITS,
  type LocalDate,
  type Muscle,
  type OwnExercise,
  type PlanWeek,
  type PutExerciseSettingsRequest,
  parseExerciseRef,
  planInForce,
  planWeekIndex,
  type Routine,
  type RoutineItem,
  routineOnDay,
  type TimerShape,
  type TrainingPlan,
  type UpdateExerciseRequest,
  type UpdatePlanRequest,
  type UpdateRoutineRequest,
} from "@fitnessflare/schema";
import { asc, desc, eq, lte, type SQL, sql } from "drizzle-orm";
import { exerciseSettings, exercises, routines, trainingPlans } from "../core/schema";
import type { Scope } from "../core/scope";
import type { CreateResult, UpdateResult } from "./water";

// Training's library and plans on the server (T3.6, Phase 3 plan §4.1, §5,
// §6.5; feature spec §41, §49, §50).
//
// - A member's own exercise is in the household library, read through
//   `scope.library()` like a food and written by its maker alone. Deleting
//   one in the app archives it: routines and workouts, the member's and
//   anyone's, name it by reference and keep a copy of its name.
// - A member's settings for an exercise are theirs alone, one row a
//   reference, for a catalog exercise or anyone's they can see.
// - Routines and plans are the member's own (decision 3). A routine's items
//   are a JSON list on the row, as a meal's are; a plan's weeks name the
//   member's routines by ID. Nothing another member does rewrites either.
//
// A catalog reference (`catalog:<id>`) is taken as it is sent: the catalog
// is nobody's, so such a reference tells nobody anything about anybody.
// T3.5 brought the catalog's tables and left this as it was: a reference
// to an exercise the catalog never had draws as "no longer in the library",
// as a retired one does, and checking would refuse references made before
// the first import.

type ExerciseRow = typeof exercises.$inferSelect;
type SettingsRow = typeof exerciseSettings.$inferSelect;
type RoutineRow = typeof routines.$inferSelect;
type PlanRow = typeof trainingPlans.$inferSelect;

/** `column IN (the IDs)`, the list passed as one JSON parameter (CLAUDE.md: at most 100 bound). */
function inIds(column: typeof exercises.id | typeof routines.id, ids: Iterable<string>): SQL {
  return sql`${column} IN (SELECT value FROM json_each(${JSON.stringify([...ids])}))`;
}

// ---------------------------------------------------------------------------
// Own exercises.

function toExercise(row: ExerciseRow, scope: Scope): OwnExercise {
  return {
    id: row.id,
    ref: exerciseRef("own", row.id),
    mine: row.memberId === scope.profileId,
    name: row.name,
    visibility: row.visibility === "private" ? "private" : "household",
    category: row.category as OwnExercise["category"],
    equipment: row.equipment as OwnExercise["equipment"],
    records: row.records as OwnExercise["records"],
    primaryMuscles: JSON.parse(row.primaryMuscles) as Muscle[],
    secondaryMuscles: JSON.parse(row.secondaryMuscles) as Muscle[],
    instructions: row.instructions,
    archived: row.archived,
    version: row.version,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function exerciseValues(input: CreateExerciseRequest | UpdateExerciseRequest) {
  return {
    name: input.name,
    visibility: input.visibility,
    category: input.category,
    equipment: input.equipment,
    records: input.records,
    primaryMuscles: JSON.stringify(input.primaryMuscles),
    secondaryMuscles: JSON.stringify(input.secondaryMuscles),
    instructions: input.instructions,
  };
}

/** Which of the library a list shows (feature spec §41.1). */
export type ExerciseWhose = "all" | "mine" | "household";

/**
 * The member's own exercises and the household's, by name. An archived one
 * has left the library and is not listed; it is still read by its ID.
 */
export async function listExercises(
  scope: Scope,
  whose: ExerciseWhose = "all",
): Promise<OwnExercise[]> {
  const filter =
    whose === "mine"
      ? eq(exercises.memberId, scope.profileId)
      : whose === "household"
        ? sql`${exercises.memberId} <> ${scope.profileId}`
        : undefined;
  const rows = await scope
    .library(exercises, eq(exercises.archived, false), filter)
    .orderBy(asc(exercises.name), asc(exercises.id));
  return rows.map((row) => toExercise(row, scope));
}

/** One exercise the member may read, archived or not: their own, or the household's. */
export async function getExercise(scope: Scope, id: string): Promise<OwnExercise | null> {
  const row = await scope.library(exercises, eq(exercises.id, id)).get();
  return row ? toExercise(row, scope) : null;
}

/**
 * Saves an exercise with the client's ID; sending it again answers the one
 * already made. A member makes at most `LIMITS.ownExercises`, archived ones
 * counted. A name the library already has is allowed (feature spec §41.4).
 */
export async function createExercise(
  scope: Scope,
  input: CreateExerciseRequest,
): Promise<CreateResult<OwnExercise> | { tooMany: true }> {
  scope.mustWrite(exercises);
  const own = await scope.rows(exercises);
  const same = own.find((row) => row.id === input.id);
  if (same) return { existing: toExercise(same, scope) };
  if (own.length >= LIMITS.ownExercises) return { tooMany: true };
  const [inserted] = await scope.write([
    scope.insert(exercises, { id: input.id, ...exerciseValues(input), archived: false }),
  ]);
  const made = inserted[0];
  return made ? { created: toExercise(made, scope) } : { idTaken: true };
}

export type ExerciseChange =
  | UpdateResult<OwnExercise>
  /** The exercise is the household's: the member may read it and not change it. */
  | { notMine: true };

/**
 * Changes an exercise the member made, at the version read. Workouts and
 * routines already holding it keep the name they copied (feature spec §41.4).
 */
export async function updateExercise(
  scope: Scope,
  id: string,
  input: UpdateExerciseRequest,
): Promise<ExerciseChange> {
  scope.mustWrite(exercises);
  const own = await scope.rows(exercises, eq(exercises.id, id)).get();
  if (!own) return (await getExercise(scope, id)) ? { notMine: true } : null;
  const [updated] = await scope.write([
    scope.update(exercises, id, input.version, {
      ...exerciseValues(input),
      archived: input.archived,
    }),
  ]);
  const row = updated[0];
  if (row) return { updated: toExercise(row, scope) };
  const current = await getExercise(scope, id);
  return current ? { stale: current } : null;
}

/**
 * "Delete" in the app (feature spec §41.4): the member's own exercise leaves
 * the library and is kept, archived, since routines and workouts name it.
 * Another member's, or one that is not there, changes nothing.
 */
export async function archiveExercise(scope: Scope, id: string): Promise<void> {
  scope.mustWrite(exercises);
  // A change made between the read and the write moves the version: read again.
  for (let attempt = 0; attempt < 3; attempt++) {
    const own = await scope.rows(exercises, eq(exercises.id, id)).get();
    if (!own || own.archived) return;
    const [updated] = await scope.write([
      scope.update(exercises, id, own.version, { archived: true }),
    ]);
    if (updated.length > 0) return;
  }
}

/**
 * Removes the member's own exercise row outright. No route reaches this: the
 * app archives (`archiveExercise()`). The permission matrix holds the table's
 * delete through it, and a member's rows go with the member.
 */
export async function removeExercise(scope: Scope, id: string): Promise<void> {
  scope.mustWrite(exercises);
  await scope.write([scope.remove(exercises, id)]);
}

// ---------------------------------------------------------------------------
// A member's settings for an exercise.

function toSettings(row: SettingsRow): ExerciseSettings {
  return {
    exerciseRef: row.exerciseRef,
    starred: row.starred,
    restSeconds: row.restSeconds,
    stepKg: row.stepKg,
    records: row.records as ExerciseSettings["records"],
    note: row.note,
    version: row.version,
  };
}

/** Whether the member may name this exercise: a catalog one, or an own one they can read. */
async function canName(scope: Scope, ref: string): Promise<boolean> {
  const parts = parseExerciseRef(ref);
  if (parts === null) return false;
  if (parts.kind === "catalog") return true;
  return (await scope.library(exercises, eq(exercises.id, parts.id)).get()) !== undefined;
}

/** Every one of the member's settings for an exercise. */
export async function listExerciseSettings(scope: Scope): Promise<ExerciseSettings[]> {
  const rows = await scope.rows(exerciseSettings).orderBy(asc(exerciseSettings.exerciseRef));
  return rows.map(toSettings);
}

export type ExerciseSettingsChange =
  | { saved: ExerciseSettings; made: boolean }
  /** Another device saved them first: the row as it is now. */
  | { stale: ExerciseSettings }
  | null;

/**
 * Saves the member's settings for an exercise whole (feature spec §41.3).
 * `version` null makes the row, with `id`; otherwise it is changed at the
 * version read. Null when the member cannot see the exercise, or names a
 * version of a row they do not have.
 */
export async function putExerciseSettings(
  scope: Scope,
  ref: string,
  input: PutExerciseSettingsRequest,
  id: string,
): Promise<ExerciseSettingsChange> {
  scope.mustWrite(exerciseSettings);
  const current = await scope.rows(exerciseSettings, eq(exerciseSettings.exerciseRef, ref)).get();
  // Settings already made stay readable and changeable if the exercise has
  // since been made private or removed: they are the member's own.
  if (!current && !(await canName(scope, ref))) return null;
  const values = {
    starred: input.starred,
    restSeconds: input.restSeconds,
    stepKg: input.stepKg,
    records: input.records,
    note: input.note,
  };
  if (input.version === null) {
    if (current) return { stale: toSettings(current) };
    const [inserted] = await scope.write([
      scope.insert(exerciseSettings, { id, exerciseRef: ref, ...values }, { onConflict: "any" }),
    ]);
    const made = inserted[0];
    if (made) return { saved: toSettings(made), made: true };
    const raced = await scope.rows(exerciseSettings, eq(exerciseSettings.exerciseRef, ref)).get();
    return raced ? { stale: toSettings(raced) } : null;
  }
  if (!current) return null;
  const [updated] = await scope.write([
    scope.update(exerciseSettings, current.id, input.version, values),
  ]);
  const row = updated[0];
  if (row) return { saved: toSettings(row), made: false };
  const now = await scope.rows(exerciseSettings, eq(exerciseSettings.id, current.id)).get();
  return now ? { stale: toSettings(now) } : null;
}

/** Clears the member's settings for an exercise. Clearing ones not there changes nothing. */
export async function deleteExerciseSettings(scope: Scope, ref: string): Promise<void> {
  scope.mustWrite(exerciseSettings);
  const row = await scope.rows(exerciseSettings, eq(exerciseSettings.exerciseRef, ref)).get();
  if (row) await scope.write([scope.remove(exerciseSettings, row.id)]);
}

/** Every settings row with its ID: for the matrix. */
export async function exerciseSettingsRows(scope: Scope): Promise<SettingsRow[]> {
  return await scope.rows(exerciseSettings);
}

/** One settings row by its ID: for the matrix. */
export async function getExerciseSettingsRow(scope: Scope, id: string) {
  return (await scope.rows(exerciseSettings, eq(exerciseSettings.id, id)).get()) ?? null;
}

// ---------------------------------------------------------------------------
// Routines.

function toRoutine(row: RoutineRow): Routine {
  return {
    id: row.id,
    name: row.name,
    note: row.note,
    items: JSON.parse(row.items) as RoutineItem[],
    timer: row.timer === null ? null : (JSON.parse(row.timer) as TimerShape),
    archived: row.archived,
    version: row.version,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export type RoutineRefusal = {
  /** An item names an own exercise the member cannot see, which the routine did not already hold. */
  refused: "no_exercise";
};

/**
 * Checks a routine's items as sent (feature spec §49) and gives them as
 * stored. An item naming an own exercise the member can read takes that
 * exercise's name now. One naming an exercise they can no longer read, made
 * private or removed by its maker, is kept only if the routine already held
 * it, with the name it had: a routine keeps an exercise that left the
 * library, and saving it changes nothing about that item. A catalog
 * reference is kept as sent, retired or not.
 */
async function checkItems(
  scope: Scope,
  input: RoutineItem[],
  stored: RoutineItem[],
): Promise<{ items: RoutineItem[] } | RoutineRefusal> {
  const ownIds = new Set<string>();
  for (const item of input) {
    const parts = parseExerciseRef(item.exerciseRef);
    if (parts?.kind === "own") ownIds.add(parts.id);
  }
  const rows = ownIds.size > 0 ? await scope.library(exercises, inIds(exercises.id, ownIds)) : [];
  const names = new Map(rows.map((row) => [row.id, row.name]));
  const items: RoutineItem[] = [];
  for (const item of input) {
    const parts = parseExerciseRef(item.exerciseRef);
    if (parts?.kind !== "own") {
      items.push(item);
      continue;
    }
    const name = names.get(parts.id);
    if (name !== undefined) {
      items.push({ ...item, name });
      continue;
    }
    const was = stored.find((old) => old.id === item.id && old.exerciseRef === item.exerciseRef);
    if (!was) return { refused: "no_exercise" };
    items.push({ ...item, name: was.name });
  }
  return { items };
}

/** The member's routines, by name, archived ones included. */
export async function listRoutines(scope: Scope): Promise<Routine[]> {
  const rows = await scope.rows(routines).orderBy(asc(routines.name), asc(routines.id));
  return rows.map(toRoutine);
}

export async function getRoutine(scope: Scope, id: string): Promise<Routine | null> {
  const row = await scope.rows(routines, eq(routines.id, id)).get();
  return row ? toRoutine(row) : null;
}

/** Saves a routine with the client's ID. A member keeps at most `LIMITS.routines`. */
export async function createRoutine(
  scope: Scope,
  input: CreateRoutineRequest,
): Promise<CreateResult<Routine> | RoutineRefusal | { tooMany: true }> {
  scope.mustWrite(routines);
  const own = await scope.rows(routines);
  const same = own.find((row) => row.id === input.id);
  if (same) return { existing: toRoutine(same) };
  if (own.length >= LIMITS.routines) return { tooMany: true };
  const checked = await checkItems(scope, input.items, []);
  if ("refused" in checked) return checked;
  const [inserted] = await scope.write([
    scope.insert(routines, {
      id: input.id,
      name: input.name,
      note: input.note,
      items: JSON.stringify(checked.items),
      timer: input.timer === null ? null : JSON.stringify(input.timer),
      archived: false,
    }),
  ]);
  const made = inserted[0];
  return made ? { created: toRoutine(made) } : { idTaken: true };
}

/** Changes a routine at the version read. Workouts done from it keep what they were. */
export async function updateRoutine(
  scope: Scope,
  id: string,
  input: UpdateRoutineRequest,
): Promise<UpdateResult<Routine> | RoutineRefusal> {
  scope.mustWrite(routines);
  const own = await scope.rows(routines, eq(routines.id, id)).get();
  if (!own) return null;
  const checked = await checkItems(scope, input.items, toRoutine(own).items);
  if ("refused" in checked) return checked;
  const [updated] = await scope.write([
    scope.update(routines, id, input.version, {
      name: input.name,
      note: input.note,
      items: JSON.stringify(checked.items),
      timer: input.timer === null ? null : JSON.stringify(input.timer),
      archived: input.archived,
    }),
  ]);
  const row = updated[0];
  if (row) return { updated: toRoutine(row) };
  const current = await getRoutine(scope, id);
  return current ? { stale: current } : null;
}

/**
 * Deletes a routine. A plan that puts it on a day keeps its ID there, and
 * the day reads as nothing (feature spec §50); workouts done from it stay.
 */
export async function deleteRoutine(scope: Scope, id: string): Promise<void> {
  scope.mustWrite(routines);
  await scope.write([scope.remove(routines, id)]);
}

// ---------------------------------------------------------------------------
// Plans.

function toPlan(row: PlanRow): TrainingPlan {
  return {
    id: row.id,
    name: row.name,
    weeks: JSON.parse(row.weeks) as PlanWeek[],
    startsOn: row.startsOn,
    endsOn: row.endsOn,
    version: row.version,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export type PlanRefusal = {
  /** A day names a routine that is not the member's, which the plan did not already name. */
  refused: "no_routine";
};

const routineIdsOf = (weeks: PlanWeek[]) =>
  new Set(weeks.flatMap((week) => Object.values(week).filter((id) => id !== null)));

/**
 * Checks that every routine a plan puts on a day is the member's own. One
 * the plan already named and the member has since deleted is kept, so a plan
 * saved again as it was is not refused; the day reads as nothing.
 */
async function checkWeeks(
  scope: Scope,
  weeks: PlanWeek[],
  stored: PlanWeek[],
): Promise<PlanRefusal | null> {
  const wanted = routineIdsOf(weeks);
  if (wanted.size === 0) return null;
  const found = await scope.rows(routines, inIds(routines.id, wanted));
  const known = new Set([...found.map((row) => row.id), ...routineIdsOf(stored)]);
  for (const id of wanted) if (!known.has(id)) return { refused: "no_routine" };
  return null;
}

/** The member's plans, the latest starting first. */
export async function listTrainingPlans(scope: Scope): Promise<TrainingPlan[]> {
  const rows = await scope
    .rows(trainingPlans)
    .orderBy(desc(trainingPlans.startsOn), desc(trainingPlans.id));
  return rows.map(toPlan);
}

export async function getTrainingPlan(scope: Scope, id: string): Promise<TrainingPlan | null> {
  const row = await scope.rows(trainingPlans, eq(trainingPlans.id, id)).get();
  return row ? toPlan(row) : null;
}

/**
 * Saves a plan with the client's ID (feature spec §50). Changing the plan in
 * the app saves a new one from the day it applies; the one before stays,
 * and is the plan in force on the days before.
 */
export async function createTrainingPlan(
  scope: Scope,
  input: CreatePlanRequest,
): Promise<CreateResult<TrainingPlan> | PlanRefusal> {
  scope.mustWrite(trainingPlans);
  const same = await getTrainingPlan(scope, input.id);
  if (same) return { existing: same };
  const refused = await checkWeeks(scope, input.weeks, []);
  if (refused) return refused;
  const [inserted] = await scope.write([
    scope.insert(trainingPlans, {
      id: input.id,
      name: input.name,
      weeks: JSON.stringify(input.weeks),
      startsOn: input.startsOn,
      endsOn: input.endsOn,
    }),
  ]);
  const made = inserted[0];
  return made ? { created: toPlan(made) } : { idTaken: true };
}

/** Changes a plan at the version read: "Stop this plan" gives it a last day. */
export async function updateTrainingPlan(
  scope: Scope,
  id: string,
  input: UpdatePlanRequest,
): Promise<UpdateResult<TrainingPlan> | PlanRefusal> {
  scope.mustWrite(trainingPlans);
  const own = await getTrainingPlan(scope, id);
  if (!own) return null;
  const refused = await checkWeeks(scope, input.weeks, own.weeks);
  if (refused) return refused;
  const [updated] = await scope.write([
    scope.update(trainingPlans, id, input.version, {
      name: input.name,
      weeks: JSON.stringify(input.weeks),
      startsOn: input.startsOn,
      endsOn: input.endsOn,
    }),
  ]);
  const row = updated[0];
  if (row) return { updated: toPlan(row) };
  const current = await getTrainingPlan(scope, id);
  return current ? { stale: current } : null;
}

export async function deleteTrainingPlan(scope: Scope, id: string): Promise<void> {
  scope.mustWrite(trainingPlans);
  await scope.write([scope.remove(trainingPlans, id)]);
}

/**
 * The plan in force on a day (Phase 3 plan §5): the latest that starts on
 * or before it, of two starting the same day the higher ID, and none when
 * that one has ended. One row is read; the shared `planInForce()` decides,
 * so the server and the phone answer alike. With it, the week of its cycle
 * the day is in and the routine it puts on the day, if the member still has it.
 */
export async function trainingPlanOn(
  scope: Scope,
  day: LocalDate,
): Promise<{ plan: TrainingPlan | null; week: number | null; routineId: string | null }> {
  const row = await scope
    .rows(trainingPlans, lte(trainingPlans.startsOn, day))
    .orderBy(desc(trainingPlans.startsOn), desc(trainingPlans.id))
    .limit(1)
    .get();
  const plan = planInForce(row ? [toPlan(row)] : [], day);
  if (!plan) return { plan: null, week: null, routineId: null };
  // A routine deleted since it was planned leaves its day as nothing (feature spec §50).
  const planned = routineOnDay([plan], day);
  const routine =
    planned === null ? undefined : await scope.rows(routines, eq(routines.id, planned)).get();
  return { plan, week: planWeekIndex(plan, day), routineId: routine ? routine.id : null };
}
