import {
  type CreateShoeRequest,
  LIMITS,
  type Shoe,
  ShoeSport,
  type UpdateShoeRequest,
} from "@fitnessflare/schema";
import { and, asc, eq, isNotNull, ne, sql } from "drizzle-orm";
import { RowMoved } from "../core/errors";
import { activities, shoes } from "../core/schema";
import type { Scope, Write } from "../core/scope";
import type { CreateResult, UpdateResult } from "./water";

// Shoes (T3.17, Phase 3 plan §9.6, feature spec §68): pairs whose distance is
// counted, the member's alone. A pair's distance is never stored: it is its
// start plus the distance of every activity naming it, summed when read. One
// pair is the usual one for a sport; choosing a second moves it, in the same
// batch, and the partial unique index keeps two saves racing from leaving
// two.

type Row = typeof shoes.$inferSelect;

/** What a pair's activities come to: their distance, how many, and the latest start. */
type Use = { metres: number; count: number; last: string | null };

const NO_USE: Use = { metres: 0, count: 0, last: null };

function toShoe(row: Row, use: Use): Shoe {
  return {
    id: row.id,
    name: row.name,
    startedOn: row.startedOn,
    retiredOn: row.retiredOn,
    startDistanceM: row.startDistanceM,
    targetDistanceM: row.targetDistanceM,
    usual: row.usual === null ? null : ShoeSport.parse(row.usual),
    distanceM: row.startDistanceM + use.metres,
    activities: use.count,
    lastUsed: use.last,
    version: row.version,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/**
 * What each pair's activities come to. `scope.query()`: a sum grouped by
 * pair, which the row helpers cannot express without reading every
 * activity's splits and laps. `own()` keeps it to the member's activities,
 * and a pair named by none is not in it. Its matrix case is in
 * test/activities/activities.test.ts.
 */
async function useOfShoes(scope: Scope, only?: string): Promise<Map<string, Use>> {
  const rows = await scope.query([activities], (db, own) =>
    db
      .select({
        shoeId: activities.shoeId,
        metres: sql<number>`coalesce(sum(${activities.distanceM}), 0)`,
        count: sql<number>`count(*)`,
        last: sql<string | null>`max(${activities.startedAt})`,
      })
      .from(activities)
      .where(
        and(
          own(activities),
          isNotNull(activities.shoeId),
          only === undefined ? undefined : eq(activities.shoeId, only),
        ),
      )
      .groupBy(activities.shoeId),
  );
  return new Map(
    rows.map((r) => [
      r.shoeId as string,
      { metres: Number(r.metres), count: Number(r.count), last: r.last },
    ]),
  );
}

/** Pairs in use, the most recently used first, then retired ones, the latest retired first. */
export async function listShoes(scope: Scope): Promise<Shoe[]> {
  const [rows, use] = await Promise.all([
    scope.rows(shoes).orderBy(asc(shoes.name), asc(shoes.id)),
    useOfShoes(scope),
  ]);
  const listed = rows.map((row) => toShoe(row, use.get(row.id) ?? NO_USE));
  const used = (s: Shoe) => s.lastUsed ?? s.createdAt;
  return [
    ...listed.filter((s) => s.retiredOn === null).sort((a, b) => used(b).localeCompare(used(a))),
    ...listed
      .filter((s) => s.retiredOn !== null)
      .sort((a, b) => (b.retiredOn ?? "").localeCompare(a.retiredOn ?? "")),
  ];
}

export async function getShoe(scope: Scope, id: string): Promise<Shoe | null> {
  const row = await scope.rows(shoes, eq(shoes.id, id)).get();
  if (!row) return null;
  const use = await useOfShoes(scope, id);
  return toShoe(row, use.get(id) ?? NO_USE);
}

/**
 * The write that takes a sport's usual pair from the pair that has it, when
 * another is to have it, and that pair's ID. Nothing when no other has it.
 */
async function moveUsual(
  scope: Scope,
  usual: string | null,
  to: string,
): Promise<{ write: Write | null; from: string | null }> {
  if (usual === null) return { write: null, from: null };
  const holder = await scope.rows(shoes, eq(shoes.usual, usual), ne(shoes.id, to)).get();
  if (!holder) return { write: null, from: null };
  return {
    write: scope.update(shoes, holder.id, holder.version, { usual: null }),
    from: holder.id,
  };
}

export type ShoeSaved<T> = T & { movedFrom: string | null };

/** A new pair, with the client's ID. A member keeps at most `LIMITS.shoes`, retired ones included. */
export async function createShoe(
  scope: Scope,
  input: CreateShoeRequest,
): Promise<ShoeSaved<CreateResult<Shoe>> | { tooMany: true } | { usualMoved: true }> {
  scope.mustWrite(shoes);
  const own = await scope.rows(shoes);
  const same = own.find((row) => row.id === input.id);
  if (same) return { existing: toShoe(same, NO_USE), movedFrom: null };
  if (own.length >= LIMITS.shoes) return { tooMany: true };
  const move = await moveUsual(scope, input.usual, input.id);
  const insert = scope.insert(shoes, {
    id: input.id,
    name: input.name,
    startedOn: input.startedOn,
    retiredOn: input.retiredOn,
    startDistanceM: input.startDistanceM,
    targetDistanceM: input.targetDistanceM,
    usual: input.usual,
  });
  let made: Row | undefined;
  try {
    // The pair taking the sport is written last, once the other has let it go.
    made =
      move.write === null
        ? (await scope.write([insert]))[0][0]
        : (await scope.write([move.write, insert]))[1][0];
  } catch (error) {
    // Another save took the sport's usual pair meanwhile: read again and choose.
    if (brokeUsual(error)) return { usualMoved: true };
    throw error;
  }
  if (!made) return { idTaken: true, movedFrom: null };
  return { created: toShoe(made, NO_USE), movedFrom: move.from };
}

/** Changes a pair at the version read: retiring it, bringing it back, or making it a sport's usual one. */
export async function updateShoe(
  scope: Scope,
  id: string,
  input: UpdateShoeRequest,
): Promise<ShoeSaved<NonNullable<UpdateResult<Shoe>>> | null | { usualMoved: true }> {
  scope.mustWrite(shoes);
  const row = await scope.rows(shoes, eq(shoes.id, id)).get();
  if (!row) return null;
  const move = await moveUsual(scope, input.usual, id);
  try {
    // The pair taking the sport is written last, once the other has let it go.
    // A pair changed since it was read fails the whole batch, so no other
    // pair loses its sport for a save that did not happen.
    const change = scope.updateOrFail(shoes, id, input.version, {
      name: input.name,
      startedOn: input.startedOn,
      retiredOn: input.retiredOn,
      startDistanceM: input.startDistanceM,
      targetDistanceM: input.targetDistanceM,
      usual: input.usual,
    });
    await (move.write === null ? scope.write([change]) : scope.write([move.write, change]));
  } catch (error) {
    if (brokeUsual(error)) return { usualMoved: true };
    if (error instanceof RowMoved) {
      const current = await getShoe(scope, id);
      return current === null ? null : { stale: current, movedFrom: null };
    }
    throw error;
  }
  const current = await getShoe(scope, id);
  return current === null ? null : { updated: current, movedFrom: move.from };
}

/**
 * Deletes a pair made by mistake (feature spec §68). Its activities stay,
 * with no shoes named: the foreign key clears them in the same statement.
 */
export async function deleteShoe(scope: Scope, id: string): Promise<void> {
  scope.mustWrite(shoes);
  await scope.write([scope.remove(shoes, id)]);
}

function brokeUsual(error: unknown): boolean {
  for (let cause = error; cause instanceof Error; cause = cause.cause) {
    if (cause.message.includes("UNIQUE constraint failed: shoes.member_id, shoes.usual")) {
      return true;
    }
  }
  return false;
}
