import {
  type CreateWaterContainerRequest,
  type CreateWaterEntryRequest,
  LIMITS,
  type UpdateWaterContainerRequest,
  type WaterContainer,
  type WaterEntry,
} from "@fitnessflare/schema";
import { asc, eq } from "drizzle-orm";
import { waterContainers, waterEntries } from "../core/schema";
import type { Scope } from "../core/scope";

// Water entries (implementation plan §6.1) and containers (T1.12): the
// profile's own member's alone. Every function takes a scope and reaches rows
// only through its helpers, which check the policy first.

type Row = typeof waterEntries.$inferSelect;
type ContainerRow = typeof waterContainers.$inferSelect;

export function toWaterEntry(row: Row): WaterEntry {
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
  return rows.map(toWaterEntry);
}

/** One entry in the profile, or null if the scope cannot see it. */
export async function getWaterEntry(scope: Scope, id: string): Promise<WaterEntry | null> {
  const row = await scope.rows(waterEntries, eq(waterEntries.id, id)).get();
  return row ? toWaterEntry(row) : null;
}

export type CreateResult<T> = { created: T } | { existing: T } | { idTaken: true };

/**
 * Logs water with the client's ID (§3.1). Sending it again returns the entry
 * already made. An ID that another profile's row holds answers `idTaken`,
 * and says nothing about that row.
 *
 * With a container and no amount, it logs one of the container: its volume
 * times what it counts as, worked out here, once, and stored (feature spec
 * §3.6). With an amount, the amount is stored as given, and a container
 * named with it is recorded only if it is still one of the member's: that is
 * how Undo sends a deleted entry back without applying the share twice. A
 * container the member does not have, with no amount, answers
 * `noContainer`.
 */
export async function createWaterEntry(
  scope: Scope,
  input: CreateWaterEntryRequest,
): Promise<CreateResult<WaterEntry> | { noContainer: true }> {
  scope.mustWrite(waterEntries);
  const container =
    typeof input.containerId === "string"
      ? await getWaterContainer(scope, input.containerId)
      : null;
  let amountMl = input.amountMl;
  if (amountMl === undefined) {
    if (!container) {
      // Sent again after its container was deleted: the entry already made stands.
      const existing = await getWaterEntry(scope, input.id);
      return existing ? { existing } : { noContainer: true };
    }
    amountMl = container.volumeMl * container.hydrationFactor;
  }
  const [inserted] = await scope.write([
    scope.insert(waterEntries, {
      id: input.id,
      localDate: input.localDate,
      amountMl,
      containerId: container?.id ?? null,
      loggedAt: new Date().toISOString(),
    }),
  ]);
  const made = inserted[0];
  if (made) return { created: toWaterEntry(made) };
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
  scope.mustWrite(waterEntries);
  const [updated] = await scope.write([
    scope.update(waterEntries, id, version, {
      ...(changes.localDate !== undefined ? { localDate: changes.localDate } : {}),
      ...(changes.amountMl !== undefined ? { amountMl: changes.amountMl } : {}),
    }),
  ]);
  const row = updated[0];
  if (row) return { updated: toWaterEntry(row) };
  const current = await getWaterEntry(scope, id);
  return current ? { stale: current } : null;
}

/** Deletes an entry. Deleting one already gone, or one the scope cannot see, changes nothing. */
export async function deleteWaterEntry(scope: Scope, id: string): Promise<void> {
  scope.mustWrite(waterEntries);
  await scope.write([scope.remove(waterEntries, id)]);
}

function toContainer(row: ContainerRow): WaterContainer {
  return {
    id: row.id,
    name: row.name,
    volumeMl: row.volumeMl,
    hydrationFactor: row.hydrationFactor,
    sort: row.sort,
    version: row.version,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/** Sorts containers in the member's order, the older first where two share a place. */
export function sortContainers(rows: ContainerRow[]): WaterContainer[] {
  return rows
    .map(toContainer)
    .sort(
      (a, b) =>
        a.sort - b.sort || a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id),
    );
}

/** The member's containers in their order. */
export async function listWaterContainers(scope: Scope): Promise<WaterContainer[]> {
  return sortContainers(await scope.rows(waterContainers));
}

/** One container, or null if the scope cannot see it. */
export async function getWaterContainer(scope: Scope, id: string): Promise<WaterContainer | null> {
  const row = await scope.rows(waterContainers, eq(waterContainers.id, id)).get();
  return row ? toContainer(row) : null;
}

/**
 * Adds a container with the client's ID. Sending it again returns the one
 * already made; a member keeps at most `LIMITS.waterContainers`.
 */
export async function createWaterContainer(
  scope: Scope,
  input: CreateWaterContainerRequest,
): Promise<CreateResult<WaterContainer> | { tooMany: true }> {
  scope.mustWrite(waterContainers);
  const existing = await listWaterContainers(scope);
  const same = existing.find((container) => container.id === input.id);
  if (same) return { existing: same };
  if (existing.length >= LIMITS.waterContainers) return { tooMany: true };
  const [inserted] = await scope.write([
    scope.insert(waterContainers, {
      id: input.id,
      name: input.name,
      volumeMl: input.volumeMl,
      hydrationFactor: input.hydrationFactor,
      sort: input.sort,
    }),
  ]);
  const made = inserted[0];
  return made ? { created: toContainer(made) } : { idTaken: true };
}

/** Changes a container at the version read. No entry already logged with it changes. */
export async function updateWaterContainer(
  scope: Scope,
  id: string,
  input: UpdateWaterContainerRequest,
): Promise<UpdateResult<WaterContainer>> {
  scope.mustWrite(waterContainers);
  const [updated] = await scope.write([
    scope.update(waterContainers, id, input.version, {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.volumeMl !== undefined ? { volumeMl: input.volumeMl } : {}),
      ...(input.hydrationFactor !== undefined ? { hydrationFactor: input.hydrationFactor } : {}),
      ...(input.sort !== undefined ? { sort: input.sort } : {}),
    }),
  ]);
  const row = updated[0];
  if (row) return { updated: toContainer(row) };
  const current = await getWaterContainer(scope, id);
  return current ? { stale: current } : null;
}

/** Deletes a container. The entries logged with it stay as they are (feature spec §13.5). */
export async function deleteWaterContainer(scope: Scope, id: string): Promise<void> {
  scope.mustWrite(waterContainers);
  await scope.write([scope.remove(waterContainers, id)]);
}
