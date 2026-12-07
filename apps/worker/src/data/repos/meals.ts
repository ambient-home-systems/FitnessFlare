import {
  addDays,
  basisFactor,
  type CreateMealRequest,
  type DiaryEntry,
  type Food,
  LIMITS,
  type LogMealRequest,
  type Meal,
  type MealItem,
  type MealItemInput,
  type Measure,
  newId,
  type UpdateMealRequest,
} from "@fitnessflare/schema";
import { asc, desc, eq, gte, type SQL, sql } from "drizzle-orm";
import { diaryEntries, foods, mealFavorites, meals } from "../core/schema";
import type { Scope, Write } from "../core/scope";
import { countOn, entriesById, entryOf, getMealType, writeCommand } from "./diary";
import { basisOf, type FoodRow, favouriteIds, portionsOf, toFood } from "./foods";
import type { CreateResult } from "./water";

// Meals (implementation plan §6.2, feature spec §9; T1.11). A meal is in the
// household library, read through `scope.library()` like a food, and written
// by its maker alone. Its items are a JSON list on the row, as a food's
// portions are: each names a food or a meal by ID, with the name it had when
// the meal was saved. Whether an item is still available is found when the
// meal is read: its food or meal is gone, or another member made it private,
// and the library no longer gives it. Nothing another member does rewrites
// this member's meal.

type MealRow = typeof meals.$inferSelect;

/** An item as stored: the member's input and the name it had when saved. */
type StoredItem =
  | (Extract<MealItemInput, { kind: "food" }> & { name: string })
  | (Extract<MealItemInput, { kind: "meal" }> & { name: string });

function itemsOf(row: Pick<MealRow, "items">): StoredItem[] {
  return JSON.parse(row.items) as StoredItem[];
}

/** `column IN (the IDs)`, the list passed as one JSON parameter (CLAUDE.md: at most 100 bound). */
function inIds(column: SQL | typeof foods.id | typeof meals.id, ids: Iterable<string>): SQL {
  return sql`${column} IN (SELECT value FROM json_each(${JSON.stringify([...ids])}))`;
}

async function mealFavouriteIds(scope: Scope): Promise<Set<string>> {
  const rows = await scope.rows(mealFavorites);
  return new Set(rows.map((row) => row.mealId));
}

/**
 * Turns meal rows into meals with their items as they are now: every inner
 * meal to the third level and every food, read through the library, a level
 * at a time. An inner meal past the third level, or one that holds a meal
 * above it, is given as unavailable: the rules refuse both on saving, but
 * a member can only check the meals they can see.
 */
async function resolve(scope: Scope, roots: MealRow[]): Promise<Meal[]> {
  const mealRows = new Map(roots.map((row) => [row.id, row]));
  const foodIds = new Set<string>();
  let level = roots;
  for (let depth = 1; depth <= LIMITS.mealDepth && level.length > 0; depth++) {
    const wanted = new Set<string>();
    for (const row of level) {
      for (const item of itemsOf(row)) {
        if (item.kind === "food") foodIds.add(item.foodId);
        else if (!mealRows.has(item.mealId)) wanted.add(item.mealId);
      }
    }
    if (depth === LIMITS.mealDepth || wanted.size === 0) break;
    level = await scope.library(meals, inIds(meals.id, wanted));
    for (const row of level) mealRows.set(row.id, row);
  }
  const [foodRows, starredFoods, starredMeals] = await Promise.all([
    foodIds.size > 0 ? scope.library(foods, inIds(foods.id, foodIds)) : Promise.resolve([]),
    favouriteIds(scope),
    mealFavouriteIds(scope),
  ]);
  const foodsById = new Map(foodRows.map((row) => [row.id, toFood(row, scope, starredFoods)]));

  const build = (row: MealRow, depth: number, above: ReadonlySet<string>): Meal => {
    const mine = row.ownerMemberId === scope.profileId;
    return {
      id: row.id,
      mine,
      visibility: row.visibility === "private" ? "private" : "household",
      name: row.name,
      note: row.notes,
      items: itemsOf(row).map((item): MealItem => {
        if (item.kind === "food") {
          const food = foodsById.get(item.foodId) ?? null;
          // In another member's meal, a food the caller cannot open is not named (T1.23).
          if (food === null && !mine) return { ...item, foodId: null, name: null, food };
          return { ...item, food };
        }
        const inner = mealRows.get(item.mealId);
        if (inner === undefined && !mine) return { ...item, mealId: null, name: null, meal: null };
        const fits = inner && depth < LIMITS.mealDepth && !above.has(item.mealId);
        return {
          ...item,
          meal: fits ? build(inner, depth + 1, new Set([...above, item.mealId])) : null,
        };
      }),
      favourite: starredMeals.has(row.id),
      version: row.version,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  };
  return roots.map((row) => build(row, 1, new Set([row.id])));
}

/** How many levels a meal has: 1 for a meal of foods alone. An unavailable inner meal counts as none. */
export function mealDepth(meal: Meal): number {
  let deepest = 0;
  for (const item of meal.items) {
    if (item.kind === "meal" && item.meal) deepest = Math.max(deepest, mealDepth(item.meal));
  }
  return deepest + 1;
}

/** Whether a meal holds `id`, itself included, at any depth. */
export function holdsMeal(meal: Meal, id: string): boolean {
  return (
    meal.id === id ||
    meal.items.some(
      (item) => item.kind === "meal" && item.meal !== null && holdsMeal(item.meal, id),
    )
  );
}

/** Which of the library a list shows (feature spec §7). */
export type MealWhose = "all" | "mine" | "household" | "favourites";

/** The member's meals and the household's, by name; at most 200. */
export async function listMeals(scope: Scope, whose: MealWhose = "all"): Promise<Meal[]> {
  const filter =
    whose === "mine"
      ? eq(meals.ownerMemberId, scope.profileId)
      : whose === "household"
        ? sql`${meals.ownerMemberId} <> ${scope.profileId}`
        : whose === "favourites"
          ? inIds(meals.id, await mealFavouriteIds(scope))
          : undefined;
  const rows = await scope
    .library(meals, filter)
    .orderBy(asc(meals.name), asc(meals.id))
    .limit(200);
  return await resolve(scope, rows);
}

/** One meal the member may read: their own, or the household's. Null otherwise. */
export async function getMeal(scope: Scope, id: string): Promise<Meal | null> {
  const row = await scope.library(meals, eq(meals.id, id)).get();
  if (!row) return null;
  return (await resolve(scope, [row]))[0] ?? null;
}

export type MealRefusal = {
  refused: /** An item names a food or a meal the member cannot see. */
    | "no_item"
    /** An item's measure does not fit its food. */
    | "bad_measure"
    /** The meal would hold itself, directly or through another. */
    | "itself"
    /** The meal, or one that holds it, would be more than three levels deep. */
    | "depth";
};

/**
 * How many levels of meals the member can see sit above `id`: 0 when no
 * meal they can see holds it.
 */
function levelsAbove(id: string, all: MealRow[]): number {
  const holders = new Map<string, string[]>();
  for (const row of all) {
    for (const item of itemsOf(row)) {
      if (item.kind !== "meal") continue;
      holders.set(item.mealId, [...(holders.get(item.mealId) ?? []), row.id]);
    }
  }
  const climb = (at: string, seen: ReadonlySet<string>): number => {
    let most = 0;
    for (const holder of holders.get(at) ?? []) {
      if (seen.has(holder)) continue;
      most = Math.max(most, 1 + climb(holder, new Set([...seen, holder])));
    }
    return most;
  };
  return climb(id, new Set([id]));
}

/**
 * Checks a meal's items as the member sent them (feature spec §9.2) and
 * gives them as stored, each with its name now. An item the member can no
 * longer see is kept only if the meal already had it, as it was: the editor
 * offers to remove it, and saving without doing so changes nothing about it.
 */
async function checkItems(
  scope: Scope,
  mealId: string,
  input: MealItemInput[],
  stored: StoredItem[],
): Promise<{ items: StoredItem[] } | MealRefusal> {
  const foodIds = input.flatMap((item) => (item.kind === "food" ? [item.foodId] : []));
  const mealIds = input.flatMap((item) => (item.kind === "meal" ? [item.mealId] : []));
  if (mealIds.includes(mealId)) return { refused: "itself" };
  const [foodRows, innerRows, everyMeal] = await Promise.all([
    foodIds.length > 0 ? scope.library(foods, inIds(foods.id, foodIds)) : Promise.resolve([]),
    mealIds.length > 0 ? scope.library(meals, inIds(meals.id, mealIds)) : Promise.resolve([]),
    mealIds.length > 0 ? scope.library(meals) : Promise.resolve([]),
  ]);
  const foodsById = new Map(foodRows.map((row) => [row.id, row]));
  const inner = new Map((await resolve(scope, innerRows)).map((meal) => [meal.id, meal]));
  const kept = (item: MealItemInput) =>
    stored.find(
      (was) =>
        was.id === item.id &&
        was.kind === item.kind &&
        (was.kind === "food"
          ? item.kind === "food" && was.foodId === item.foodId
          : item.kind === "meal" && was.mealId === item.mealId),
    );

  const items: StoredItem[] = [];
  let height = 1;
  for (const item of input) {
    if (item.kind === "food") {
      const food = foodsById.get(item.foodId);
      if (food) {
        const factor = basisFactor(basisOf(food), portionsOf(food), item.quantity, item.measure);
        if (!Number.isFinite(factor) || factor <= 0) return { refused: "bad_measure" };
        items.push({ ...item, name: food.name });
        continue;
      }
    } else {
      const meal = inner.get(item.mealId);
      if (meal) {
        if (holdsMeal(meal, mealId)) return { refused: "itself" };
        height = Math.max(height, 1 + mealDepth(meal));
        items.push({ ...item, name: meal.name });
        continue;
      }
    }
    const was = kept(item);
    if (!was) return { refused: "no_item" };
    items.push({ ...item, name: was.name });
  }
  if (height > 1 && levelsAbove(mealId, everyMeal) + height > LIMITS.mealDepth) {
    return { refused: "depth" };
  }
  return { items };
}

/** Saves a meal with the client's ID. Sending it again answers the meal already made. */
export async function createMeal(
  scope: Scope,
  input: CreateMealRequest,
): Promise<CreateResult<Meal> | MealRefusal> {
  scope.mustWrite(meals);
  const same = await getMeal(scope, input.id);
  if (same) return { existing: same };
  const checked = await checkItems(scope, input.id, input.items, []);
  if ("refused" in checked) return checked;
  const [inserted] = await scope.write([
    scope.insert(meals, {
      id: input.id,
      name: input.name,
      notes: input.note,
      visibility: input.visibility,
      items: JSON.stringify(checked.items),
    }),
  ]);
  const made = inserted[0];
  if (made) return { created: (await resolve(scope, [made]))[0] as Meal };
  const existing = await getMeal(scope, input.id);
  return existing ? { existing } : { idTaken: true };
}

export type MealChange =
  | { updated: Meal }
  | { stale: Meal }
  /** The meal is the household's: the member may read it and not change it. */
  | { notMine: true }
  | MealRefusal
  | null;

/**
 * Changes a meal the member made, if still at the version read. It logs the
 * new items from then on; entries already logged keep what they were.
 */
export async function updateMeal(
  scope: Scope,
  id: string,
  input: UpdateMealRequest,
): Promise<MealChange> {
  scope.mustWrite(meals);
  const own = await scope.rows(meals, eq(meals.id, id)).get();
  if (!own) {
    // Not theirs: a read-only credential is still refused, and nothing changes.
    await scope.write([scope.update(meals, id, input.version, {})]);
    return (await getMeal(scope, id)) ? { notMine: true } : null;
  }
  const checked = await checkItems(scope, id, input.items, itemsOf(own));
  if ("refused" in checked) return checked;
  const [updated] = await scope.write([
    scope.update(meals, id, input.version, {
      name: input.name,
      notes: input.note,
      visibility: input.visibility,
      items: JSON.stringify(checked.items),
    }),
  ]);
  const row = updated[0];
  if (row) return { updated: (await resolve(scope, [row]))[0] as Meal };
  const current = await getMeal(scope, id);
  return current ? { stale: current } : null;
}

/**
 * The writes that take a food or a meal out of the member's own meals
 * (feature spec §7): each meal that holds it loses the item and moves to its
 * next version. Other members' meals are not touched: there it becomes an
 * item that is no longer available.
 */
async function leaveOwnMeals(
  scope: Scope,
  gone: { foodId: string } | { mealId: string },
): Promise<Write[]> {
  const holds = (item: StoredItem) =>
    "foodId" in gone
      ? item.kind === "food" && item.foodId === gone.foodId
      : item.kind === "meal" && item.mealId === gone.mealId;
  const own = await scope.rows(meals);
  return own
    .filter((row) => itemsOf(row).some(holds))
    .map((row) =>
      scope.update(meals, row.id, row.version, {
        items: JSON.stringify(itemsOf(row).filter((item) => !holds(item))),
      }),
    );
}

/** How many of the member's own meals hold a food: what deleting it would change. */
export async function mealsHoldingFood(scope: Scope, foodId: string): Promise<number> {
  const own = await scope.rows(meals);
  return own.filter((row) =>
    itemsOf(row).some((item) => item.kind === "food" && item.foodId === foodId),
  ).length;
}

/**
 * Deletes a food the member made, in one batch with taking it out of their
 * own meals. Entries logged from it keep their snapshot; favourites of it go
 * with it. Deleting one already gone, or the household's, changes nothing.
 */
export async function deleteFood(scope: Scope, id: string): Promise<void> {
  scope.mustWrite(foods);
  const own = await scope.rows(foods, eq(foods.id, id)).get();
  const leaving = own ? await leaveOwnMeals(scope, { foodId: id }) : [];
  await scope.write([...leaving, scope.remove(foods, id)] as unknown as [Write, ...Write[]]);
}

/** Deletes a meal the member made, and takes it out of their own meals, in one batch. */
export async function deleteMeal(scope: Scope, id: string): Promise<void> {
  scope.mustWrite(meals);
  const own = await scope.rows(meals, eq(meals.id, id)).get();
  const leaving = own ? await leaveOwnMeals(scope, { mealId: id }) : [];
  await scope.write([...leaving, scope.remove(meals, id)] as unknown as [Write, ...Write[]]);
}

/** The foods a meal logs at `servings` (feature spec §9.3): each food item once, inner meals' included, unavailable ones skipped. */
function leavesOf(
  meal: Meal,
  servings: number,
): { food: Food; quantity: number; measure: Measure }[] {
  return meal.items.flatMap((item) => {
    if (item.kind === "food") {
      return item.food
        ? [{ food: item.food, quantity: item.quantity * servings, measure: item.measure }]
        : [];
    }
    return item.meal ? leavesOf(item.meal, item.quantity * servings) : [];
  });
}

export type LogMealRefusal = {
  refused: "no_meal_type" | "day_full" | "nothing_to_log";
};

/**
 * Logs a meal (feature spec §9.3): one entry per food it holds at any depth,
 * each a snapshot of the food as it is now, at its amount times the
 * servings, grouped by one `meal_log_id` and named after the meal. Every
 * entry and the idempotency key's answer are one batch, so the meal is
 * logged whole or not at all, and once however often it is sent. A food
 * whose measure no longer fits it (its portion was removed) is skipped, as
 * an unavailable one is.
 */
export async function logMeal(
  scope: Scope,
  mealId: string,
  input: LogMealRequest,
  key: string,
): Promise<{ entries: DiaryEntry[] } | LogMealRefusal | null> {
  scope.mustWrite(diaryEntries);
  const route = `POST /meals/${mealId}/log`;
  const done = await scope.recall(key, route);
  if (done) return await entriesById(scope, (done.body as { ids: string[] }).ids);

  const [meal, type, count] = await Promise.all([
    getMeal(scope, mealId),
    getMealType(scope, input.mealTypeId),
    countOn(scope, input.localDate),
  ]);
  if (!meal) return null;
  if (!type) return { refused: "no_meal_type" };
  const leaves = leavesOf(meal, input.servings);
  const rows: FoodRow[] =
    leaves.length > 0
      ? await scope.library(foods, inIds(foods.id, new Set(leaves.map((leaf) => leaf.food.id))))
      : [];
  const byId = new Map(rows.map((row) => [row.id, row]));
  const copies = leaves.flatMap((leaf) => {
    const row = byId.get(leaf.food.id);
    const copied = row ? entryOf(row, leaf.quantity, leaf.measure, scope.profileId) : null;
    return copied ? [copied] : [];
  });
  if (copies.length === 0) return { refused: "nothing_to_log" };
  if (count + copies.length > LIMITS.entriesPerDay) return { refused: "day_full" };

  const mealLogId = newId();
  const now = new Date().toISOString();
  const ids = copies.map(() => newId());
  const all: [...Write[], Write] = [
    ...copies.map((copied, index) =>
      scope.insert(diaryEntries, {
        id: ids[index] as string,
        localDate: input.localDate,
        mealTypeId: input.mealTypeId,
        sort: count + index,
        mealLogId,
        mealId: meal.id,
        mealName: meal.name,
        mealServings: input.servings,
        ...copied,
        note: null,
        loggedAt: now,
      }),
    ),
    scope.remember(key, route, 201, { ids }),
  ];
  return await writeCommand(scope, all, key, route, ids);
}

/**
 * Meals the member logged in the 30 days to `today` (feature spec §4.2), most
 * recent first, each once, with the servings last logged; at most 50. A meal
 * since deleted, or made private by another member, is left out.
 */
export async function recentMeals(
  scope: Scope,
  today: string,
): Promise<{ meal: Meal; last: { servings: number; loggedAt: string } }[]> {
  const entries = await scope
    .rows(
      diaryEntries,
      gte(diaryEntries.localDate, addDays(today, -30)),
      sql`${diaryEntries.localDate} <= ${today}`,
      sql`${diaryEntries.mealId} IS NOT NULL`,
    )
    .orderBy(desc(diaryEntries.loggedAt))
    .limit(500);
  const last = new Map<string, { servings: number; loggedAt: string }>();
  for (const entry of entries) {
    if (entry.mealId && !last.has(entry.mealId)) {
      last.set(entry.mealId, { servings: entry.mealServings ?? 1, loggedAt: entry.loggedAt });
    }
    if (last.size >= 50) break;
  }
  if (last.size === 0) return [];
  const rows = await scope.library(meals, inIds(meals.id, last.keys()));
  const byId = new Map((await resolve(scope, rows)).map((meal) => [meal.id, meal]));
  return [...last].flatMap(([id, logged]) => {
    const meal = byId.get(id);
    return meal ? [{ meal, last: logged }] : [];
  });
}

// Starred meals

/** Stars a meal the member may read. False when they may not see it. */
export async function starMeal(scope: Scope, mealId: string, id: string): Promise<boolean> {
  scope.mustWrite(mealFavorites);
  if (!(await scope.library(meals, eq(meals.id, mealId)).get())) return false;
  await scope.write([scope.insert(mealFavorites, { id, mealId }, { onConflict: "any" })]);
  return true;
}

export async function unstarMeal(scope: Scope, mealId: string): Promise<void> {
  scope.mustWrite(mealFavorites);
  const row = await scope.rows(mealFavorites, eq(mealFavorites.mealId, mealId)).get();
  if (row) await scope.write([scope.remove(mealFavorites, row.id)]);
}

/** Every starred-meal row: for the matrix. */
export async function listMealFavourites(scope: Scope): Promise<{ id: string; mealId: string }[]> {
  return await scope.rows(mealFavorites);
}

export async function getMealFavourite(scope: Scope, id: string) {
  return (await scope.rows(mealFavorites, eq(mealFavorites.id, id)).get()) ?? null;
}

export async function removeMealFavourite(scope: Scope, id: string): Promise<void> {
  scope.mustWrite(mealFavorites);
  await scope.write([scope.remove(mealFavorites, id)]);
}
