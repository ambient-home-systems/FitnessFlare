import {
  BUILT_IN_NUTRIENT_KEYS,
  type BuiltInNutrientKey,
  type Pose,
  type TransferRow,
  withPlurals,
} from "@fitnessflare/schema";
import { and, asc, eq, gt, type SQL, sql } from "drizzle-orm";
import type { SQLiteColumn } from "drizzle-orm/sqlite-core";
import {
  assets,
  calculationSettings,
  customNutrients,
  foods,
  goalPresets,
  goalSets,
  meals,
  mealTypes,
  measurementCategories,
  memberSettings,
  profiles,
  progressPhotos,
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
