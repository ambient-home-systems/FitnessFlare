import {
  BUILT_IN_NUTRIENT_KEYS,
  type BuiltInNutrientKey,
  Equipment,
  ExerciseCategory,
  exerciseRef,
  MuscleList,
  type Pose,
  SetRecords,
  type Sport,
  type TransferRow,
  withPlurals,
} from "@fitnessflare/schema";
import { and, asc, count, eq, gt, isNotNull, type SQL, sql } from "drizzle-orm";
import type { SQLiteColumn } from "drizzle-orm/sqlite-core";
import {
  activities,
  assets,
  calculationSettings,
  customNutrients,
  exerciseSettings,
  exercises,
  fitnessTests,
  foods,
  goalPresets,
  goalSets,
  meals,
  mealTypes,
  measurementCategories,
  memberSettings,
  profiles,
  programEnrolments,
  progressPhotos,
  routines,
  shoes,
  trainingPlans,
  waterContainers,
  weeklyGoalPlans,
} from "../core/schema";
import type { ObjectWriter, Scope, Write } from "../core/scope";
import { nutrientsOf } from "./foods";

// The whole-profile export (T2.17, Phase 2 plan §7.5, feature spec §32):
// what it reads and the files it keeps. Everything is read through the
// member's own scope, with `rows()`, which reaches the profile's own rows
// alone: a household food or meal is in it only when the member made it.
// The CSV files are `transferRows()` (trends.ts); this file adds the foods,
// meals and settings, the photos, and the export's own assets.

/** Rows of a list read at once: a page, so a long list is never held whole. */
const PAGE = 500;

/** An asset an export keeps: a file being made (`export_work`), or the zip (`export`). */
export type ExportAssetKind = "export_work" | "export";

const inIds = (column: SQLiteColumn, ids: readonly string[]): SQL =>
  sql`${column} IN (SELECT value FROM json_each(${JSON.stringify(ids)}))`;

const nonEmpty = (text: string | null) => (text === null || text === "" ? null : text);

/**
 * The member's own foods as this app's CSV format holds them, a page at a
 * time in ID order. Only the built-in nutrients have columns; a member's own
 * nutrients travel in settings.json's list of them, not here.
 */
export async function* ownFoodRows(scope: Scope): AsyncGenerator<TransferRow<"foods">> {
  let after: string | null = null;
  for (;;) {
    const rows: (typeof foods.$inferSelect)[] = await scope
      .rows(foods, after === null ? undefined : gt(foods.id, after))
      .orderBy(asc(foods.id))
      .limit(PAGE);
    for (const row of rows) {
      const nutrients: Partial<Record<BuiltInNutrientKey, number>> = {};
      for (const [key, value] of Object.entries(nutrientsOf(row))) {
        if (
          (BUILT_IN_NUTRIENT_KEYS as readonly string[]).includes(key) &&
          typeof value === "number"
        )
          nutrients[key as BuiltInNutrientKey] = value;
      }
      const portions = withPlurals(JSON.parse(row.portions)).map(
        ({ name, plural, size, isDefault }) => ({ name, plural, size, isDefault }),
      );
      const counted = row.basisUnit === "count";
      yield {
        id: row.id,
        name: row.name,
        brand: nonEmpty(row.brand),
        barcode: nonEmpty(row.barcode),
        basisAmount: row.basisAmount,
        basisUnit: row.basisUnit as "g" | "ml" | "count",
        basisLabel: counted ? (row.basisLabel ?? "") : null,
        basisPlural: counted ? (row.basisPlural ?? row.basisLabel ?? "") : null,
        portions: portions.length === 0 ? null : portions,
        note: nonEmpty(row.notes),
        nutrients: nutrients as TransferRow<"foods">["nutrients"],
      };
    }
    if (rows.length < PAGE) return;
    after = rows[rows.length - 1]?.id ?? null;
  }
}

type StoredItem = {
  id: string;
  kind: "food" | "meal";
  foodId?: string;
  mealId?: string;
  name?: string;
  quantity: number;
  measure?: unknown;
};

/**
 * The member's own meals, as JSON, a page at a time. An item names its food
 * or meal only when the member made it, so that it can be found in the
 * export; an item from the household keeps its name only while the member
 * can still read it there, and one they cannot is left with neither (as
 * the meal screen shows it, T1.23).
 */
export async function* ownMeals(scope: Scope): AsyncGenerator<unknown> {
  let after: string | null = null;
  for (;;) {
    const rows: (typeof meals.$inferSelect)[] = await scope
      .rows(meals, after === null ? undefined : gt(meals.id, after))
      .orderBy(asc(meals.id))
      .limit(PAGE);
    const items = rows.map((row) => JSON.parse(row.items) as StoredItem[]);
    const foodIds = [...new Set(items.flat().flatMap((i) => (i.foodId ? [i.foodId] : [])))];
    const mealIds = [...new Set(items.flat().flatMap((i) => (i.mealId ? [i.mealId] : [])))];
    const [ownFoods, readFoods, ownMealRows, readMeals] =
      foodIds.length + mealIds.length === 0
        ? [[], [], [], []]
        : await scope.read([
            scope.rows(foods, inIds(foods.id, foodIds)),
            scope.library(foods, inIds(foods.id, foodIds)),
            scope.rows(meals, inIds(meals.id, mealIds)),
            scope.library(meals, inIds(meals.id, mealIds)),
          ]);
    const own = new Set([...ownFoods, ...ownMealRows].map((row) => row.id));
    const readable = new Set([...readFoods, ...readMeals].map((row) => row.id));
    for (const [index, row] of rows.entries()) {
      yield {
        id: row.id,
        name: row.name,
        note: nonEmpty(row.notes),
        private: row.visibility === "private",
        items: (items[index] ?? []).map((item) => {
          const ref = item.kind === "food" ? item.foodId : item.mealId;
          const known = ref !== undefined && readable.has(ref);
          return {
            kind: item.kind,
            ...(item.kind === "food"
              ? { foodId: ref !== undefined && own.has(ref) ? ref : null }
              : { mealId: ref !== undefined && own.has(ref) ? ref : null }),
            name: known ? (item.name ?? null) : null,
            quantity: item.quantity,
            ...(item.measure === undefined ? {} : { measure: item.measure }),
          };
        }),
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
      };
    }
    if (rows.length < PAGE) return;
    after = rows[rows.length - 1]?.id ?? null;
  }
}

/** Columns stored as JSON text, given back as JSON. */
const JSON_COLUMNS = new Set(["settings", "days", "nutrients"]);

/** A stored row as the export gives it: no member, no version, JSON read. */
function plain(row: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(row)) {
    if (key === "memberId" || key === "version") continue;
    out[key] = JSON_COLUMNS.has(key) && typeof value === "string" ? JSON.parse(value) : value;
  }
  return out;
}

/**
 * The member's goals and settings, as one object for settings.json: their
 * dated profile, settings, goals, presets, weekly plans and calculation
 * settings, their own nutrients, meal types, measurement categories and
 * water containers. Each list is short, and read once.
 */
export async function exportSettings(scope: Scope): Promise<Record<string, unknown>> {
  const [
    profileRows,
    settingsRows,
    goalRows,
    presetRows,
    planRows,
    calculationRows,
    nutrientRows,
    mealTypeRows,
    categoryRows,
    containerRows,
  ] = await scope.read([
    scope.rows(profiles).orderBy(asc(profiles.effectiveFrom), asc(profiles.id)),
    scope.rows(memberSettings).orderBy(asc(memberSettings.id)),
    scope.rows(goalSets).orderBy(asc(goalSets.effectiveFrom), asc(goalSets.id)),
    scope.rows(goalPresets).orderBy(asc(goalPresets.presetId), asc(goalPresets.effectiveFrom)),
    scope.rows(weeklyGoalPlans).orderBy(asc(weeklyGoalPlans.effectiveFrom)),
    scope.rows(calculationSettings).orderBy(asc(calculationSettings.effectiveFrom)),
    scope.rows(customNutrients).orderBy(asc(customNutrients.sort), asc(customNutrients.id)),
    scope.rows(mealTypes).orderBy(asc(mealTypes.sort), asc(mealTypes.id)),
    scope
      .rows(measurementCategories)
      .orderBy(asc(measurementCategories.sort), asc(measurementCategories.id)),
    scope.rows(waterContainers).orderBy(asc(waterContainers.sort), asc(waterContainers.id)),
  ]);
  return {
    ...(await exportTraining(scope)),
    profile: profileRows.map(plain),
    settings: settingsRows.map(plain)[0]?.settings ?? null,
    goals: goalRows.map(plain),
    presets: presetRows.map(plain),
    weeklyPlans: planRows.map(plain),
    calculationSettings: calculationRows.map(plain),
    nutrients: nutrientRows.map(plain),
    mealTypes: mealTypeRows.map(plain),
    measurementCategories: categoryRows.map(plain),
    waterContainers: containerRows.map(plain),
  };
}

/**
 * Training's lists for settings.json (feature spec §74.3): routines, plans,
 * the member's settings for exercises, shoes, fitness test results and run
 * programs with what was done. Training settings and zones are in the
 * member's settings already. Each list is short, and read once.
 */
async function exportTraining(scope: Scope): Promise<Record<string, unknown>> {
  const [routineRows, planRows, settingRows, shoeRows, testRows, programRows] = await scope.read([
    scope.rows(routines).orderBy(asc(routines.name), asc(routines.id)),
    scope.rows(trainingPlans).orderBy(asc(trainingPlans.startsOn), asc(trainingPlans.id)),
    scope.rows(exerciseSettings).orderBy(asc(exerciseSettings.exerciseRef)),
    scope.rows(shoes).orderBy(asc(shoes.createdAt), asc(shoes.id)),
    scope.rows(fitnessTests).orderBy(asc(fitnessTests.localDate), asc(fitnessTests.id)),
    scope
      .rows(programEnrolments)
      .orderBy(asc(programEnrolments.startsOn), asc(programEnrolments.id)),
  ]);
  return {
    routines: routineRows.map(plain),
    trainingPlans: planRows.map(plain),
    exerciseSettings: settingRows.map(plain),
    shoes: shoeRows.map(plain),
    fitnessTests: testRows.map(plain),
    programs: programRows.map(plain),
  };
}

/**
 * The member's own exercises as this app's CSV format holds them, archived
 * ones too, a page at a time in ID order. Each is named by its reference,
 * which the workouts file's `exercise_id` carries (T3.26).
 */
export async function* ownExerciseRows(scope: Scope): AsyncGenerator<TransferRow<"exercises">> {
  let after: string | null = null;
  for (;;) {
    const rows: (typeof exercises.$inferSelect)[] = await scope
      .rows(exercises, after === null ? undefined : gt(exercises.id, after))
      .orderBy(asc(exercises.id))
      .limit(PAGE);
    for (const row of rows) {
      const muscles = (text: string) => {
        const parsed = MuscleList.safeParse(JSON.parse(text));
        return parsed.success && parsed.data.length > 0 ? parsed.data : null;
      };
      yield {
        id: exerciseRef("own", row.id),
        name: row.name,
        category: ExerciseCategory.parse(row.category),
        equipment: Equipment.parse(row.equipment),
        records: SetRecords.parse(row.records),
        primaryMuscles: muscles(row.primaryMuscles),
        secondaryMuscles: muscles(row.secondaryMuscles),
        instructions: nonEmpty(row.instructions),
      };
    }
    if (rows.length < PAGE) return;
    after = (rows[rows.length - 1] as { id: string }).id;
  }
}

/** An activity's track as an export holds it: what its GPX file is written from. */
export type ExportTrack = {
  id: string;
  localDate: string;
  startedAt: string;
  name: string | null;
  sport: Sport;
  trackAssetId: string;
};

/** An activity holds a track an export writes when it has one with any place. */
const exportedTrack = () => and(isNotNull(activities.trackAssetId), eq(activities.hasPlaces, true));

/** How many tracks "Include tracks" would add (feature spec §74.3). */
export async function trackCount(scope: Scope): Promise<number> {
  // scope.query(): a count, which `rows()` would answer with every row. Held to the profile by `own()`.
  const [found] = await scope.query([activities], (db, own) =>
    db
      .select({ n: count() })
      .from(activities)
      .where(and(own(activities), exportedTrack())),
  );
  return found?.n ?? 0;
}

/** The member's activities with a track, a page at a time in (day, ID) order, after `after`. */
export async function exportTrackPage(
  scope: Scope,
  after: { localDate: string; id: string } | null,
): Promise<ExportTrack[]> {
  const rows = await scope
    .rows(
      activities,
      exportedTrack(),
      after === null
        ? undefined
        : sql`(${activities.localDate}, ${activities.id}) > (${after.localDate}, ${after.id})`,
    )
    .orderBy(asc(activities.localDate), asc(activities.id))
    .limit(TRACK_PAGE);
  return rows.map((row) => ({
    id: row.id,
    localDate: row.localDate,
    startedAt: row.startedAt,
    name: row.name,
    sport: row.sport as Sport,
    trackAssetId: row.trackAssetId as string,
  }));
}

/** Tracks read at once: each is read whole when it is written. */
export const TRACK_PAGE = 50;

/** A stored track's compressed bytes as a stream, or null when it is gone. */
export async function trackContent(
  scope: Scope,
  assetId: string,
): Promise<ReadableStream<Uint8Array> | null> {
  const row = await scope.rows(assets, eq(assets.id, assetId), eq(assets.status, "stored")).get();
  if (row?.kind !== "track") return null;
  const object = await scope.getObject(assets, assetId);
  return object === null ? null : object.body;
}

/** A progress photo as an export holds it: the image as it was sent. */
export type ExportPhoto = { id: string; localDate: string; pose: Pose; assetId: string };

/** The member's photos, a page at a time in (day, pose, ID) order, after `after`'s ID. */
export async function exportPhotoPage(
  scope: Scope,
  after: { localDate: string; id: string } | null,
): Promise<ExportPhoto[]> {
  const rows = await scope
    .rows(
      progressPhotos,
      after === null
        ? undefined
        : sql`(${progressPhotos.localDate}, ${progressPhotos.id}) > (${after.localDate}, ${after.id})`,
    )
    .orderBy(asc(progressPhotos.localDate), asc(progressPhotos.id))
    .limit(PAGE);
  return rows.map((row) => ({
    id: row.id,
    localDate: row.localDate,
    pose: row.pose as Pose,
    assetId: row.assetId,
  }));
}

/** How many progress photos the member has, for "Include progress photos" (§32). */
export async function photoCount(scope: Scope): Promise<number> {
  // A member has at most three a day: a short list, read once.
  return (await scope.rows(progressPhotos)).length;
}

/** A stored image's bytes and type, or null when it is gone. */
export async function photoContent(
  scope: Scope,
  assetId: string,
): Promise<{ body: ReadableStream<Uint8Array>; contentType: string } | null> {
  const row = await scope.rows(assets, eq(assets.id, assetId), eq(assets.status, "stored")).get();
  if (!row) return null;
  const object = await scope.getObject(assets, assetId);
  if (object === null) return null;
  return { body: object.body, contentType: row.contentType ?? "application/octet-stream" };
}

/**
 * Starts one of an export's files, written in parts (`writeObject()`): its
 * length is not known until it is written. The row is made by
 * `exportAssetWrite()` in the stage's own batch, after the object is
 * whole; an object whose batch then fails has no row, and the daily sweep
 * removes it.
 */
export async function startExportObject(scope: Scope, id: string): Promise<ObjectWriter> {
  scope.mustWrite(assets);
  return await scope.writeObject(assets, id);
}

/** The row of an export's file, for the stage's own batch. */
export function exportAssetWrite(
  scope: Scope,
  id: string,
  kind: ExportAssetKind,
  stored: { bytes: number; sha256: string },
): Write {
  scope.mustWrite(assets);
  return scope.insert(assets, {
    id,
    kind,
    contentType: kind === "export" ? "application/zip" : "application/octet-stream",
    bytes: stored.bytes,
    sha256: stored.sha256,
    status: "stored",
  });
}

/** One of an export's own assets, with its object's bytes, or null when it is gone. */
export async function exportObject(
  scope: Scope,
  id: string,
  kind: ExportAssetKind,
): Promise<{ bytes: number; createdAt: string; body: ReadableStream<Uint8Array> } | null> {
  const row = await scope.rows(assets, eq(assets.id, id), eq(assets.kind, kind)).get();
  if (row?.status !== "stored") return null;
  const object = await scope.getObject(assets, id);
  if (object === null) return null;
  return { bytes: row.bytes, createdAt: row.createdAt, body: object.body };
}

/** An export's zip as its row holds it, without its bytes, or null when it is gone. */
export async function exportFile(
  scope: Scope,
  id: string,
): Promise<{ bytes: number; createdAt: string } | null> {
  const row = await scope.rows(assets, and(eq(assets.id, id), eq(assets.kind, "export"))).get();
  return row && row.status === "stored" ? { bytes: row.bytes, createdAt: row.createdAt } : null;
}

/** Removes an export's assets, rows and objects; one already gone is skipped. */
export async function removeExportAssets(scope: Scope, ids: readonly string[]): Promise<void> {
  scope.mustWrite(assets);
  for (const id of ids) {
    const row = await scope.rows(assets, eq(assets.id, id)).get();
    if (row && row.kind !== "export" && row.kind !== "export_work") continue;
    if (row) await scope.write([scope.remove(assets, id)]);
    await scope.removeObject(assets, id);
  }
}
