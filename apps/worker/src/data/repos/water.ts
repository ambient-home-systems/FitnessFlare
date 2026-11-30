import type { CreateWaterEntryRequest, WaterEntry } from "@fitnessflare/schema";
import { asc, eq } from "drizzle-orm";
import { waterEntries } from "../core/schema";
import type { Scope } from "../core/scope";

// Water entries (implementation plan §6.1): shared with family, and written
// by family holding `diary`. Every function takes a scope and reaches rows
// only through its helpers, which check the policy first.

type Row = typeof waterEntries.$inferSelect;

function toEntry(row: Row): WaterEntry {
  return {
    id: row.id,
    profileId: row.memberId,
    localDate: row.localDate,
    amountMl: row.amountMl,
    containerId: row.containerId,
    loggedAt: row.loggedAt,
    createdByMemberId: row.createdByMemberId,
    version: row.version,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/** A day's entries in the profile, in the order they were logged. */
export async function listWaterEntries(scope: Scope, localDate: string): Promise<WaterEntry[]> {
  const rows = await scope
    .rows(waterEntries, eq(waterEntries.localDate, localDate))
    .orderBy(asc(waterEntries.loggedAt), asc(waterEntries.id));
  return rows.map(toEntry);
}

/** One entry in the profile, or null if the scope cannot see it. */
export async function getWaterEntry(scope: Scope, id: string): Promise<WaterEntry | null> {
  const row = await scope.rows(waterEntries, eq(waterEntries.id, id)).get();
  return row ? toEntry(row) : null;
}

export type CreateResult<T> = { created: T } | { existing: T } | { idTaken: true };

/**
 * Logs water with the client's ID (§3.1). Sending it again returns the entry
 * already made. An ID that another profile's row holds answers `idTaken`,
 * and says nothing about that row.
 */
export async function createWaterEntry(
  scope: Scope,
  input: CreateWaterEntryRequest,
): Promise<CreateResult<WaterEntry>> {
  const [inserted] = await scope.write([
    scope.insert(waterEntries, {
      id: input.id,
      localDate: input.localDate,
      amountMl: input.amountMl,
      containerId: null,
      loggedAt: new Date().toISOString(),
    }),
  ]);
  const made = inserted[0];
  if (made) return { created: toEntry(made) };
  const existing = await getWaterEntry(scope, input.id);
  return existing ? { existing } : { idTaken: true };
}

export type UpdateResult<T> = { updated: T } | { stale: T } | null;

/**
 * Changes an entry if it is still at the version the caller read. Answers
 * the changed entry; the current one when the version is stale; null when
 * the scope cannot see it.
 */
export async function updateWaterEntry(
  scope: Scope,
  id: string,
  version: number,
  changes: { localDate?: string | undefined; amountMl?: number | undefined },
): Promise<UpdateResult<WaterEntry>> {
  const [updated] = await scope.write([
    scope.update(waterEntries, id, version, {
      ...(changes.localDate !== undefined ? { localDate: changes.localDate } : {}),
      ...(changes.amountMl !== undefined ? { amountMl: changes.amountMl } : {}),
    }),
  ]);
  const row = updated[0];
  if (row) return { updated: toEntry(row) };
  const current = await getWaterEntry(scope, id);
  return current ? { stale: current } : null;
}

/** Deletes an entry. Deleting one already gone, or one the scope cannot see, changes nothing. */
export async function deleteWaterEntry(scope: Scope, id: string): Promise<void> {
  await scope.write([scope.remove(waterEntries, id)]);
}
