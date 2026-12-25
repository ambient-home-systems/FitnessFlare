import {
  type ActivityFileRow,
  type BadReason,
  basisFactor,
  checkSleep,
  couldBeDayOf,
  type DiaryRow,
  type EntrySnapshot,
  type ExerciseFileRow,
  type ExerciseMatch,
  type FastRow,
  type FoodBasis,
  type FoodRow as FoodFileRow,
  fastingOffered,
  isAhead,
  isLater,
  LIMITS,
  MASS_UNITS,
  type Measure,
  type MeasurementRow,
  type MindfulnessRow,
  type MoodRow,
  type NutrientAmounts,
  newId,
  onceKey,
  type Portion,
  pluralOf,
  type SleepRow,
  type TransferFile,
  type TransferRow,
  VOLUME_UNITS,
  type WaterRow,
  type WeightRow,
  type WorkoutSetFileRow,
} from "@fitnessflare/schema";
import { and, asc, count, eq, gt, isNotNull, isNull, ne, or, type SQL, sql } from "drizzle-orm";
import type { SQLiteColumn, SQLiteTable } from "drizzle-orm/sqlite-core";
import {
  activities,
  assets,
  diaryEntries,
  exercises,
  fasts,
  favorites,
  foods,
  mealTypes,
  measurementCategories,
  measurements,
  mindfulSessions,
  moodEntries,
  profiles,
  shoes,
  sleepSessions,
  waterEntries,
  weightEntries,
  workouts,
} from "../core/schema";
import type { Scope, Write } from "../core/scope";
import { listMealTypes } from "./diary";
import {
  type NewExercise,
  newExerciseWrites,
  prepareActivityRow,
  prepareExerciseRow,
  prepareWorkoutRow,
  trainingImportedCounts,
  undoTrainingWrites,
  workoutImportWrites,
} from "./trainingImports";

// Importing a CSV file (T2.14, Phase 2 plan §8): what the import job needs
// of the database and the bucket, always through the member's own scope.
// The file and the importer's working files are assets: the file uploaded
// by the member (kind `import`), and the rows as each stage left them
// (`import_work`), kept as JSON. Every row an import writes names its job in
// `import_job_id`, so undo can find it, and keeps version 1 until the member
// changes it, so undo can tell a row the member has edited.

/** The table each kind of file is written to. */
export const IMPORT_TABLES = {
  diary: diaryEntries,
  water: waterEntries,
  weight: weightEntries,
  measurements,
  sleep: sleepSessions,
  mood: moodEntries,
  fasts,
  mindfulness: mindfulSessions,
  foods,
  // A workout file is written to a workout's three tables (`workoutImportWrites()`).
  workouts,
  activities,
  exercises,
} as const satisfies Record<TransferFile, SQLiteTable>;

/** Training's files, whose rows `trainingImports.ts` prepares, writes, counts and undoes. */
type TrainingKind = "workouts" | "activities" | "exercises";
const isTraining = (kind: TransferFile): kind is TrainingKind =>
  kind === "workouts" || kind === "activities" || kind === "exercises";

// ---------------------------------------------------------------------------
// The files.

/** Bytes of a stored import file, `length` from `offset`, or null when it is gone. */
export async function readImportBytes(
  scope: Scope,
  fileId: string,
  offset: number,
  length: number,
): Promise<Uint8Array | null> {
  const object = await scope.getObject(assets, fileId, { offset, length });
  return object === null ? null : new Uint8Array(await object.arrayBuffer());
}

/** A stored import file as a stream, or null when it is gone. */
export async function importFileStream(
  scope: Scope,
  fileId: string,
): Promise<{ body: ReadableStream<Uint8Array>; bytes: number } | null> {
  const object = await scope.getObject(assets, fileId);
  return object === null ? null : { body: object.body, bytes: object.size };
}

/** The member's uploaded file, when it is theirs, stored, and of kind `import`. */
export async function importFileAsset(
  scope: Scope,
  fileId: string,
): Promise<{ bytes: number } | null> {
  const row = await scope.rows(assets, eq(assets.id, fileId)).get();
  if (row?.kind !== "import" || row.status !== "stored") return null;
  return { bytes: row.bytes };
}

function hex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer), (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Stores a working file (`import_work`) as JSON and answers the write that
 * records its row, for the stage's own batch. The object is put first: if
 * the batch then fails, the object has no row and the daily sweep removes
 * it, and the stage that runs again stores its own.
 */
export async function putWorkFile(scope: Scope, id: string, content: unknown): Promise<Write> {
  scope.mustWrite(assets);
  const bytes = new TextEncoder().encode(JSON.stringify(content));
  const sha256 = hex(await crypto.subtle.digest("SHA-256", bytes));
  const body = new Blob([bytes]).stream();
  await scope.putObject(assets, id, body, { bytes: bytes.byteLength, sha256 });
  return scope.insert(assets, {
    id,
    kind: "import_work",
    contentType: "application/json",
    bytes: bytes.byteLength,
    sha256,
    status: "stored",
  });
}

/** A working file's content, or null when it is gone. */
export async function readWorkFile(scope: Scope, id: string): Promise<unknown> {
  const row = await scope.rows(assets, eq(assets.id, id)).get();
  if (row?.kind !== "import_work") return null;
  const object = await scope.getObject(assets, id);
  return object === null ? null : JSON.parse(await object.text());
}

/** Removes an import's files, rows and objects; one already gone is skipped. */
export async function removeImportFiles(scope: Scope, ids: readonly string[]): Promise<void> {
  scope.mustWrite(assets);
  for (const id of ids) {
    await scope.write([scope.remove(assets, id)]);
    await scope.removeObject(assets, id);
  }
}

// ---------------------------------------------------------------------------
// What a row is checked against: the member's meal types, categories and
// profile, read once a stage.

export type ImportContext = {
  readonly mealTypes: readonly { id: string; name: string }[];
  readonly categories: readonly {
    id: string;
    name: string;
    valueType: string;
    perDay: string;
    archived: boolean;
  }[];
  /** The birth date in force on a day, from the member's dated profile. */
  readonly birthDateOn: (day: string) => string | null;
  /** The member's pair of shoes by name, retired ones too (an activities file, T3.26). */
  readonly shoeOf: (name: string) => string | null;
  /** How many exercises the member has made, archived ones counted (an exercises file, T3.26). */
  readonly ownExercises: number;
};

export async function importContext(scope: Scope): Promise<ImportContext> {
  // A member who has never opened their diary is given the usual meal types
  // here, as the mapping screen would give them, so a file's meal names find them.
  const types = await listMealTypes(scope);
  const [categories, profileRows, pairs, ownExercises] = await scope.read([
    scope.rows(measurementCategories),
    scope.rows(profiles).orderBy(asc(profiles.effectiveFrom), asc(profiles.updatedAt)),
    scope.rows(shoes).orderBy(asc(shoes.createdAt), asc(shoes.id)),
    // scope.query(): a count, which `rows()` would answer with every row. Held to the profile by `own()`.
    scope.query([exercises], (db, own) =>
      db.select({ n: count() }).from(exercises).where(own(exercises)),
    ),
  ]);
  return {
    mealTypes: types.map((t) => ({ id: t.id, name: t.name })),
    categories: categories.map((c) => ({
      id: c.id,
      name: c.name,
      valueType: c.valueType,
      perDay: c.perDay,
      archived: c.archived,
    })),
    birthDateOn: (day) => {
      let birth: string | null = null;
      for (const row of profileRows) {
        if (row.effectiveFrom <= day) birth = row.birthDate;
      }
      return birth;
    },
    shoeOf: (name) => {
      const key = name.trim().toLowerCase();
      return pairs.find((pair) => pair.name.trim().toLowerCase() === key)?.id ?? null;
    },
    ownExercises: ownExercises[0]?.n ?? 0,
  };
}

// ---------------------------------------------------------------------------
// A row as it will be written.

/**
 * One row of a working file: its place in the file, its day, the key a day
 * that already has one is found by, and the columns it is written with,
 * less its job. A diary row may carry the food made for it.
 */
export type PreparedRow = {
  line: number;
  day: string;
  key: string;
  values: Record<string, unknown>;
  food?: { id: string; values: Record<string, unknown> };
};

/** A new meal type or custom category an import makes before its rows. */
export type NewMealType = { id: string; name: string };
export type NewCategory = { id: string; name: string; unit: string; valueType: "number" | "text" };

/** What turning a row into columns needs besides the row. */
export type PrepareTools = {
  readonly jobId: string;
  /** When the job was made, in ms: the time part of IDs worked out from it. */
  readonly jobTime: number;
  readonly now: Date;
  readonly context: ImportContext;
  /** A diary meal name's type: the member's answer, or theirs by name. */
  readonly mealTypeOf: (name: string) => string | null;
  /** A custom category by name: the member's, or one the import makes. */
  readonly categoryOf: (
    name: string,
    unit: string,
    valueType: "number" | "text",
  ) => { id: string; perDay: string } | null;
  /** The member's time zone when the import was made (a workout file, T3.26). */
  readonly timeZone: string;
  /** A workout file's name answered: an exercise, "skip", or null with no answer (T3.26). */
  readonly exerciseOf: (name: string) => ExerciseMatch | "skip" | null;
  /** Whether one more exercise may be made from an exercises file, counting it if so (T3.26). */
  readonly exerciseRoom: () => boolean;
};

/**
 * An ID worked out from a seed, shaped as a UUIDv7 with the job's time, so
 * every stage gives the same one: the food made for a name, the group of a
 * logged meal's rows.
 */
export async function derivedId(seed: string, timeMs: number): Promise<string> {
  const digest = new Uint8Array(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(seed)),
  );
  const bytes = digest.slice(0, 16);
  let time = Math.floor(timeMs);
  for (let i = 5; i >= 0; i--) {
    bytes[i] = time % 256;
    time = Math.floor(time / 256);
  }
  bytes[6] = 0x70 | ((bytes[6] ?? 0) & 0x0f);
  bytes[8] = 0x80 | ((bytes[8] ?? 0) & 0x3f);
  const h = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/**
 * A diary row's snapshot and measure: the entry is what the row says, its
 * nutrients those of the amount logged, and its factor exactly 1, so the
 * totals are the row's to the last digit. A unit this app knows is kept; a
 * `portion` is a portion of the amount; any other word is counted ("2
 * slices"). Null when the amount cannot be a food's basis.
 */
export function diarySnapshot(row: DiaryRow): {
  snapshot: EntrySnapshot;
  measure: Measure;
  unitLabel: string;
  portionId: string | null;
} | null {
  const unit = row.unit.trim();
  const lower = unit.toLowerCase();
  const nutrients = row.nutrients as EntrySnapshot["nutrients"];
  let basis: FoodBasis;
  let measure: Measure;
  let portions: Portion[] = [];
  if (
    (MASS_UNITS as readonly string[]).includes(lower) ||
    (VOLUME_UNITS as readonly string[]).includes(lower)
  ) {
    const base = (MASS_UNITS as readonly string[]).includes(lower) ? "g" : "ml";
    measure = { kind: "unit", unit: lower as Extract<Measure, { kind: "unit" }>["unit"] };
    // The basis is the amount logged, in grams or millilitres, as `basisFactor()` works it out.
    basis = { amount: basisFactor({ amount: 1, unit: base }, [], row.amount, measure), unit: base };
  } else if (lower === "portion") {
    const id = newId();
    portions = [{ id, name: "portion", plural: "portions", size: 1, isDefault: true }];
    basis = { amount: row.amount, unit: "count", label: "portion", plural: "portions" };
    measure = { kind: "portion", id };
  } else {
    const label = lower === "count" ? "serving" : unit;
    basis = {
      amount: row.amount,
      unit: "count",
      label,
      plural: pluralOf(label),
    };
    measure = { kind: "count" };
  }
  if (!(basis.amount > 0) || basis.amount > LIMITS.basisAmount) return null;
  if (basisFactor(basis, portions, row.amount, measure) !== 1) return null;
  return {
    snapshot: { basis, nutrients, portions },
    measure,
    unitLabel: measure.kind === "unit" ? measure.unit : measure.kind,
    portionId: measure.kind === "portion" ? measure.id : null,
  };
}

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

type Prepared = { ok: true; row: PreparedRow } | { ok: false; reason: BadReason };

const ok = (row: PreparedRow): Prepared => ({ ok: true, row });
const bad = (reason: BadReason): Prepared => ({ ok: false, reason });
const empty = (text: string | null) => text ?? null;

/**
 * A row of the file, read and checked, as the columns it will be written
 * with, or why it cannot be imported: the rules a route holds a row to,
 * besides the file format's own (feature spec §18.2, §18.5).
 */
export async function prepareRow<F extends TransferFile>(
  kind: F,
  row: TransferRow<F>,
  line: number,
  tools: PrepareTools,
): Promise<Prepared> {
  const { now, context } = tools;
  switch (kind) {
    case "diary": {
      const r = row as DiaryRow;
      const mealTypeId = tools.mealTypeOf(r.meal);
      if (mealTypeId === null) return bad({ why: "missing", field: "meal" });
      const made = diarySnapshot(r);
      if (made === null) return bad({ why: "range", field: "amount" });
      const { snapshot } = made;
      const foodSeed = `${tools.jobId}\nfood\n${r.food.toLowerCase()}\n${(r.brand ?? "").toLowerCase()}`;
      const foodId = await derivedId(foodSeed, tools.jobTime);
      const { energy, protein, carbs, fat, ...others } = r.nutrients as NutrientAmounts;
      const mealLogId =
        r.fromMeal === null
          ? null
          : await derivedId(
              `${tools.jobId}\nmeal\n${r.date}\n${mealTypeId}\n${r.fromMeal}\n${r.mealServings}`,
              tools.jobTime,
            );
      return ok({
        line,
        day: r.date,
        key: r.date,
        values: {
          localDate: r.date,
          mealTypeId,
          // After the member's own entries on the day, in the file's order.
          sort: LIMITS.entriesPerDay + line,
          foodId,
          portionId: made.portionId,
          mealLogId,
          mealId: null,
          mealName: r.fromMeal,
          mealServings: r.mealServings,
          quantity: r.amount,
          unitLabel: made.unitLabel,
          factor: 1,
          name: r.food,
          brand: r.brand,
          basis: JSON.stringify(snapshot),
          energyKcal: energy ?? 0,
          proteinG: protein ?? null,
          carbsG: carbs ?? null,
          fatG: fat ?? null,
          note: r.note,
          loggedAt: r.loggedAt,
        },
        food: {
          id: foodId,
          values: {
            name: r.food,
            brand: r.brand,
            barcode: null,
            source: "custom",
            sourceId: null,
            visibility: "private",
            basisAmount: snapshot.basis.amount,
            basisUnit: snapshot.basis.unit,
            basisLabel: snapshot.basis.unit === "count" ? snapshot.basis.label : null,
            basisPlural: snapshot.basis.unit === "count" ? snapshot.basis.plural : null,
            energyKcal: energy ?? 0,
            proteinG: protein ?? null,
            carbsG: carbs ?? null,
            fatG: fat ?? null,
            nutrients: JSON.stringify(others),
            portions: JSON.stringify(snapshot.portions),
            notes: null,
          },
        },
      });
    }
    case "water": {
      const r = row as WaterRow;
      return ok({
        line,
        day: r.date,
        key: r.date,
        values: {
          localDate: r.date,
          amountMl: r.amountMl,
          containerId: null,
          loggedAt: r.loggedAt,
        },
      });
    }
    case "weight": {
      const r = row as WeightRow;
      if (isAhead(r.date, now)) return bad({ why: "date" });
      return ok({
        line,
        day: r.date,
        key: r.date,
        values: { localDate: r.date, weightKg: r.weightKg },
      });
    }
    case "measurements": {
      const r = row as MeasurementRow;
      if (isAhead(r.date, now)) return bad({ why: "date" });
      let kindKey: string;
      let once: string | null;
      if (r.kind !== null) {
        kindKey = r.kind;
        once = onceKey(r.kind);
        if (r.method !== null) {
          const birth = context.birthDateOn(r.date);
          // An estimate is an adult's (§22.3), as the measurements sheet has it.
          if (birth === null || !fastingOffered(birth, r.date)) return bad({ why: "estimate" });
        }
      } else {
        const category = tools.categoryOf(
          r.category ?? "",
          r.unit ?? "",
          r.text !== null ? "text" : "number",
        );
        if (category === null) return bad({ why: "missing", field: "category" });
        kindKey = `custom:${category.id}`;
        once = category.perDay === "one" ? kindKey : null;
      }
      return ok({
        line,
        day: r.date,
        key: `${r.date}\n${kindKey}`,
        values: {
          localDate: r.date,
          localTime: r.time,
          kind: kindKey,
          value: r.value,
          value2: r.value2,
          text: r.text,
          method: r.method,
          note: empty(r.note),
          onceKey: once,
        },
      });
    }
    case "sleep": {
      const r = row as SleepRow;
      if (isAhead(r.date, now) || !couldBeDayOf(r.date, r.endedAt)) return bad({ why: "date" });
      if (isLater(r.endedAt, now)) return bad({ why: "range", field: "ended_at" });
      const problem = checkSleep(r)[0];
      if (problem)
        return bad({ why: "range", field: problem.field === "stages" ? "stages" : "ended_at" });
      return ok({
        line,
        day: r.date,
        key: r.date,
        values: {
          localDate: r.date,
          startedAt: r.startedAt,
          endedAt: r.endedAt,
          asleepMinutes: r.asleepMinutes,
          awakeMinutes: r.awakeMinutes,
          lightMinutes: r.lightMinutes,
          deepMinutes: r.deepMinutes,
          remMinutes: r.remMinutes,
          stages: r.stages === null ? null : JSON.stringify(r.stages),
          note: empty(r.note),
        },
      });
    }
    case "mood": {
      const r = row as MoodRow;
      if (isAhead(r.date, now)) return bad({ why: "date" });
      return ok({
        line,
        day: r.date,
        key: r.date,
        values: {
          localDate: r.date,
          localTime: r.time,
          mood: r.mood,
          energy: r.energy,
          tags: JSON.stringify(r.tags ?? []),
          note: empty(r.note),
        },
      });
    }
    case "fasts": {
      const r = row as FastRow;
      if (isAhead(r.date, now) || !couldBeDayOf(r.date, r.startedAt)) return bad({ why: "date" });
      if (!fastingOffered(context.birthDateOn(r.date), r.date)) return bad({ why: "under18" });
      if (isLater(r.startedAt, now)) return bad({ why: "range", field: "started_at" });
      if (r.endedAt !== null && isLater(r.endedAt, now)) {
        return bad({ why: "range", field: "ended_at" });
      }
      return ok({
        line,
        day: r.date,
        key: r.date,
        values: {
          localDate: r.date,
          startedAt: r.startedAt,
          endedAt: r.endedAt,
          targetHours: r.targetHours,
          note: empty(r.note),
        },
      });
    }
    case "mindfulness": {
      const r = row as MindfulnessRow;
      if (isAhead(r.date, now)) return bad({ why: "date" });
      return ok({
        line,
        day: r.date,
        key: r.date,
        values: {
          localDate: r.date,
          localTime: r.time,
          minutes: r.minutes,
          kind: r.kind,
          note: empty(r.note),
        },
      });
    }
    case "foods": {
      const r = row as FoodFileRow;
      const { energy, protein, carbs, fat, ...others } = r.nutrients as NutrientAmounts;
      const portions = (r.portions ?? []).map((p) => ({ id: newId(), ...p }));
      return ok({
        line,
        // A food has no day: it is never skipped for one.
        day: "",
        key: "",
        values: {
          name: r.name,
          brand: r.brand,
          barcode: r.barcode,
          source: "custom",
          sourceId: null,
          visibility: "private",
          basisAmount: r.basisAmount,
          basisUnit: r.basisUnit,
          basisLabel: r.basisLabel,
          basisPlural: r.basisPlural,
          energyKcal: energy ?? 0,
          proteinG: protein ?? null,
          carbsG: carbs ?? null,
          fatG: fat ?? null,
          nutrients: JSON.stringify(others),
          portions: JSON.stringify(portions),
          notes: r.note,
        },
      });
    }
    case "workouts":
      return await prepareWorkoutRow(row as WorkoutSetFileRow, line, tools);
    case "activities":
      return prepareActivityRow(row as ActivityFileRow, line, {
        now,
        shoeOf: context.shoeOf,
      });
    case "exercises":
      return prepareExerciseRow(row as ExerciseFileRow, line, tools.exerciseRoom());
  }
  throw new Error(`Not a kind of file: ${kind}`);
}

/** Whether a name is one of the member's meal types, by name. */
export function mealTypeByName(context: ImportContext, name: string): string | null {
  return context.mealTypes.find((type) => sameName(type.name, name))?.id ?? null;
}

// ---------------------------------------------------------------------------
// Days that already have something (§31.4).

/** A day's key column for a kind, and the import job column. */
function dayColumns(kind: TransferFile): {
  table: SQLiteTable;
  day: SQLiteColumn;
  job: SQLiteColumn;
  kind?: SQLiteColumn;
  /** Rows that count as there: a deleted workout does not. */
  live?: SQL;
} {
  switch (kind) {
    case "diary":
      return { table: diaryEntries, day: diaryEntries.localDate, job: diaryEntries.importJobId };
    case "water":
      return { table: waterEntries, day: waterEntries.localDate, job: waterEntries.importJobId };
    case "weight":
      return { table: weightEntries, day: weightEntries.localDate, job: weightEntries.importJobId };
    case "measurements":
      return {
        table: measurements,
        day: measurements.localDate,
        job: measurements.importJobId,
        kind: measurements.kind,
      };
    case "sleep":
      return { table: sleepSessions, day: sleepSessions.localDate, job: sleepSessions.importJobId };
    case "mood":
      return { table: moodEntries, day: moodEntries.localDate, job: moodEntries.importJobId };
    case "fasts":
      return { table: fasts, day: fasts.localDate, job: fasts.importJobId };
    case "mindfulness":
      return {
        table: mindfulSessions,
        day: mindfulSessions.localDate,
        job: mindfulSessions.importJobId,
      };
    case "foods":
      return { table: foods, day: foods.createdAt, job: foods.importJobId };
    case "workouts":
      // "Days that already have something" is by workout (feature spec §74.2).
      return {
        table: workouts,
        day: workouts.localDate,
        job: workouts.importJobId,
        live: isNull(workouts.deletedAt) as SQL,
      };
    case "activities":
      return { table: activities, day: activities.localDate, job: activities.importJobId };
    case "exercises":
      return { table: exercises, day: exercises.createdAt, job: exercises.importJobId };
  }
}

/**
 * Of these days, the keys of those that already have a row of the kind
 * here, not counting rows this import wrote (a day, or a day and a
 * measurement's kind). A food has no day: none.
 */
export async function existingKeys(
  scope: Scope,
  kind: TransferFile,
  days: readonly string[],
  jobId: string,
): Promise<Set<string>> {
  if (kind === "foods" || kind === "exercises" || days.length === 0) return new Set();
  const c = dayColumns(kind);
  // scope.query(): a DISTINCT over the days asked, which `rows()` would
  // answer with every row of them. Held to the profile by `own()`.
  const found = await scope.query([c.table], (db, own) =>
    db
      .selectDistinct({ day: c.day, kind: c.kind ?? sql<string>`''` })
      .from(c.table)
      .where(
        and(
          own(c.table),
          sql`${c.day} IN (SELECT value FROM json_each(${JSON.stringify([...new Set(days)])}))`,
          or(isNull(c.job), ne(c.job, jobId)),
          c.live,
        ),
      ),
  );
  return new Set(found.map((row) => (c.kind ? `${row.day}\n${row.kind}` : String(row.day))));
}

// ---------------------------------------------------------------------------
// Writing.

/** The writes that make the new meal types and categories an import needs; made again, nothing. */
export async function importSetupWrites(
  scope: Scope,
  newTypes: readonly NewMealType[],
  newCategories: readonly NewCategory[],
  made: { jobId: string; exercises: readonly NewExercise[] } = { jobId: "", exercises: [] },
): Promise<Write[]> {
  const exerciseWrites = await newExerciseWrites(scope, made.jobId, made.exercises);
  if (newTypes.length === 0 && newCategories.length === 0) return exerciseWrites;
  const [types, categories] = await scope.read([
    scope.rows(mealTypes),
    scope.rows(measurementCategories),
  ]);
  const writes: Write[] = [];
  let typeSort = Math.max(-1, ...types.map((t) => t.sort)) + 1;
  for (const type of newTypes) {
    if (types.some((t) => t.id === type.id)) continue;
    writes.push(
      scope.insert(mealTypes, {
        id: type.id,
        name: type.name,
        systemKey: null,
        defaultTime: null,
        sort: typeSort++,
        hidden: false,
      }),
    );
  }
  let categorySort = Math.max(-1, ...categories.map((c) => c.sort)) + 1;
  for (const category of newCategories) {
    if (categories.some((c) => c.id === category.id)) continue;
    writes.push(
      scope.insert(measurementCategories, {
        id: category.id,
        name: category.name,
        unit: category.unit,
        valueType: category.valueType,
        // Several a day: an import does not decide which of a day's readings to keep.
        perDay: "many",
        sort: categorySort++,
        archived: false,
      }),
    );
  }
  return [...exerciseWrites, ...writes];
}

/**
 * The writes for a stage's rows, each naming its job, and, for a diary
 * whose member asked, a food for each different food, private to them (the
 * plan's decision 5). A row whose ID is there already, or which would break
 * a once-a-day key, is left as it is: a stage delivered twice writes once.
 * Answers the writes, which of them are the rows (the rest make foods).
 */
export function importRowWrites(
  scope: Scope,
  kind: TransferFile,
  jobId: string,
  rows: readonly (PreparedRow & { id: string })[],
  options: { makeFoods: boolean },
): { rowWrites: Write<{ id: string }[]>[]; foodWrites: Write<{ id: string }[]>[] } {
  const table = IMPORT_TABLES[kind];
  scope.mustWrite(table);
  if (kind === "workouts") {
    return {
      rowWrites: workoutImportWrites(scope, jobId, rows) as Write<{ id: string }[]>[],
      foodWrites: [],
    };
  }
  const foodsFor =
    kind === "diary" && options.makeFoods
      ? [...new Map(rows.flatMap((r) => (r.food ? [[r.food.id, r.food] as const] : []))).values()]
      : [];
  const foodWrites = scope.insertMany(
    foods,
    foodsFor.map((food) => ({ id: food.id, ...food.values, importJobId: jobId }) as never),
  ) as Write<{ id: string }[]>[];
  const now = new Date().toISOString();
  const values = rows.map((r) => {
    const v: Record<string, unknown> = { id: r.id, ...r.values, importJobId: jobId };
    if (kind === "diary") {
      v.loggedAt = v.loggedAt ?? now;
      // An entry links to a food only where the import made one (feature spec §31.5).
      if (!options.makeFoods) v.foodId = null;
    }
    if ((kind === "water" || kind === "weight") && v.loggedAt == null) v.loggedAt = now;
    return v;
  });
  // A once-a-day value already here is kept, and the file's is left (§31.4).
  const rowWrites = scope.insertMany(table, values as never, {
    onConflict: kind === "weight" || kind === "measurements" || kind === "fasts" ? "any" : "id",
  }) as Write<{ id: string }[]>[];
  return { rowWrites, foodWrites };
}

// ---------------------------------------------------------------------------
// What an import wrote, and undoing it.

/** The tables an import of a kind may have written: its own, and foods for a diary. */
function tablesOf(kind: TransferFile): TransferFile[] {
  return kind === "diary" ? ["diary", "foods"] : [kind];
}

/** How many rows naming an import there are, by table: what it wrote and has not been removed. */
export async function importedCounts(
  scope: Scope,
  kind: TransferFile,
  importId: string,
): Promise<{ rows: number; foods: number; edited: number }> {
  if (isTraining(kind)) return await trainingImportedCounts(scope, kind, importId);
  const counts = { rows: 0, foods: 0, edited: 0 };
  for (const file of tablesOf(kind)) {
    const c = dayColumns(file);
    const versionColumn = (c.table as unknown as { version: SQLiteColumn }).version;
    // scope.query(): counts, which `rows()` would answer with every row. Held to the profile by `own()`.
    const [all, edited] = await scope.read([
      scope.query([c.table], (db, own) =>
        db
          .select({ n: count() })
          .from(c.table)
          .where(and(own(c.table), eq(c.job, importId))),
      ),
      scope.query([c.table], (db, own) =>
        db
          .select({ n: count() })
          .from(c.table)
          .where(and(own(c.table), eq(c.job, importId), gt(versionColumn, 1))),
      ),
    ]);
    const n = all[0]?.n ?? 0;
    if (file === "foods" && kind !== "foods") counts.foods += n;
    else counts.rows += n;
    if (file === kind) counts.edited += edited[0]?.n ?? 0;
  }
  return counts;
}

/** Rows undone in one stage, at most. */
export const UNDO_ROWS = 500;

/**
 * Removes up to `UNDO_ROWS` rows an import wrote that the member has not
 * changed since (version 1), its own table first, then the foods it made.
 * A row changed between the read and the delete is kept. Answers the writes
 * for the stage's batch and how many rows they were read for: none when
 * nothing unchanged is left.
 */
export async function undoImportWrites(
  scope: Scope,
  kind: TransferFile,
  importId: string,
  afterFood: string | null,
): Promise<{ writes: Write<{ id: string }[]>[]; rows: number; afterFood: string | null }> {
  if (isTraining(kind)) {
    const page = await undoTrainingWrites(scope, kind, importId, afterFood);
    return { ...page, writes: page.writes as Write<{ id: string }[]>[] };
  }
  for (const file of tablesOf(kind)) {
    const c = dayColumns(file);
    const table = IMPORT_TABLES[file];
    scope.mustWrite(table);
    const version = (c.table as unknown as { version: SQLiteColumn; id: SQLiteColumn }).version;
    const idColumn = (c.table as unknown as { id: SQLiteColumn }).id;
    const page = await scope
      .rows(
        table,
        eq(c.job, importId),
        eq(version, 1),
        isNotNull(c.job),
        ...(file === "foods" && afterFood !== null ? [gt(idColumn, afterFood)] : []),
      )
      .orderBy(asc(idColumn))
      .limit(UNDO_ROWS);
    if (page.length === 0) continue;
    let ids = page.map((row) => (row as { id: string }).id);
    if (file !== "foods") {
      return {
        writes: [scope.removeMany(table, ids, eq(version, 1) as SQL)],
        rows: ids.length,
        afterFood,
      };
    }
    // A food the member has used since, in an entry of their own or as a
    // favourite, stays: removing it would unlink the entry and drop the star.
    const json = JSON.stringify(ids);
    const listed = sql`(SELECT value FROM json_each(${json}))`;
    const [used, starred] = await scope.read([
      scope
        .rows(
          diaryEntries,
          sql`${diaryEntries.foodId} IN ${listed}`,
          or(isNull(diaryEntries.importJobId), ne(diaryEntries.importJobId, importId)) as SQL,
        )
        // One row a food is enough to know it is used.
        .groupBy(diaryEntries.foodId),
      scope.rows(favorites, sql`${favorites.foodId} IN ${listed}`),
    ]);
    const keep = new Set([...used, ...starred].map((row) => row.foodId));
    ids = ids.filter((id) => !keep.has(id));
    return {
      writes: ids.length === 0 ? [] : [scope.removeMany(table, ids, eq(version, 1) as SQL)],
      rows: ids.length,
      afterFood: (page.at(-1) as { id: string }).id,
    };
  }
  return { writes: [], rows: 0, afterFood };
}
