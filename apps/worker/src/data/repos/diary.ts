import {
  type AdaptiveWindow,
  adaptiveWindowRange,
  basisFactor,
  basisWithPlural,
  type CreateDiaryEntryRequest,
  type CreateMealTypeRequest,
  type CustomNutrient,
  type DayExercise,
  type DayGoal,
  DEFAULT_CALCULATION_SETTINGS,
  DEFAULT_MEAL_TYPES,
  type DiaryEntry,
  EntrySnapshot,
  energyTarget,
  LIMITS,
  type MealType,
  type Measure,
  macroGrams,
  NEW_MEMBER_GOAL,
  type NutrientAmounts,
  newId,
  type RestoreDiaryEntry,
  type Sex,
  scaleNutrients,
  type UpdateDiaryEntryRequest,
  type UpdateMealTypeRequest,
  type WaterContainer,
  type WaterEntry,
  withPlurals,
} from "@fitnessflare/schema";
import { and, asc, desc, eq, gte, isNull, lte, sql } from "drizzle-orm";
import { IdempotencyKeyTaken } from "../core/errors";
import {
  calculationSettings,
  customNutrients,
  diaryEntries,
  foods,
  goalPresets,
  goalSets,
  meals,
  mealTypes,
  profiles,
  waterContainers,
  waterEntries,
  weeklyGoalPlans,
  weightEntries,
} from "../core/schema";
import type { Scope, Write } from "../core/scope";
import {
  type ExerciseActivityRow,
  type ExerciseWorkoutRow,
  exerciseByDay,
  exerciseQueries,
} from "./exerciseEnergy";
import { basisOf, type FoodRow, foodRow, measureOfEntry, portionsOf } from "./foods";
import {
  type CalculationRow,
  type GoalRow,
  goalFor,
  type PlanRow,
  type PresetRow,
  presetsFrom,
  toCalculation,
  toGoal,
  toPlan,
  withOwnNutrients,
} from "./goals";
import { bodyFatOnQuery, restingEnergyOnQuery } from "./measurements";

/**
 * The energy logged on each day of a range that has any, oldest first: what
 * the adaptive estimate reads (T2.16, Phase 2 plan §9). An aggregate, which
 * `rows()` cannot express, so it is a `scope.query()`: `own()` keeps the
 * entries to this profile, and its matrix case is in
 * `test/goals/adaptive.test.ts`. The day view and Trends both read it.
 */
export function dailyEnergyQuery(scope: Scope, from: string, to: string) {
  return scope.query([diaryEntries], (db, own) =>
    db
      .select({
        date: diaryEntries.localDate,
        kcal: sql<number>`total(${diaryEntries.energyKcal})`,
      })
      .from(diaryEntries)
      .where(
        and(own(diaryEntries), gte(diaryEntries.localDate, from), lte(diaryEntries.localDate, to)),
      )
      .groupBy(diaryEntries.localDate)
      .orderBy(asc(diaryEntries.localDate)),
  );
}

/** The adaptive estimate's window for a day: the energy logged and the weights of the 28 days before. */
function adaptiveReads(scope: Scope, localDate: string) {
  const { from, to } = adaptiveWindowRange(localDate);
  return [
    dailyEnergyQuery(scope, from, to),
    scope
      .rows(weightEntries, gte(weightEntries.localDate, from), lte(weightEntries.localDate, to))
      .orderBy(asc(weightEntries.localDate)),
  ] as const;
}

import { keepNutrients, ownCustomKeys, sortCustomNutrients } from "./nutrients";
import { type CreateResult, sortContainers, toWaterEntry, type UpdateResult } from "./water";

// Meal types, diary entries and the day (implementation plan §6.2, §6.4;
// T1.10). A diary entry is a snapshot of what was eaten: its totals come from
// its own copy of the food, so editing or deleting the food changes no entry.

type MealTypeRow = typeof mealTypes.$inferSelect;
type EntryRow = typeof diaryEntries.$inferSelect;

function toMealType(row: MealTypeRow): MealType {
  return {
    id: row.id,
    name: row.name,
    systemKey: (row.systemKey as MealType["systemKey"]) ?? null,
    defaultTime: row.defaultTime,
    sort: row.sort,
    hidden: row.hidden,
    version: row.version,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function snapshotOf(row: EntryRow): EntrySnapshot {
  // An entry logged before plurals (T1.6) is read with the guess; its
  // snapshot is never rewritten.
  const stored = JSON.parse(row.basis) as {
    basis: Parameters<typeof basisWithPlural>[0];
    portions: Parameters<typeof withPlurals>[0];
  };
  return EntrySnapshot.parse({
    ...stored,
    basis: basisWithPlural(stored.basis),
    portions: withPlurals(stored.portions ?? []),
  });
}

/** What an entry comes to: its snapshot's nutrients times its factor. */
function totalsOf(snapshot: EntrySnapshot, factor: number): NutrientAmounts {
  return scaleNutrients(snapshot.nutrients as NutrientAmounts, factor);
}

/** The foods and meals of the household library that this profile can see now. */
type Visible = { foods: ReadonlySet<string>; meals: ReadonlySet<string> };

/**
 * Which of the entries' foods and meals the member can see now (T1.23). An
 * entry links to its food or meal only then (feature spec §3.5): a food made
 * private by its maker since is not named, so its ID does not say it is
 * still there.
 */
async function visibleOf(scope: Scope, rows: readonly EntryRow[]): Promise<Visible> {
  const foodIds = new Set(rows.flatMap((row) => (row.foodId ? [row.foodId] : [])));
  const mealIds = new Set(rows.flatMap((row) => (row.mealId ? [row.mealId] : [])));
  const [foodRows, mealRows] = await Promise.all([
    foodIds.size > 0 ? scope.library(foods, inIds(foods.id, foodIds)) : Promise.resolve([]),
    mealIds.size > 0 ? scope.library(meals, inIds(meals.id, mealIds)) : Promise.resolve([]),
  ]);
  return {
    foods: new Set(foodRows.map((row) => row.id)),
    meals: new Set(mealRows.map((row) => row.id)),
  };
}

/** Entries as the API gives them, each linked only to a food or meal the member can see. */
async function linked(scope: Scope, rows: readonly EntryRow[]): Promise<DiaryEntry[]> {
  const visible = await visibleOf(scope, rows);
  return rows.map((row) => toEntry(row, visible));
}

function toEntry(row: EntryRow, visible: Visible): DiaryEntry {
  const snapshot = snapshotOf(row);
  return {
    id: row.id,
    localDate: row.localDate,
    mealTypeId: row.mealTypeId,
    sort: row.sort,
    foodId: row.foodId !== null && visible.foods.has(row.foodId) ? row.foodId : null,
    mealLogId: row.mealLogId,
    meal:
      row.mealName !== null
        ? {
            id: row.mealId !== null && visible.meals.has(row.mealId) ? row.mealId : null,
            name: row.mealName,
            servings: row.mealServings ?? 1,
          }
        : null,
    name: row.name,
    brand: row.brand,
    quantity: row.quantity,
    measure: measureOfEntry(row),
    factor: row.factor,
    snapshot,
    // Cast: the schema types the record by its key strings; the amounts are the same.
    totals: totalsOf(snapshot, row.factor) as DiaryEntry["totals"],
    note: row.note,
    loggedAt: row.loggedAt,
    version: row.version,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/** The columns a measure is stored in. */
function measureColumns(measure: Measure) {
  return measure.kind === "portion"
    ? { unitLabel: "portion", portionId: measure.id }
    : measure.kind === "count"
      ? { unitLabel: "count", portionId: null }
      : { unitLabel: measure.unit, portionId: null };
}

/** The four totals kept in columns, so reports can sum them; unknown stays null. */
function totalColumns(totals: NutrientAmounts) {
  return {
    energyKcal: totals.energy ?? 0,
    proteinG: totals.protein ?? null,
    carbsG: totals.carbs ?? null,
    fatG: totals.fat ?? null,
  };
}

// Meal types

/** The writes that make a new member's four meal types (feature spec §4.1). */
function defaultMealTypes(scope: Scope): Write<MealTypeRow[]>[] {
  return DEFAULT_MEAL_TYPES.map((type, sort) =>
    scope.insert(
      mealTypes,
      {
        id: newId(),
        name: type.name,
        systemKey: type.key,
        defaultTime: type.time,
        sort,
        hidden: false,
      },
      // Two first requests at once make the four once: the member's key per type is unique.
      { onConflict: "any" },
    ),
  );
}

function sortTypes(rows: MealTypeRow[]): MealType[] {
  return rows
    .map(toMealType)
    .sort((a, b) => a.sort - b.sort || a.createdAt.localeCompare(b.createdAt));
}

/**
 * The member's meal types, in their order. The first time, with a credential
 * that may write, the four built-in ones are made; a read-only one sees none
 * until then.
 */
export async function listMealTypes(scope: Scope): Promise<MealType[]> {
  const rows = await scope.rows(mealTypes);
  return sortTypes(await withDefaults(scope, rows));
}

async function withDefaults(scope: Scope, rows: MealTypeRow[]): Promise<MealTypeRow[]> {
  if (rows.some((row) => row.systemKey !== null) || !scope.canWrite("meal_types")) return rows;
  const [first, ...rest] = defaultMealTypes(scope);
  if (!first) return rows;
  await scope.write([first, ...rest]);
  return await scope.rows(mealTypes);
}

export async function getMealType(scope: Scope, id: string): Promise<MealType | null> {
  const row = await scope.rows(mealTypes, eq(mealTypes.id, id)).get();
  return row ? toMealType(row) : null;
}

export type MealTypeRefusal = { refused: "too_many" | "built_in" | "in_use"; entries?: number };

export async function createMealType(
  scope: Scope,
  input: CreateMealTypeRequest,
): Promise<CreateResult<MealType> | MealTypeRefusal> {
  scope.mustWrite(mealTypes);
  const existing = await listMealTypes(scope);
  const same = existing.find((type) => type.id === input.id);
  if (same) return { existing: same };
  if (existing.length >= LIMITS.mealTypes) return { refused: "too_many" };
  const [inserted] = await scope.write([
    scope.insert(mealTypes, {
      id: input.id,
      name: input.name,
      systemKey: null,
      defaultTime: input.defaultTime,
      sort: input.sort,
      hidden: false,
    }),
  ]);
  const made = inserted[0];
  return made ? { created: toMealType(made) } : { idTaken: true };
}

export async function updateMealType(
  scope: Scope,
  id: string,
  input: UpdateMealTypeRequest,
): Promise<UpdateResult<MealType> | MealTypeRefusal> {
  scope.mustWrite(mealTypes);
  const current = await getMealType(scope, id);
  if (!current) return null;
  if (current.systemKey !== null && input.name !== undefined && input.name !== current.name) {
    return { refused: "built_in" };
  }
  const [updated] = await scope.write([
    scope.update(mealTypes, id, input.version, {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.defaultTime !== undefined ? { defaultTime: input.defaultTime } : {}),
      ...(input.sort !== undefined ? { sort: input.sort } : {}),
      ...(input.hidden !== undefined ? { hidden: input.hidden } : {}),
    }),
  ]);
  const row = updated[0];
  if (row) return { updated: toMealType(row) };
  return { stale: (await getMealType(scope, id)) ?? current };
}

/**
 * Deletes a meal type the member made (feature spec §13.3). With entries, it
 * needs `move` (to another of their meal types, keeping every entry) or
 * `delete` (the entries too), all in one batch. Built-in ones cannot go.
 */
/**
 * How many entries a meal type of the member's has, for the question asked
 * before deleting it (feature spec §13.3); null when it is not theirs.
 */
export async function mealTypeEntryCount(scope: Scope, id: string): Promise<number | null> {
  if (!(await getMealType(scope, id))) return null;
  const entries = await scope.rows(diaryEntries, eq(diaryEntries.mealTypeId, id));
  return entries.length;
}

export async function deleteMealType(
  scope: Scope,
  id: string,
  then: { entries?: "move" | "delete" | undefined; to?: string | undefined },
): Promise<{ deleted: true } | MealTypeRefusal | null> {
  scope.mustWrite(mealTypes);
  const current = await getMealType(scope, id);
  if (!current) {
    // Gone, or not the member's: nothing changes, but a read-only credential is still refused.
    await scope.write([scope.remove(mealTypes, id)]);
    return { deleted: true };
  }
  if (current.systemKey !== null) return { refused: "built_in" };
  const entries = await scope.rows(diaryEntries, eq(diaryEntries.mealTypeId, id));
  if (entries.length > 0 && then.entries === undefined) {
    return { refused: "in_use", entries: entries.length };
  }
  if (then.entries === "move") {
    if (then.to === id || !(then.to && (await getMealType(scope, then.to)))) return null;
  }
  const writes: Write[] = entries.map((entry) =>
    then.entries === "move" && then.to
      ? scope.update(diaryEntries, entry.id, entry.version, { mealTypeId: then.to })
      : scope.remove(diaryEntries, entry.id),
  );
  // The entries move or go first: the meal type cannot go while one names it.
  const all: [...Write[], Write] = [...writes, scope.remove(mealTypes, id)];
  // Cast: a list ending in one write has at least one, as write() needs.
  await scope.write(all as unknown as [Write, ...Write[]]);
  return { deleted: true };
}

// Entries

export async function getDiaryEntry(scope: Scope, id: string): Promise<DiaryEntry | null> {
  const row = await scope.rows(diaryEntries, eq(diaryEntries.id, id)).get();
  return row ? ((await linked(scope, [row]))[0] ?? null) : null;
}

/** A day's entries, in the member's order. */
export async function listDiaryEntries(scope: Scope, localDate: string): Promise<DiaryEntry[]> {
  const rows = await scope
    .rows(diaryEntries, eq(diaryEntries.localDate, localDate))
    .orderBy(asc(diaryEntries.sort), asc(diaryEntries.loggedAt));
  return await linked(scope, rows);
}

export type EntryRefusal = {
  refused: "no_food" | "no_meal_type" | "bad_measure" | "day_full";
};

/** How many entries a day has: the next one's place, and the cap's count. */
export async function countOn(scope: Scope, localDate: string): Promise<number> {
  const rows = await scope.rows(diaryEntries, eq(diaryEntries.localDate, localDate));
  return rows.length;
}

/**
 * The columns an entry copies from a food as it is now (§6.2): its name,
 * brand and snapshot, the measure, the factor of the basis, and the four
 * totals. Null when the measure does not fit the food. Shared with logging a
 * meal (T1.11), so a food comes to the same however it was logged.
 */
export function entryOf(food: FoodRow, quantity: number, measure: Measure, loggedBy: string) {
  const basis = basisOf(food);
  const portions = portionsOf(food);
  const stated = JSON.parse(food.nutrients) as NutrientAmounts;
  const nutrients: NutrientAmounts = {
    // Another member's custom nutrients are not copied: they are theirs alone (feature spec §13.4).
    ...(food.ownerMemberId === loggedBy ? stated : keepNutrients(stated, new Set())),
    energy: food.energyKcal,
    ...(food.proteinG !== null ? { protein: food.proteinG } : {}),
    ...(food.carbsG !== null ? { carbs: food.carbsG } : {}),
    ...(food.fatG !== null ? { fat: food.fatG } : {}),
  };
  const factor = basisFactor(basis, portions, quantity, measure);
  if (!Number.isFinite(factor) || factor <= 0) return null;
  const snapshot: EntrySnapshot = {
    basis,
    nutrients: nutrients as EntrySnapshot["nutrients"],
    portions,
  };
  return {
    foodId: food.id,
    quantity,
    ...measureColumns(measure),
    factor,
    name: food.name,
    brand: food.brand,
    basis: JSON.stringify(snapshot),
    ...totalColumns(scaleNutrients(nutrients, factor)),
  };
}

/**
 * Logs a food from the library with the client's ID: copies the food as it
 * is now into the entry, and works out its totals from that copy. Sending it
 * again answers the entry already made.
 */
export async function createDiaryEntry(
  scope: Scope,
  input: CreateDiaryEntryRequest,
): Promise<CreateResult<DiaryEntry> | EntryRefusal> {
  scope.mustWrite(diaryEntries);
  const same = await getDiaryEntry(scope, input.id);
  if (same) return { existing: same };
  const [food, type, count] = await Promise.all([
    foodRow(scope, input.foodId),
    getMealType(scope, input.mealTypeId),
    countOn(scope, input.localDate),
  ]);
  if (!food) return { refused: "no_food" };
  if (!type) return { refused: "no_meal_type" };
  if (count >= LIMITS.entriesPerDay) return { refused: "day_full" };

  const copied = entryOf(food, input.quantity, input.measure, scope.profileId);
  if (copied === null) return { refused: "bad_measure" };
  const [inserted] = await scope.write([
    scope.insert(diaryEntries, {
      id: input.id,
      localDate: input.localDate,
      mealTypeId: input.mealTypeId,
      sort: count,
      mealLogId: null,
      mealId: null,
      mealName: null,
      mealServings: null,
      ...copied,
      note: input.note,
      loggedAt: new Date().toISOString(),
    }),
  ]);
  const made = inserted[0];
  if (made) return { created: (await linked(scope, [made]))[0] as DiaryEntry };
  const existing = await getDiaryEntry(scope, input.id);
  return existing ? { existing } : { idTaken: true };
}

/**
 * Changes an entry (feature spec §3.5). A new amount or measure is worked out
 * from the entry's own snapshot, never from the food as it is now.
 */
export async function updateDiaryEntry(
  scope: Scope,
  id: string,
  input: UpdateDiaryEntryRequest,
): Promise<UpdateResult<DiaryEntry> | EntryRefusal> {
  scope.mustWrite(diaryEntries);
  const row = await scope.rows(diaryEntries, eq(diaryEntries.id, id)).get();
  if (!row) return null;
  if (input.mealTypeId !== undefined && !(await getMealType(scope, input.mealTypeId))) {
    return { refused: "no_meal_type" };
  }
  const snapshot = snapshotOf(row);
  const quantity = input.quantity ?? row.quantity;
  const measure = input.measure ?? measureOfEntry(row);
  const factor = basisFactor(snapshot.basis, snapshot.portions, quantity, measure);
  if (!Number.isFinite(factor) || factor <= 0) return { refused: "bad_measure" };

  const [updated] = await scope.write([
    scope.update(diaryEntries, id, input.version, {
      ...(input.localDate !== undefined ? { localDate: input.localDate } : {}),
      ...(input.mealTypeId !== undefined ? { mealTypeId: input.mealTypeId } : {}),
      ...(input.note !== undefined ? { note: input.note } : {}),
      quantity,
      ...measureColumns(measure),
      factor,
      ...totalColumns(totalsOf(snapshot, factor)),
    }),
  ]);
  const changed = updated[0];
  const [entry] = await linked(scope, [changed ?? row]);
  return changed ? { updated: entry as DiaryEntry } : { stale: entry as DiaryEntry };
}

/** Deletes an entry. Deleting one already gone changes nothing. */
export async function deleteDiaryEntry(scope: Scope, id: string): Promise<void> {
  scope.mustWrite(diaryEntries);
  await scope.write([scope.remove(diaryEntries, id)]);
}

/** `column IN (the IDs)`, the list passed as one JSON parameter (CLAUDE.md: at most 100 bound). */
function inIds(
  column: typeof diaryEntries.id | typeof foods.id | typeof meals.id,
  ids: Iterable<string>,
) {
  return sql`${column} IN (SELECT value FROM json_each(${JSON.stringify([...ids])}))`;
}

/**
 * Puts deleted entries back as they were (Undo, feature spec §3.5), each with
 * its own ID: its snapshot, logged meal, place and note, never the food as it
 * is now. Totals are worked out again from the snapshot. An entry still there
 * is left as it is, so sending it again changes nothing. A food or meal the
 * member can no longer see is not linked again, and another member's custom
 * nutrients are left out of the snapshot, as when it was logged.
 */
export async function restoreDiaryEntries(
  scope: Scope,
  entries: RestoreDiaryEntry[],
): Promise<DiaryEntry[] | EntryRefusal> {
  scope.mustWrite(diaryEntries);
  const ids = entries.map((entry) => entry.id);
  const foodIds = entries.flatMap((entry) => (entry.foodId ? [entry.foodId] : []));
  const mealIds = entries.flatMap((entry) => (entry.meal?.id ? [entry.meal.id] : []));
  const [present, types, seenFoods, seenMeals, own] = await Promise.all([
    scope.rows(diaryEntries, inIds(diaryEntries.id, ids)),
    scope.rows(mealTypes),
    foodIds.length > 0 ? scope.library(foods, inIds(foods.id, foodIds)) : Promise.resolve([]),
    mealIds.length > 0 ? scope.library(meals, inIds(meals.id, mealIds)) : Promise.resolve([]),
    ownCustomKeys(scope),
  ]);
  const there = new Set(present.map((row) => row.id));
  const typeIds = new Set(types.map((row) => row.id));
  const foodsSeen = new Set(seenFoods.map((row) => row.id));
  const mealsSeen = new Set(seenMeals.map((row) => row.id));
  const missing = entries.filter((entry) => !there.has(entry.id));
  if (missing.some((entry) => !typeIds.has(entry.mealTypeId))) return { refused: "no_meal_type" };

  const adding = new Map<string, number>();
  for (const entry of missing) adding.set(entry.localDate, (adding.get(entry.localDate) ?? 0) + 1);
  for (const [date, count] of adding) {
    if ((await countOn(scope, date)) + count > LIMITS.entriesPerDay) return { refused: "day_full" };
  }

  const writes = [];
  for (const entry of missing) {
    const snapshot: EntrySnapshot = {
      ...entry.snapshot,
      nutrients: keepNutrients(
        entry.snapshot.nutrients as NutrientAmounts,
        own,
      ) as EntrySnapshot["nutrients"],
    };
    const factor = basisFactor(snapshot.basis, snapshot.portions, entry.quantity, entry.measure);
    if (!Number.isFinite(factor) || factor <= 0) return { refused: "bad_measure" };
    writes.push(
      scope.insert(
        diaryEntries,
        {
          id: entry.id,
          localDate: entry.localDate,
          mealTypeId: entry.mealTypeId,
          sort: entry.sort,
          foodId: entry.foodId && foodsSeen.has(entry.foodId) ? entry.foodId : null,
          mealLogId: entry.mealLogId,
          mealId: entry.meal?.id && mealsSeen.has(entry.meal.id) ? entry.meal.id : null,
          mealName: entry.meal?.name ?? null,
          mealServings: entry.meal?.servings ?? null,
          quantity: entry.quantity,
          ...measureColumns(entry.measure),
          factor,
          name: entry.name,
          brand: entry.brand,
          basis: JSON.stringify(snapshot),
          ...totalColumns(totalsOf(snapshot, factor)),
          note: entry.note,
          loggedAt: entry.loggedAt,
        },
        { onConflict: "any" },
      ),
    );
  }
  const [first, ...rest] = writes;
  if (first) await scope.write([first, ...rest]);
  const rows = await scope.rows(diaryEntries, inIds(diaryEntries.id, ids));
  return await linked(scope, rows);
}

// The day

export type Day = {
  date: string;
  mealTypes: MealType[];
  entries: DiaryEntry[];
  water: { entries: WaterEntry[]; totalMl: number; containers: WaterContainer[] };
  totals: NutrientAmounts;
  goal: DayGoal;
  customNutrients: CustomNutrient[];
};

/** Every nutrient summed over the entries. Summed on read; nothing is kept to drift. */
function sum(entries: DiaryEntry[]): NutrientAmounts {
  const out: NutrientAmounts = {};
  for (const entry of entries) {
    for (const [key, value] of Object.entries(entry.totals) as [keyof NutrientAmounts, number][]) {
      out[key] = (out[key] ?? 0) + value;
    }
  }
  return out;
}

/**
 * Everything Today shows for a day (§6.4), in at most two batches: one read
 * of the meal types, entries, water, and everything the day's goal and
 * target come from, each as it was that day; and, the very first time, one
 * write that makes the four built-in meal types.
 */
export async function dayView(scope: Scope, localDate: string): Promise<Day> {
  const [
    typeRows,
    entryRows,
    waterRows,
    containerRows,
    customRows,
    profileRows,
    weightRows,
    calculationRows,
    usualRows,
    dayGoalRows,
    planRows,
    presetRows,
    bodyFatRows,
    restingRows,
    windowDays,
    windowWeights,
    exerciseActivities,
    exerciseWorkouts,
  ] = await scope.read([
    scope.rows(mealTypes),
    scope
      .rows(diaryEntries, eq(diaryEntries.localDate, localDate))
      .orderBy(asc(diaryEntries.sort), asc(diaryEntries.loggedAt)),
    scope
      .rows(waterEntries, eq(waterEntries.localDate, localDate))
      .orderBy(asc(waterEntries.loggedAt), asc(waterEntries.id)),
    scope.rows(waterContainers),
    scope.rows(customNutrients),
    scope
      .rows(profiles, lte(profiles.effectiveFrom, localDate))
      .orderBy(desc(profiles.effectiveFrom), desc(profiles.updatedAt))
      .limit(1),
    scope
      .rows(weightEntries, lte(weightEntries.localDate, localDate))
      .orderBy(desc(weightEntries.localDate))
      .limit(1),
    scope
      .rows(calculationSettings, lte(calculationSettings.effectiveFrom, localDate))
      .orderBy(desc(calculationSettings.effectiveFrom), desc(calculationSettings.updatedAt))
      .limit(1),
    scope
      .rows(goalSets, isNull(goalSets.forDate), lte(goalSets.effectiveFrom, localDate))
      .orderBy(desc(goalSets.effectiveFrom), desc(goalSets.updatedAt))
      .limit(1),
    scope.rows(goalSets, eq(goalSets.forDate, localDate)).limit(1),
    scope
      .rows(weeklyGoalPlans, lte(weeklyGoalPlans.effectiveFrom, localDate))
      .orderBy(desc(weeklyGoalPlans.effectiveFrom), desc(weeklyGoalPlans.updatedAt))
      .limit(1),
    scope.rows(goalPresets, lte(goalPresets.effectiveFrom, localDate)),
    bodyFatOnQuery(scope, localDate),
    restingEnergyOnQuery(scope, localDate),
    ...adaptiveReads(scope, localDate),
    ...exerciseQueries(scope, localDate, localDate),
  ]);
  let types = typeRows as MealTypeRow[];
  if (!types.some((row) => row.systemKey !== null) && scope.canWrite("meal_types")) {
    const [first, ...rest] = defaultMealTypes(scope);
    if (first) {
      const made = await scope.write([first, ...rest]);
      types = [...types, ...made.flat()];
    }
  }
  // A custom nutrient the member has deleted is not shown again (feature spec §13.4).
  const custom = sortCustomNutrients(customRows as (typeof customNutrients.$inferSelect)[]);
  const own = new Set(custom.map((nutrient) => nutrient.key));
  const entries = (await linked(scope, entryRows as EntryRow[])).map((entry) => ({
    ...entry,
    totals: keepNutrients(entry.totals, own),
    snapshot: { ...entry.snapshot, nutrients: keepNutrients(entry.snapshot.nutrients, own) },
  }));
  const water = (waterRows as (typeof waterEntries.$inferSelect)[]).map(toWaterEntry);

  return {
    date: localDate,
    mealTypes: sortTypes(types),
    entries,
    water: {
      entries: water,
      totalMl: water.reduce((total, entry) => total + entry.amountMl, 0),
      containers: sortContainers(containerRows as (typeof waterContainers.$inferSelect)[]),
    },
    totals: sum(entries),
    goal: dayGoal(localDate, own, {
      profile: (profileRows as (typeof profiles.$inferSelect)[])[0] ?? null,
      weight: (weightRows as (typeof weightEntries.$inferSelect)[])[0] ?? null,
      calculation: (calculationRows as CalculationRow[])[0] ?? null,
      usual: (usualRows as GoalRow[])[0] ?? null,
      day: (dayGoalRows as GoalRow[])[0] ?? null,
      plan: (planRows as PlanRow[])[0] ?? null,
      presets: presetRows as PresetRow[],
      bodyFat: (bodyFatRows as { value: number | null }[])[0]?.value ?? null,
      measuredResting: measuredOf(
        (restingRows as { localDate: string; value: number | null }[])[0],
      ),
      adaptive: {
        days: windowDays as { date: string; kcal: number }[],
        weights: (windowWeights as (typeof weightEntries.$inferSelect)[]).map((row) => ({
          date: row.localDate,
          kg: row.weightKg,
        })),
      },
      exercise: exerciseByDay(
        exerciseActivities as ExerciseActivityRow[],
        exerciseWorkouts as ExerciseWorkoutRow[],
      )(localDate),
    }),
    customNutrients: custom,
  };
}

/**
 * The adaptive estimate's inputs for a day, read as the day view reads them:
 * the 28 days before it and the latest resting energy reading (T2.16), and
 * the day's training (T3.20). The calculation settings route sends them, so
 * the phone's live breakdown is the day view's.
 */
export async function adaptiveInputsOn(scope: Scope, localDate: string) {
  const [restingRows, days, weights, activityRows, workoutRows] = await scope.read([
    restingEnergyOnQuery(scope, localDate),
    ...adaptiveReads(scope, localDate),
    ...exerciseQueries(scope, localDate, localDate),
  ]);
  return {
    window: {
      days: days as { date: string; kcal: number }[],
      weights: (weights as (typeof weightEntries.$inferSelect)[]).map((row) => ({
        date: row.localDate,
        kg: row.weightKg,
      })),
    },
    measuredResting: measuredOf((restingRows as { localDate: string; value: number | null }[])[0]),
    exercise: exerciseByDay(
      activityRows as ExerciseActivityRow[],
      workoutRows as ExerciseWorkoutRow[],
    )(localDate),
  };
}

/** The rows in force on a day that its goal and target come from. */
export type GoalInputs = {
  profile: typeof profiles.$inferSelect | null;
  /** The latest weight on or before the day. */
  weight: Pick<typeof weightEntries.$inferSelect, "weightKg"> | null;
  calculation: CalculationRow | null;
  usual: GoalRow | null;
  day: GoalRow | null;
  plan: PlanRow | null;
  /** Every preset version from on or before the day; `presetsFrom()` picks each one's. */
  presets: PresetRow[];
  /** The latest body fat on or before the day, in percent (T2.5). */
  bodyFat: number | null;
  /** The latest measured resting energy on or before the day (T2.16). */
  measuredResting: { date: string; kcal: number } | null;
  /** The 28 days before the day, for the adaptive estimate (T2.16). */
  adaptive: AdaptiveWindow | null;
  /** The day's activities and finished workouts, for earning exercise energy back (T3.20). */
  exercise: DayExercise | null;
};

/** A resting energy reading as the target reads it, or null. */
export function measuredOf(
  row: { localDate: string; value: number | null } | undefined | null,
): { date: string; kcal: number } | null {
  return row && row.value !== null ? { date: row.localDate, kcal: row.value } : null;
}

/**
 * The day's goal, where it came from, its energy target and its macros in
 * grams, from the rows in force on the day (T1.14). The target is the shared
 * `energyTarget()`, the same function the screens run. Trends (T2.8) calls
 * it for each day of a range, with the rows in force on each.
 */
export function dayGoal(localDate: string, own: ReadonlySet<string>, rows: GoalInputs): DayGoal {
  const chosen = goalFor(
    localDate,
    {
      day: rows.day ? toGoal(rows.day) : null,
      plan: rows.plan ? toPlan(rows.plan) : null,
      presets: presetsFrom(rows.presets, localDate),
      usual: rows.usual ? toGoal(rows.usual) : null,
    },
    NEW_MEMBER_GOAL,
  );
  const values = withOwnNutrients(chosen.values, own);
  const energy = energyTarget({
    day: localDate,
    birthDate: rows.profile?.birthDate ?? null,
    sex: (rows.profile?.sex as Sex | null | undefined) ?? null,
    heightCm: rows.profile?.heightCm ?? null,
    weightKg: rows.weight?.weightKg ?? null,
    bodyFatPercent: rows.bodyFat,
    settings: rows.calculation
      ? toCalculation(rows.calculation).settings
      : DEFAULT_CALCULATION_SETTINGS,
    energy: values.energy,
    adaptive: rows.adaptive,
    measuredResting: rows.measuredResting,
    exercise: rows.exercise,
    // A preset's day from the weekly plan is neither earned back on nor shifted (§73.2, §73.3).
    fromPreset: chosen.source.kind === "weekly",
  });
  return { values, source: chosen.source, energy, macros: macroGrams(values, energy.target) };
}

/**
 * Copies another day's entries into a day (feature spec §3.8), with their
 * notes, in one batch with the command's idempotency key, so sending it twice
 * copies once. It adds and never replaces; water is not copied.
 */
export async function copyDay(
  scope: Scope,
  localDate: string,
  from: string,
  onlyMealTypes: string[] | undefined,
  key: string,
): Promise<{ entries: DiaryEntry[] } | EntryRefusal> {
  scope.mustWrite(diaryEntries);
  const route = `POST /days/${localDate}/copy`;
  const done = await scope.recall(key, route);
  if (done) return await entriesById(scope, (done.body as { ids: string[] }).ids);

  const [sources, count] = await Promise.all([
    scope
      .rows(
        diaryEntries,
        eq(diaryEntries.localDate, from),
        onlyMealTypes
          ? sql`${diaryEntries.mealTypeId} IN (SELECT value FROM json_each(${JSON.stringify(onlyMealTypes)}))`
          : undefined,
      )
      .orderBy(asc(diaryEntries.sort)),
    countOn(scope, localDate),
  ]);
  if (count + sources.length > LIMITS.entriesPerDay) return { refused: "day_full" };

  const now = new Date().toISOString();
  // A logged meal copied stays one group on the new day, with an ID of its own.
  const groups = new Map<string, string>();
  const groupOf = (id: string | null) => {
    if (id === null) return null;
    const known = groups.get(id) ?? newId();
    groups.set(id, known);
    return known;
  };
  const copies = sources.map((source, index) => {
    const { id: _id, memberId: _m, createdAt: _c, updatedAt: _u, version: _v, ...rest } = source;
    return {
      ...rest,
      id: newId(),
      mealLogId: groupOf(rest.mealLogId),
      localDate,
      sort: count + index,
      loggedAt: now,
    };
  });
  const ids = copies.map((copy) => copy.id);
  const all: [...Write[], Write] = [
    ...copies.map((copy) => scope.insert(diaryEntries, copy)),
    scope.remember(key, route, 200, { ids }),
  ];
  return await writeCommand(scope, all, key, route, ids);
}

/**
 * Writes a command's rows with its idempotency key's answer, in one batch,
 * and answers the entries it made. When another send with the same key was
 * written first, this one wrote nothing: the answer is the first's entries
 * (T1.23).
 */
export async function writeCommand(
  scope: Scope,
  all: [...Write[], Write],
  key: string,
  route: string,
  ids: string[],
): Promise<{ entries: DiaryEntry[] }> {
  try {
    // Cast: a list ending in one write has at least one, as write() needs.
    await scope.write(all as unknown as [Write, ...Write[]]);
  } catch (error) {
    if (!(error instanceof IdempotencyKeyTaken)) throw error;
    const first = await scope.recall(key, route);
    if (first === null) throw error;
    return await entriesById(scope, (first.body as { ids: string[] }).ids);
  }
  return await entriesById(scope, ids);
}

export async function entriesById(scope: Scope, ids: string[]): Promise<{ entries: DiaryEntry[] }> {
  if (ids.length === 0) return { entries: [] };
  const rows = await scope
    .rows(
      diaryEntries,
      sql`${diaryEntries.id} IN (SELECT value FROM json_each(${JSON.stringify(ids)}))`,
    )
    .orderBy(asc(diaryEntries.sort));
  return { entries: await linked(scope, rows) };
}
