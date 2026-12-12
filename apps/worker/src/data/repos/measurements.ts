import {
  ageOn,
  BuiltInMeasurementKind,
  type CategoryValueType,
  type CheckInDayResponse,
  type CreateMeasurementCategoryRequest,
  type CreateMeasurementRequest,
  categoryIdOf,
  checkCustomReading,
  checkReading,
  customMeasurementKind,
  type FieldIssue,
  isAhead,
  type LastReading,
  LIMITS,
  type Measurement,
  type MeasurementCategory,
  measurementKind,
  type PerDay,
  type ReadingValues,
  type SaveMeasurementDayRequest,
  type UpdateMeasurementCategoryRequest,
  type UpdateMeasurementRequest,
  type WeightEntry,
} from "@fitnessflare/schema";
import { and, asc, count, desc, eq, gte, isNotNull, lt, lte, ne, sql } from "drizzle-orm";
import { IdempotencyKeyTaken, RowMoved } from "../core/errors";
import { measurementCategories, measurements, weightEntries } from "../core/schema";
import type { Scope, Write } from "../core/scope";
import { birthDateOn } from "./checkin";
import { fastsOnQuery, openFastQuery, toFast } from "./fasts";
import { mindfulnessOnQuery, toMindfulSession } from "./mindfulness";
import { moodOnQuery, toMoodEntry } from "./mood";
import { photosOnQuery, posesOf } from "./photos";
import { sleepOnQuery, toSleepSession } from "./sleep";
import type { CreateResult, UpdateResult } from "./water";

// Measurements (T2.5, Phase 2 plan §5 and §6.1, feature spec §22 and §29.2):
// a member's own categories and every dated reading but weight. Each reading
// is checked against its kind in the shared package before it is stored; a
// kind taken once a day keeps one reading a day, replaced in place, through
// the unique index on (member, day, once key).

type CategoryRow = typeof measurementCategories.$inferSelect;
type Row = typeof measurements.$inferSelect;
type WeightRow = typeof weightEntries.$inferSelect;

export function toCategory(row: CategoryRow): MeasurementCategory {
  return {
    id: row.id,
    kind: customMeasurementKind(row.id),
    name: row.name,
    unit: row.unit,
    valueType: row.valueType as CategoryValueType,
    perDay: row.perDay as PerDay,
    sort: row.sort,
    archived: row.archived,
    version: row.version,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function sortCategories(rows: CategoryRow[]): MeasurementCategory[] {
  return rows
    .map(toCategory)
    .sort((a, b) => a.sort - b.sort || a.createdAt.localeCompare(b.createdAt));
}

export function toMeasurement(row: Row): Measurement {
  return {
    id: row.id,
    localDate: row.localDate,
    localTime: row.localTime,
    kind: row.kind,
    value: row.value,
    value2: row.value2,
    text: row.text,
    method: row.method as Measurement["method"],
    note: row.note,
    version: row.version,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function toWeight(row: WeightRow): WeightEntry {
  return {
    id: row.id,
    localDate: row.localDate,
    weightKg: row.weightKg,
    loggedAt: row.loggedAt,
    version: row.version,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/** Readings of the member's built-in kinds and existing categories: a deleted category's are not shown again. */
function shown<T extends { kind: string }>(rows: T[], categories: ReadonlySet<string>): T[] {
  return rows.filter((row) => {
    const id = categoryIdOf(row.kind);
    return id === null || categories.has(id);
  });
}

// ---------------------------------------------------------------------------
// Categories

/** The member's categories, archived ones included, in their order. */
export async function listCategories(scope: Scope): Promise<MeasurementCategory[]> {
  return sortCategories(await scope.rows(measurementCategories));
}

export async function getCategory(scope: Scope, id: string): Promise<MeasurementCategory | null> {
  const row = await scope.rows(measurementCategories, eq(measurementCategories.id, id)).get();
  return row ? toCategory(row) : null;
}

/** Makes a category with the client's ID; at most `LIMITS.measurementCategories`, archived ones counted. */
export async function createCategory(
  scope: Scope,
  input: CreateMeasurementCategoryRequest,
): Promise<CreateResult<MeasurementCategory> | { tooMany: true }> {
  scope.mustWrite(measurementCategories);
  const existing = await listCategories(scope);
  const same = existing.find((category) => category.id === input.id);
  if (same) return { existing: same };
  if (existing.length >= LIMITS.measurementCategories) return { tooMany: true };
  const [inserted] = await scope.write([
    scope.insert(measurementCategories, {
      id: input.id,
      name: input.name,
      unit: input.unit,
      valueType: input.valueType,
      perDay: input.perDay,
      sort: input.sort,
      archived: false,
    }),
  ]);
  const made = inserted[0];
  return made ? { created: toCategory(made) } : { idTaken: true };
}

/** Renames, moves, archives or brings back a category. Its unit, type and per-day stay as made. */
export async function updateCategory(
  scope: Scope,
  id: string,
  input: UpdateMeasurementCategoryRequest,
): Promise<UpdateResult<MeasurementCategory>> {
  scope.mustWrite(measurementCategories);
  const [updated] = await scope.write([
    scope.update(measurementCategories, id, input.version, {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.sort !== undefined ? { sort: input.sort } : {}),
      ...(input.archived !== undefined ? { archived: input.archived } : {}),
    }),
  ]);
  const row = updated[0];
  if (row) return { updated: toCategory(row) };
  const current = await getCategory(scope, id);
  return current ? { stale: current } : null;
}

/** Deletes a category. Its readings stay stored and are no longer shown (feature spec §29.2). */
export async function deleteCategory(scope: Scope, id: string): Promise<void> {
  scope.mustWrite(measurementCategories);
  await scope.write([scope.remove(measurementCategories, id)]);
}

/** How many readings a category holds, for "Its 42 readings will no longer be shown". */
export async function countCategoryReadings(scope: Scope, id: string): Promise<number> {
  const rows = await scope.rows(measurements, eq(measurements.kind, customMeasurementKind(id)));
  return rows.length;
}

// ---------------------------------------------------------------------------
// Checking a reading

export type MeasurementRefusal = {
  refused:
    | "day_ahead"
    | "unknown_category"
    | "category_archived"
    | "invalid_reading"
    | "estimate_not_offered"
    | "not_once_a_day"
    | "day_full"
    | "day_taken";
  issues?: FieldIssue[];
};

/** What a kind is: once a day or several, and how its values are checked. */
type KindRule = {
  perDay: PerDay;
  check(values: ReadingValues): string[];
};

/**
 * The rule for a kind: a built-in one's from the shared list, or a category
 * of the member's own that is there. Another member's category, a deleted
 * one and one never made are all `unknown_category`, alike.
 */
async function ruleFor(
  scope: Scope,
  kind: string,
  forNew: boolean,
): Promise<KindRule | MeasurementRefusal> {
  const builtIn = BuiltInMeasurementKind.safeParse(kind);
  if (builtIn.success) {
    const key = builtIn.data;
    return {
      perDay: measurementKind(key).perDay,
      check: (values) => checkReading(key, values),
    };
  }
  const id = categoryIdOf(kind);
  const category = id === null ? null : await getCategory(scope, id);
  if (category === null) return { refused: "unknown_category" };
  // An archived category keeps its readings, which can still be changed;
  // it takes no new ones until it is brought back (feature spec §29.2).
  if (forNew && category.archived) return { refused: "category_archived" };
  return {
    perDay: category.perDay,
    check: (values) => checkCustomReading(category.valueType, values),
  };
}

function problems(issues: string[]): MeasurementRefusal | null {
  if (issues.length === 0) return null;
  return {
    refused: "invalid_reading",
    issues: issues.map((code) => ({
      path: [READING_FIELD[code] ?? "value"],
      code,
      message: READING_PROBLEM[code] ?? code,
    })),
  };
}

/** The field each problem is about. */
const READING_FIELD: Record<string, string> = {
  value2Needed: "value2",
  value2NotTaken: "value2",
  value2OutOfRange: "value2",
  pairOrder: "value2",
  textNotTaken: "text",
  textNeeded: "text",
  methodNotTaken: "method",
};

const READING_PROBLEM: Record<string, string> = {
  valueNeeded: "This reading needs a number",
  valueOutOfRange: "Check this number",
  wholeNumber: "This reading is a whole number",
  value2Needed: "This reading needs its second number",
  value2NotTaken: "This reading takes one number",
  value2OutOfRange: "Check the second number",
  pairOrder: "The first number must be above the second",
  textNotTaken: "This reading takes a number, not text",
  textNeeded: "This reading needs text",
  methodNotTaken: "Only body fat is estimated",
};

/**
 * A body fat estimate is offered to adults only (Phase 2 plan §6.1, feature
 * spec §18.5): one saved with a method needs a birth date on the profile in
 * force on the day, and 18 years by then. A typed figure is anyone's.
 */
async function estimateAllowed(scope: Scope, method: string | null, localDate: string) {
  if (method === null) return true;
  const birthDate = await birthDateOn(scope, localDate);
  return birthDate !== null && ageOn(birthDate, localDate) >= 18;
}

/** Everything a reading must pass before it is written, on its day. */
async function checkNew(
  scope: Scope,
  localDate: string,
  kind: string,
  values: ReadingValues,
  forNew: boolean,
): Promise<{ rule: KindRule } | MeasurementRefusal> {
  if (isAhead(localDate, new Date())) return { refused: "day_ahead" };
  const rule = await ruleFor(scope, kind, forNew);
  if ("refused" in rule) return rule;
  const issue = problems(rule.check(values));
  if (issue) return issue;
  if (!(await estimateAllowed(scope, values.method, localDate))) {
    return { refused: "estimate_not_offered" };
  }
  return { rule };
}

/** Whether a failed write broke the one-a-day index. */
function failedOncePerDay(error: unknown): boolean {
  for (let cause = error; cause instanceof Error; cause = cause.cause) {
    if (cause.message.includes("UNIQUE constraint failed: measurements.member_id")) return true;
  }
  return false;
}

// ---------------------------------------------------------------------------
// Readings

/** One kind's readings between two days, both included, newest first. A deleted category's read as none. */
export async function listMeasurements(
  scope: Scope,
  kind: string,
  from: string,
  to: string,
): Promise<Measurement[]> {
  const id = categoryIdOf(kind);
  if (id !== null && (await getCategory(scope, id)) === null) return [];
  const rows = await scope
    .rows(
      measurements,
      eq(measurements.kind, kind),
      gte(measurements.localDate, from),
      lte(measurements.localDate, to),
    )
    .orderBy(
      desc(measurements.localDate),
      desc(sql`coalesce(${measurements.localTime}, '')`),
      desc(measurements.createdAt),
    );
  return rows.map(toMeasurement);
}

export async function getMeasurement(scope: Scope, id: string): Promise<Measurement | null> {
  const row = await scope.rows(measurements, eq(measurements.id, id)).get();
  return row ? toMeasurement(row) : null;
}

/** Readings of one kind on one day. */
async function countOn(scope: Scope, kind: string, localDate: string, except?: string) {
  const [row] = await scope.query([measurements], (db, own) =>
    // A count, which `rows()` cannot give; kept to the profile by `own()`.
    db
      .select({ n: count() })
      .from(measurements)
      .where(
        and(
          own(measurements),
          eq(measurements.kind, kind),
          eq(measurements.localDate, localDate),
          except === undefined ? undefined : ne(measurements.id, except),
        ),
      ),
  );
  return row?.n ?? 0;
}

/**
 * Logs a reading (feature spec §22, §23). A kind taken once a day replaces
 * the day's reading, keeping its ID and taking the new values, time and
 * note; one taken several times a day adds a reading, at most
 * `LIMITS.readingsPerKindPerDay` on a day. Sending an ID again answers the
 * reading made with it; sending a deleted reading's ID puts it back (Undo).
 */
export async function createMeasurement(
  scope: Scope,
  input: CreateMeasurementRequest,
): Promise<CreateResult<Measurement> | { replaced: Measurement } | MeasurementRefusal> {
  scope.mustWrite(measurements);
  const same = await getMeasurement(scope, input.id);
  if (same) return { existing: same };
  const values: ReadingValues = {
    value: input.value,
    value2: input.value2,
    text: input.text,
    method: input.method,
  };
  const checked = await checkNew(scope, input.localDate, input.kind, values, true);
  if ("refused" in checked) return checked;
  const once = checked.rule.perDay === "one";

  if (
    !once &&
    (await countOn(scope, input.kind, input.localDate)) >= LIMITS.readingsPerKindPerDay
  ) {
    return { refused: "day_full" };
  }
  const row = {
    localDate: input.localDate,
    localTime: input.localTime,
    kind: input.kind,
    ...values,
    note: input.note,
    onceKey: once ? input.kind : null,
  };
  const [inserted] = await scope.write([
    scope.insert(measurements, { id: input.id, ...row }, { onConflict: "any" }),
  ]);
  const made = inserted[0];
  if (made) return { created: toMeasurement(made) };

  const again = await getMeasurement(scope, input.id);
  if (again) return { existing: again };
  if (!once) return { idTaken: true };
  const day = await scope
    .rows(
      measurements,
      eq(measurements.localDate, input.localDate),
      eq(measurements.onceKey, input.kind),
    )
    .get();
  if (!day) return { idTaken: true };
  // The day has a reading of this kind: replace it, at the version just read.
  const [updated] = await scope.write([
    scope.update(measurements, day.id, day.version, {
      localTime: row.localTime,
      ...values,
      note: row.note,
    }),
  ]);
  const replaced = updated[0];
  return { replaced: toMeasurement(replaced ?? day) };
}

/**
 * Changes a reading's values, day, time or note, if still at the version
 * read (feature spec §22.4). Values are sent whole: an estimate changed by
 * hand is sent with no method. A reading of a kind taken once a day moves
 * only to a day without one.
 */
export async function updateMeasurement(
  scope: Scope,
  id: string,
  input: UpdateMeasurementRequest,
): Promise<UpdateResult<Measurement> | MeasurementRefusal> {
  scope.mustWrite(measurements);
  const current = await getMeasurement(scope, id);
  if (current === null) return null;
  const localDate = input.localDate ?? current.localDate;
  const values: ReadingValues = input.values ?? {
    value: current.value,
    value2: current.value2,
    text: current.text,
    method: current.method,
  };
  const checked = await checkNew(scope, localDate, current.kind, values, false);
  if ("refused" in checked) return checked;
  if (localDate !== current.localDate) {
    if (checked.rule.perDay === "one") {
      const taken = await scope
        .rows(
          measurements,
          eq(measurements.localDate, localDate),
          eq(measurements.onceKey, current.kind),
        )
        .get();
      if (taken) return { refused: "day_taken" };
    } else if (
      (await countOn(scope, current.kind, localDate, id)) >= LIMITS.readingsPerKindPerDay
    ) {
      return { refused: "day_full" };
    }
  }
  let updated: Row[];
  try {
    [updated] = await scope.write([
      scope.update(measurements, id, input.version, {
        localDate,
        ...(input.localTime !== undefined ? { localTime: input.localTime } : {}),
        ...values,
        ...(input.note !== undefined ? { note: input.note } : {}),
      }),
    ]);
  } catch (error) {
    if (failedOncePerDay(error)) return { refused: "day_taken" };
    throw error;
  }
  const row = updated[0];
  if (row) return { updated: toMeasurement(row) };
  const now = await getMeasurement(scope, id);
  return now ? { stale: now } : null;
}

export async function deleteMeasurement(scope: Scope, id: string): Promise<void> {
  scope.mustWrite(measurements);
  await scope.write([scope.remove(measurements, id)]);
}

/** A day's readings of every kind, oldest time first, a deleted category's left out. */
export async function measurementsOn(scope: Scope, localDate: string): Promise<Measurement[]> {
  const [rows, categories] = await scope.read([
    dayRows(scope, localDate),
    scope.rows(measurementCategories),
  ]);
  return shown(rows, new Set(categories.map((row) => row.id))).map(toMeasurement);
}

function dayRows(scope: Scope, localDate: string) {
  return scope
    .rows(measurements, eq(measurements.localDate, localDate))
    .orderBy(
      asc(sql`coalesce(${measurements.localTime}, '')`),
      asc(measurements.createdAt),
      asc(measurements.id),
    );
}

/**
 * The measurements sheet's Save (feature spec §22.2): every kind it sets is
 * taken once a day, and replaces the day's reading of its kind or is made
 * with the ID given; `remove` deletes readings of the day. One batch with
 * the command's idempotency key, so all of it is written or none, and
 * sending it again writes nothing more. A reading changed elsewhere between
 * the read and the write fails the whole batch (`RowMoved`).
 */
export async function saveMeasurementDay(
  scope: Scope,
  localDate: string,
  input: SaveMeasurementDayRequest,
  key: string,
): Promise<{ measurements: Measurement[] } | MeasurementRefusal | { moved: Measurement[] }> {
  scope.mustWrite(measurements);
  const route = `POST /measurements/days/${localDate}`;
  if (await scope.recall(key, route))
    return { measurements: await measurementsOn(scope, localDate) };
  if (isAhead(localDate, new Date())) return { refused: "day_ahead" };

  for (const [index, item] of input.set.entries()) {
    const checked = await checkNew(scope, localDate, item.kind, item, true);
    if ("refused" in checked) {
      return {
        ...checked,
        issues: checked.issues?.map((issue) => ({ ...issue, path: ["set", index, ...issue.path] })),
      };
    }
    if (checked.rule.perDay !== "one") return { refused: "not_once_a_day" };
  }

  const day = await scope.rows(measurements, eq(measurements.localDate, localDate));
  const byKind = new Map(day.filter((row) => row.onceKey !== null).map((row) => [row.kind, row]));
  const writes: Write[] = input.set.map((item) => {
    const values = { value: item.value, value2: item.value2, text: item.text, method: item.method };
    const there = byKind.get(item.kind);
    return there
      ? scope.updateOrFail(measurements, there.id, there.version, values)
      : scope.insert(measurements, {
          id: item.id,
          localDate,
          localTime: null,
          kind: item.kind,
          ...values,
          note: null,
          onceKey: item.kind,
        });
  });
  for (const id of input.remove) {
    writes.push(scope.remove(measurements, id, eq(measurements.localDate, localDate)));
  }
  try {
    await scope.write([scope.remember(key, route, 200, { date: localDate }), ...writes]);
  } catch (error) {
    if (error instanceof IdempotencyKeyTaken) {
      return { measurements: await measurementsOn(scope, localDate) };
    }
    if (error instanceof RowMoved || failedOncePerDay(error)) {
      return { moved: await measurementsOn(scope, localDate) };
    }
    throw error;
  }
  return { measurements: await measurementsOn(scope, localDate) };
}

// ---------------------------------------------------------------------------
// A day of Check-in

/**
 * Everything Check-in shows for a day (Phase 2 plan §5), in one batch of
 * reads: the day's weight and the one before it, the day's readings, the
 * latest reading before the day of each kind taken once a day, the
 * member's categories, and (T2.6) the fasts that started on the day, the
 * open fast, and the day's mood, mindfulness and sleep.
 */
export async function checkInDay(scope: Scope, localDate: string): Promise<CheckInDayResponse> {
  const [
    weightRows,
    lastWeightRows,
    readingRows,
    lastRows,
    categoryRows,
    fastRows,
    openRows,
    moodRows,
    mindfulRows,
    sleepRows,
    photoRows,
  ] = await scope.read([
    scope.rows(weightEntries, eq(weightEntries.localDate, localDate)).limit(1),
    scope
      .rows(weightEntries, lt(weightEntries.localDate, localDate))
      .orderBy(desc(weightEntries.localDate))
      .limit(1),
    dayRows(scope, localDate),
    lastBefore(scope, localDate),
    scope.rows(measurementCategories),
    fastsOnQuery(scope, localDate),
    openFastQuery(scope),
    moodOnQuery(scope, localDate),
    mindfulnessOnQuery(scope, localDate),
    sleepOnQuery(scope, localDate),
    photosOnQuery(scope, localDate),
  ]);
  const categories = new Set(categoryRows.map((row) => row.id));
  return {
    date: localDate,
    weight: weightRows[0] ? toWeight(weightRows[0]) : null,
    lastWeight: lastWeightRows[0] ? toWeight(lastWeightRows[0]) : null,
    measurements: shown(readingRows, categories).map(toMeasurement),
    last: shown(lastRows as LastReading[], categories),
    categories: sortCategories(categoryRows),
    fasts: fastRows.map(toFast),
    openFast: openRows[0] ? toFast(openRows[0]) : null,
    mood: moodRows.map(toMoodEntry),
    mindfulness: mindfulRows.map(toMindfulSession),
    sleep: sleepRows.map(toSleepSession),
    photos: posesOf(photoRows),
  };
}

/**
 * For each kind taken once a day, its latest reading before a day. A
 * window over the profile's own rows, which `rows()` cannot express; `own()`
 * keeps it to this profile, and its matrix case is in
 * `test/measurements/measurements.test.ts`. A kind taken once a day has one
 * reading a day, so the latest day names one reading.
 */
function lastBefore(scope: Scope, localDate: string) {
  return scope.query([measurements], (db, own) => {
    const ranked = db
      .select({
        kind: measurements.kind,
        localDate: measurements.localDate,
        value: measurements.value,
        value2: measurements.value2,
        text: measurements.text,
        n: sql<number>`row_number() over (partition by ${measurements.kind} order by ${measurements.localDate} desc)`.as(
          "n",
        ),
      })
      .from(measurements)
      .where(
        and(
          own(measurements),
          isNotNull(measurements.onceKey),
          lt(measurements.localDate, localDate),
        ),
      )
      .as("ranked");
    return db
      .select({
        kind: ranked.kind,
        localDate: ranked.localDate,
        value: ranked.value,
        value2: ranked.value2,
        text: ranked.text,
      })
      .from(ranked)
      .where(eq(ranked.n, 1))
      .orderBy(asc(ranked.kind));
  });
}

/** The latest body fat on or before a day: what Katch-McArdle and Cunningham use (feature spec §22.3). */
/**
 * The latest measured resting energy on or before a day (T2.16, feature spec
 * §33.3), however old: `energyTarget()` decides whether it is recent enough.
 */
export function restingEnergyOnQuery(scope: Scope, localDate: string) {
  return scope
    .rows(
      measurements,
      eq(measurements.kind, "restingEnergy"),
      lte(measurements.localDate, localDate),
    )
    .orderBy(desc(measurements.localDate))
    .limit(1);
}

export function bodyFatOnQuery(scope: Scope, localDate: string) {
  return scope
    .rows(measurements, eq(measurements.kind, "bodyFat"), lte(measurements.localDate, localDate))
    .orderBy(desc(measurements.localDate))
    .limit(1);
}
