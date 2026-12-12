import type {
  CreateFoodRequest,
  Food,
  FoodBasis,
  FoodSource,
  Measure,
  NutrientAmounts,
  Portion,
  UpdateFoodRequest,
  Visibility,
} from "@fitnessflare/schema";
import { addDays, basisWithPlural, withPlurals } from "@fitnessflare/schema";
import { asc, desc, eq, gte, type SQL, sql } from "drizzle-orm";
import { diaryEntries, favorites, foods } from "../core/schema";
import type { Scope } from "../core/scope";
import { foreignCustomKeys, keepNutrients, ownCustomKeys } from "./nutrients";
import type { CreateResult } from "./water";

/** No custom nutrient: what a member keeps of another member's. */
const NONE: ReadonlySet<string> = new Set();

// The household library's foods (implementation plan §6.2, §6.3; T1.8). A
// member reads their own foods and the household's through `scope.library()`
// and `scope.search()`, and writes only their own: the scope's write helpers
// reach the profile's own rows alone. A food never says who made it.

export type FoodRow = typeof foods.$inferSelect;

/** The four nutrients kept in columns; protein, carbs and fat may be unknown. */
const COLUMNS = { protein: "proteinG", carbs: "carbsG", fat: "fatG" } as const;

export function nutrientsOf(row: FoodRow): NutrientAmounts {
  const others = JSON.parse(row.nutrients) as NutrientAmounts;
  const amounts: NutrientAmounts = { ...others, energy: row.energyKcal };
  for (const [key, column] of Object.entries(COLUMNS) as [keyof typeof COLUMNS, keyof FoodRow][]) {
    const value = row[column];
    if (typeof value === "number") amounts[key] = value;
  }
  return amounts;
}

export function basisOf(
  row: Pick<FoodRow, "basisAmount" | "basisUnit" | "basisLabel" | "basisPlural">,
): FoodBasis {
  // A counted food saved before plurals (T1.6) is read with the guess.
  return row.basisUnit === "count"
    ? basisWithPlural({
        amount: row.basisAmount,
        unit: "count",
        label: row.basisLabel ?? "",
        plural: row.basisPlural,
      })
    : { amount: row.basisAmount, unit: row.basisUnit === "ml" ? "ml" : "g" };
}

/** A food's stored portions, each with its plural (T1.6). */
export function portionsOf(row: Pick<FoodRow, "portions">): Portion[] {
  return withPlurals(JSON.parse(row.portions) as Parameters<typeof withPlurals>[0]);
}

export function toFood(row: FoodRow, scope: Scope, favourites: ReadonlySet<string>): Food {
  return {
    id: row.id,
    mine: row.ownerMemberId === scope.profileId,
    visibility: row.visibility === "private" ? "private" : "household",
    name: row.name,
    brand: row.brand,
    barcode: row.barcode,
    source: row.source as FoodSource,
    sourceId: row.sourceId,
    basis: basisOf(row),
    // Another member's custom nutrients are theirs alone (feature spec §13.4).
    // Cast: the schema types the record by its key strings; the amounts are the same.
    nutrients: (row.ownerMemberId === scope.profileId
      ? nutrientsOf(row)
      : keepNutrients(nutrientsOf(row), NONE)) as Food["nutrients"],
    portions: portionsOf(row),
    note: row.notes,
    favourite: favourites.has(row.id),
    version: row.version,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/** The columns a food's fields are stored in. */
function columnsOf(input: {
  name: string;
  brand: string | null;
  barcode: string | null;
  basis: FoodBasis;
  nutrients: NutrientAmounts;
  portions: Portion[];
  note: string | null;
  visibility: Visibility;
}) {
  const { energy, protein, carbs, fat, ...others } = input.nutrients;
  return {
    name: input.name,
    brand: input.brand,
    barcode: input.barcode,
    visibility: input.visibility,
    basisAmount: input.basis.amount,
    basisUnit: input.basis.unit,
    basisLabel: input.basis.unit === "count" ? input.basis.label : null,
    basisPlural: input.basis.unit === "count" ? input.basis.plural : null,
    energyKcal: energy ?? 0,
    proteinG: protein ?? null,
    carbsG: carbs ?? null,
    fatG: fat ?? null,
    nutrients: JSON.stringify(others),
    portions: JSON.stringify(input.portions),
    notes: input.note,
  };
}

/** The IDs of the foods this member starred. */
export async function favouriteIds(scope: Scope): Promise<Set<string>> {
  const rows = await scope.rows(favorites);
  return new Set(rows.map((row) => row.foodId));
}

/**
 * Turns what a person typed into an FTS5 query that cannot be anything but a
 * search (CLAUDE.md: a person's text reaches MATCH only through this): each
 * word becomes a quoted prefix term, quotes doubled, so no operator, column
 * filter or syntax survives. Words with no letter or digit are dropped. Null
 * when nothing is left to search for.
 */
export function ftsQuery(text: string): string | null {
  const words = text
    .normalize("NFKC")
    .split(/\s+/)
    .filter((word) => /[\p{L}\p{N}]/u.test(word))
    .slice(0, 10);
  if (words.length === 0) return null;
  return words.map((word) => `"${word.replaceAll('"', '""')}"*`).join(" ");
}

/** Which of the library a list shows (feature spec §7). */
export type Whose = "all" | "mine" | "household" | "favourites";

function whoseFilter(scope: Scope, whose: Whose, starred: ReadonlySet<string>): SQL | undefined {
  if (whose === "mine") return eq(foods.ownerMemberId, scope.profileId);
  if (whose === "household") return sql`${foods.ownerMemberId} <> ${scope.profileId}`;
  if (whose === "favourites") {
    return sql`${foods.id} IN (SELECT value FROM json_each(${JSON.stringify([...starred])}))`;
  }
  return undefined;
}

/** At most this many foods in a list or a search. */
const LIST_LIMIT = 200;

/**
 * The library (feature spec §7): with a search of two characters or more,
 * the matching foods, the member's own first; otherwise every food by name.
 * Search text never errors, whatever it holds.
 */
export async function listFoods(
  scope: Scope,
  options: { q?: string | undefined; whose?: Whose | undefined } = {},
): Promise<Food[]> {
  const starred = await favouriteIds(scope);
  const text = options.q?.trim() ?? "";
  if (text.length >= 2) {
    const match = ftsQuery(text);
    if (match === null) return [];
    // search() holds the library's rule and the match; the list's filter narrows what it found.
    const rows = await scope.search(foods, match, LIST_LIMIT, foods.name);
    return rows
      .filter((row) => matchesWhose(row, scope, options.whose ?? "all", starred))
      .map((row) => toFood(row, scope, starred));
  }
  const rows = await scope
    .library(foods, whoseFilter(scope, options.whose ?? "all", starred))
    .orderBy(asc(foods.name), asc(foods.id))
    .limit(LIST_LIMIT);
  return rows.map((row) => toFood(row, scope, starred));
}

function matchesWhose(row: FoodRow, scope: Scope, whose: Whose, starred: ReadonlySet<string>) {
  if (whose === "mine") return row.ownerMemberId === scope.profileId;
  if (whose === "household") return row.ownerMemberId !== scope.profileId;
  if (whose === "favourites") return starred.has(row.id);
  return true;
}

/** One food the member may read: their own, or the household's. Null otherwise. */
export async function getFood(scope: Scope, id: string): Promise<Food | null> {
  const row = await scope.library(foods, eq(foods.id, id)).get();
  if (!row) return null;
  return toFood(row, scope, await favouriteIds(scope));
}

/** A food row the member may read, for the diary's snapshot. */
export async function foodRow(scope: Scope, id: string): Promise<FoodRow | null> {
  return (await scope.library(foods, eq(foods.id, id)).get()) ?? null;
}

/**
 * Foods with a barcode (feature spec §6): the member's own first, then the
 * most recently changed; the household's after theirs.
 */
export async function foodsByBarcode(scope: Scope, code: string): Promise<Food[]> {
  const starred = await favouriteIds(scope);
  const rows = await scope
    .library(foods, eq(foods.barcode, code))
    .orderBy(desc(sql`${foods.ownerMemberId} = ${scope.profileId}`), desc(foods.updatedAt))
    .limit(20);
  return rows.map((row) => toFood(row, scope, starred));
}

/**
 * Saves a food with the client's ID. A provider's food that the member can
 * already see (their own or the household's, saved from the same source and
 * ID) is answered instead, so the same product is saved once.
 */
/** A food's amounts may name only the member's own custom nutrients. */
async function foreignNutrients(scope: Scope, amounts: NutrientAmounts): Promise<string[]> {
  const keys = Object.keys(amounts).filter((key) => key.startsWith("custom:"));
  return keys.length === 0 ? [] : foreignCustomKeys(keys, await ownCustomKeys(scope));
}

export async function createFood(
  scope: Scope,
  input: CreateFoodRequest,
): Promise<CreateResult<Food> | { unknownNutrient: string[] }> {
  scope.mustWrite(foods);
  const foreign = await foreignNutrients(scope, input.nutrients as NutrientAmounts);
  if (foreign.length > 0) return { unknownNutrient: foreign };
  if (input.source !== "custom" && input.sourceId !== null) {
    const known = await scope
      .library(foods, eq(foods.source, input.source), eq(foods.sourceId, input.sourceId))
      .orderBy(desc(sql`${foods.ownerMemberId} = ${scope.profileId}`), asc(foods.createdAt))
      .get();
    if (known) return { existing: toFood(known, scope, await favouriteIds(scope)) };
  }
  const [inserted] = await scope.write([
    scope.insert(
      foods,
      { id: input.id, source: input.source, sourceId: input.sourceId, ...columnsOf(input) },
      // The member's own unique key (source and its ID) as well as the row's ID.
      { onConflict: "any" },
    ),
  ]);
  const made = inserted[0];
  if (made) return { created: toFood(made, scope, await favouriteIds(scope)) };
  const existing =
    (await getFood(scope, input.id)) ??
    (input.sourceId === null
      ? null
      : await scope
          .library(foods, eq(foods.source, input.source), eq(foods.sourceId, input.sourceId))
          .get()
          .then((row) => (row ? toFood(row, scope, new Set()) : null)));
  return existing ? { existing } : { idTaken: true };
}

export type FoodChange =
  | { updated: Food }
  | { stale: Food }
  /** The food is the household's: the member may read it and not change it. */
  | { notMine: true }
  | { unknownNutrient: string[] }
  | null;

/**
 * Changes a food the member made, if still at the version read. Changing it
 * changes it for everyone from then on; diary entries keep their snapshot.
 */
export async function updateFood(
  scope: Scope,
  id: string,
  input: UpdateFoodRequest,
): Promise<FoodChange> {
  scope.mustWrite(foods);
  const foreign = await foreignNutrients(scope, input.nutrients as NutrientAmounts);
  if (foreign.length > 0) return { unknownNutrient: foreign };
  const [updated] = await scope.write([scope.update(foods, id, input.version, columnsOf(input))]);
  const row = updated[0];
  if (row) return { updated: toFood(row, scope, await favouriteIds(scope)) };
  const current = await getFood(scope, id);
  if (!current) return null;
  return current.mine ? { stale: current } : { notMine: true };
}

// Deleting a food is in meals.ts (T1.11): it leaves the member's own meals in the same batch.

/**
 * Foods the member logged in the 30 days to `today` (feature spec §4.2), most
 * recent first, each once, with the amount last logged; at most 50. A food
 * since deleted, or made private by another member, is left out.
 */
export async function recentFoods(
  scope: Scope,
  today: string,
): Promise<{ food: Food; last: { quantity: number; measure: Measure; loggedAt: string } }[]> {
  const from = addDays(today, -30);
  const entries = await scope
    .rows(
      diaryEntries,
      gte(diaryEntries.localDate, from),
      sql`${diaryEntries.localDate} <= ${today}`,
      sql`${diaryEntries.foodId} IS NOT NULL`,
    )
    .orderBy(desc(diaryEntries.loggedAt))
    .limit(500);
  const last = new Map<string, (typeof entries)[number]>();
  for (const entry of entries) {
    if (entry.foodId && !last.has(entry.foodId)) last.set(entry.foodId, entry);
    if (last.size >= 50) break;
  }
  if (last.size === 0) return [];
  const ids = JSON.stringify([...last.keys()]);
  const [rows, starred] = await Promise.all([
    scope.library(foods, sql`${foods.id} IN (SELECT value FROM json_each(${ids}))`),
    favouriteIds(scope),
  ]);
  const byId = new Map(rows.map((row) => [row.id, row]));
  const out: { food: Food; last: { quantity: number; measure: Measure; loggedAt: string } }[] = [];
  for (const [foodId, entry] of last) {
    const row = byId.get(foodId);
    if (!row) continue;
    out.push({
      food: toFood(row, scope, starred),
      last: { quantity: entry.quantity, measure: measureOfEntry(entry), loggedAt: entry.loggedAt },
    });
  }
  return out;
}

/** How an entry's amount was counted, from its stored unit label. */
export function measureOfEntry(entry: { unitLabel: string; portionId: string | null }): Measure {
  if (entry.unitLabel === "portion" && entry.portionId)
    return { kind: "portion", id: entry.portionId };
  if (entry.unitLabel === "count") return { kind: "count" };
  return { kind: "unit", unit: entry.unitLabel as Extract<Measure, { kind: "unit" }>["unit"] };
}

// Favourites

/** Stars a food the member may read. False when they may not see it. */
export async function starFood(scope: Scope, foodId: string, newId: string): Promise<boolean> {
  scope.mustWrite(favorites);
  if (!(await foodRow(scope, foodId))) return false;
  await scope.write([scope.insert(favorites, { id: newId, foodId }, { onConflict: "any" })]);
  return true;
}

export async function unstarFood(scope: Scope, foodId: string): Promise<void> {
  scope.mustWrite(favorites);
  const row = await scope.rows(favorites, eq(favorites.foodId, foodId)).get();
  if (row) await scope.write([scope.remove(favorites, row.id)]);
}

/** Every favourite row: for the matrix. */
export async function listFavourites(scope: Scope): Promise<{ id: string; foodId: string }[]> {
  return await scope.rows(favorites);
}

export async function getFavourite(scope: Scope, id: string) {
  return (await scope.rows(favorites, eq(favorites.id, id)).get()) ?? null;
}

export async function removeFavourite(scope: Scope, id: string): Promise<void> {
  scope.mustWrite(favorites);
  await scope.write([scope.remove(favorites, id)]);
}
