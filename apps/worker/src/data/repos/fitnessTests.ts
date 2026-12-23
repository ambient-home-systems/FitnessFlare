import {
  type CreateActivityTestRequest,
  type CreateTypedTestRequest,
  ExerciseRef,
  type FitnessTest,
  LIMITS,
  type LocalDate,
  type TEST_KINDS,
  TestKind,
  type TestsQuery,
  testValueOk,
  type UpdateTestRequest,
} from "@fitnessflare/schema";
import { desc, eq, lte } from "drizzle-orm";
import { fitnessTests } from "../core/schema";
import type { Scope } from "../core/scope";
import { aheadRefusal } from "./checkin";
import type { CreateResult, UpdateResult } from "./water";

// Fitness tests (T3.18, Phase 3 plan §9.6, feature spec §69): a number the
// member types, or one worked out from an activity of theirs, on a day. The
// member's alone. Nothing is graded and no norm is kept. A result from an
// activity keeps the activity's day and number, and goes with the activity
// (`deleteActivity()`, and the foreign key behind it).

type Row = typeof fitnessTests.$inferSelect;

function toTest(row: Row): FitnessTest {
  return {
    id: row.id,
    kind: TestKind.parse(row.kind),
    localDate: row.localDate,
    value: row.value,
    activityId: row.activityId,
    exerciseRef: row.exerciseRef === null ? null : ExerciseRef.parse(row.exerciseRef),
    note: row.note,
    version: row.version,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/** Why a result could not be written. */
export type TestRefusal =
  | { refused: "day_ahead" }
  /** A number out of its test's range, or an exercise where the test has none. */
  | { refused: "invalid_result" }
  /** A test's results are at their cap (`LIMITS.testResults`). */
  | { refused: "too_many" }
  /** The day or number of a result from an activity, which are the activity's. */
  | { refused: "from_activity" };

export async function getFitnessTest(scope: Scope, id: string): Promise<FitnessTest | null> {
  const row = await scope.rows(fitnessTests, eq(fitnessTests.id, id)).get();
  return row ? toTest(row) : null;
}

/** Results of a test, or of an activity, the newest day first (feature spec §69). */
export async function listFitnessTests(scope: Scope, query: TestsQuery): Promise<FitnessTest[]> {
  const rows = await scope
    .rows(
      fitnessTests,
      query.kind === undefined ? undefined : eq(fitnessTests.kind, query.kind),
      query.exerciseRef === undefined ? undefined : eq(fitnessTests.exerciseRef, query.exerciseRef),
      query.activityId === undefined ? undefined : eq(fitnessTests.activityId, query.activityId),
    )
    .orderBy(desc(fitnessTests.localDate), desc(fitnessTests.createdAt), desc(fitnessTests.id))
    .limit(LIMITS.testResults);
  return rows.map(toTest);
}

/** Each test's latest result, or null when it has not been tried: the list's rows. One read. */
export async function latestFitnessTests(
  scope: Scope,
): Promise<Record<(typeof TEST_KINDS)[number], FitnessTest | null>> {
  const newest = (kind: TestKind) =>
    scope
      .rows(fitnessTests, eq(fitnessTests.kind, kind))
      .orderBy(desc(fitnessTests.localDate), desc(fitnessTests.createdAt), desc(fitnessTests.id))
      .limit(1);
  const found = await scope.read([
    newest("twelve_minute_run"),
    newest("five_km"),
    newest("push_ups"),
    newest("one_rep_max"),
    newest("max_heart_rate"),
  ]);
  const of = (rows: Row[]) => (rows[0] ? toTest(rows[0]) : null);
  return {
    twelve_minute_run: of(found[0]),
    five_km: of(found[1]),
    push_ups: of(found[2]),
    one_rep_max: of(found[3]),
    max_heart_rate: of(found[4]),
  };
}

/**
 * The member's latest tested maximum heart rate on or before a day, for
 * their zones (feature spec §67.1: "tested"), or null.
 */
export async function testedMaxOn(scope: Scope, day: LocalDate): Promise<number | null> {
  const row = await scope
    .rows(fitnessTests, eq(fitnessTests.kind, "max_heart_rate"), lte(fitnessTests.localDate, day))
    .orderBy(desc(fitnessTests.localDate), desc(fitnessTests.createdAt), desc(fitnessTests.id))
    .get();
  return row?.value ?? null;
}

const exerciseFits = (kind: TestKind, exerciseRef: string | null) =>
  (kind === "one_rep_max") === (exerciseRef !== null);

/**
 * A result, with the client's ID: typed, or from an activity whose number
 * the route has worked out (`value`) and whose day it takes. Sending an ID
 * again answers the result made with it.
 */
export async function createFitnessTest(
  scope: Scope,
  input:
    | CreateTypedTestRequest
    | (CreateActivityTestRequest & { value: number; localDate: LocalDate }),
): Promise<CreateResult<FitnessTest> | TestRefusal> {
  scope.mustWrite(fitnessTests);
  const same = await getFitnessTest(scope, input.id);
  if (same) return { existing: same };
  const exerciseRef = "exerciseRef" in input ? input.exerciseRef : null;
  const activityId = "activityId" in input ? input.activityId : null;
  if (aheadRefusal(input.localDate)) return { refused: "day_ahead" };
  if (!testValueOk(input.kind, input.value) || !exerciseFits(input.kind, exerciseRef)) {
    return { refused: "invalid_result" };
  }
  const held = await scope
    .rows(fitnessTests, eq(fitnessTests.kind, input.kind))
    .limit(LIMITS.testResults);
  if (held.length >= LIMITS.testResults) return { refused: "too_many" };
  const [inserted] = await scope.write([
    scope.insert(fitnessTests, {
      id: input.id,
      kind: input.kind,
      localDate: input.localDate,
      value: input.value,
      activityId,
      exerciseRef,
      note: input.note,
    }),
  ]);
  const made = inserted[0];
  return made ? { created: toTest(made) } : { idTaken: true };
}

/**
 * Changes a result at the version read. A result from an activity keeps the
 * activity's day and number: only its note changes.
 */
export async function updateFitnessTest(
  scope: Scope,
  id: string,
  input: UpdateTestRequest,
): Promise<UpdateResult<FitnessTest> | TestRefusal> {
  scope.mustWrite(fitnessTests);
  const row = await scope.rows(fitnessTests, eq(fitnessTests.id, id)).get();
  if (!row) return null;
  const kind = TestKind.parse(row.kind);
  if (
    row.activityId !== null &&
    (input.localDate !== row.localDate ||
      input.value !== row.value ||
      input.exerciseRef !== row.exerciseRef)
  ) {
    return { refused: "from_activity" };
  }
  if (aheadRefusal(input.localDate)) return { refused: "day_ahead" };
  if (!testValueOk(kind, input.value) || !exerciseFits(kind, input.exerciseRef)) {
    return { refused: "invalid_result" };
  }
  const [updated] = await scope.write([
    scope.update(fitnessTests, id, input.version, {
      localDate: input.localDate,
      value: input.value,
      exerciseRef: input.exerciseRef,
      note: input.note,
    }),
  ]);
  const changed = updated[0];
  if (changed) return { updated: toTest(changed) };
  const current = await getFitnessTest(scope, id);
  return current ? { stale: current } : null;
}

/** Deletes a result. One already gone, or one the scope cannot see, changes nothing. */
export async function deleteFitnessTest(scope: Scope, id: string): Promise<void> {
  scope.mustWrite(fitnessTests);
  await scope.write([scope.remove(fitnessTests, id)]);
}
