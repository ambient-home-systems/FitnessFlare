import {
  type CreateCustomNutrientRequest,
  type CustomNutrient,
  customNutrientKey,
  LIMITS,
  type NutrientAmounts,
  type UpdateCustomNutrientRequest,
} from "@fitnessflare/schema";
import { eq } from "drizzle-orm";
import { customNutrients } from "../core/schema";
import type { Scope } from "../core/scope";
import type { CreateResult, UpdateResult } from "./water";

// Custom nutrients (T1.14, feature spec §13.4): the member's own, keyed
// `custom:<id>`. No other member sees them, on a household food or anywhere
// else, so a food read by someone other than its maker loses its custom
// amounts, and logging it copies none. A deleted one leaves Today and goals:
// its amounts are dropped where they are read, and nothing stored is rewritten.

type Row = typeof customNutrients.$inferSelect;

export function toCustomNutrient(row: Row): CustomNutrient {
  return {
    id: row.id,
    key: customNutrientKey(row.id),
    name: row.name,
    unit: row.unit as CustomNutrient["unit"],
    sort: row.sort,
    version: row.version,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function sortCustomNutrients(rows: Row[]): CustomNutrient[] {
  return rows
    .map(toCustomNutrient)
    .sort((a, b) => a.sort - b.sort || a.createdAt.localeCompare(b.createdAt));
}

/** The member's custom nutrients, in their order. */
export async function listCustomNutrients(scope: Scope): Promise<CustomNutrient[]> {
  return sortCustomNutrients(await scope.rows(customNutrients));
}

export async function getCustomNutrient(scope: Scope, id: string): Promise<CustomNutrient | null> {
  const row = await scope.rows(customNutrients, eq(customNutrients.id, id)).get();
  return row ? toCustomNutrient(row) : null;
}

/** The keys of the member's custom nutrients. */
export async function ownCustomKeys(scope: Scope): Promise<Set<string>> {
  return new Set((await scope.rows(customNutrients)).map((row) => customNutrientKey(row.id)));
}

const isCustom = (key: string) => key.startsWith("custom:");

/** The amounts with every custom key not in `keep` left out: built-in nutrients always stay. */
export function keepNutrients<T extends NutrientAmounts>(amounts: T, keep: ReadonlySet<string>): T {
  const out: Record<string, number> = {};
  for (const [key, value] of Object.entries(amounts)) {
    if (value !== undefined && (!isCustom(key) || keep.has(key))) out[key] = value;
  }
  return out as T;
}

/** The custom keys named that are not among the member's own: what a write must refuse. */
export function foreignCustomKeys(keys: Iterable<string>, own: ReadonlySet<string>): string[] {
  return [...keys].filter((key) => isCustom(key) && !own.has(key));
}

export async function createCustomNutrient(
  scope: Scope,
  input: CreateCustomNutrientRequest,
): Promise<CreateResult<CustomNutrient> | { tooMany: true }> {
  scope.mustWrite(customNutrients);
  const existing = await listCustomNutrients(scope);
  const same = existing.find((nutrient) => nutrient.id === input.id);
  if (same) return { existing: same };
  if (existing.length >= LIMITS.customNutrients) return { tooMany: true };
  const [inserted] = await scope.write([
    scope.insert(customNutrients, {
      id: input.id,
      name: input.name,
      unit: input.unit,
      sort: input.sort,
    }),
  ]);
  const made = inserted[0];
  return made ? { created: toCustomNutrient(made) } : { idTaken: true };
}

/** Renames or moves a custom nutrient; its unit stays as made. */
export async function updateCustomNutrient(
  scope: Scope,
  id: string,
  input: UpdateCustomNutrientRequest,
): Promise<UpdateResult<CustomNutrient>> {
  scope.mustWrite(customNutrients);
  const [updated] = await scope.write([
    scope.update(customNutrients, id, input.version, {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.sort !== undefined ? { sort: input.sort } : {}),
    }),
  ]);
  const row = updated[0];
  if (row) return { updated: toCustomNutrient(row) };
  const current = await getCustomNutrient(scope, id);
  return current ? { stale: current } : null;
}

/** Deletes a custom nutrient. Amounts given in it stay stored and are no longer shown. */
export async function deleteCustomNutrient(scope: Scope, id: string): Promise<void> {
  scope.mustWrite(customNutrients);
  await scope.write([scope.remove(customNutrients, id)]);
}
