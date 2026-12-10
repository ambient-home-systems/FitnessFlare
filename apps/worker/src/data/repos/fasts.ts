import {
  type CreateFastRequest,
  checkFast,
  couldBeDayOf,
  type Fast,
  type FastProblem,
  fastingOffered,
  isLater,
  type UpdateFastRequest,
} from "@fitnessflare/schema";
import { asc, desc, eq, gte, isNull, lte } from "drizzle-orm";
import { fasts } from "../core/schema";
import type { Scope } from "../core/scope";
import { aheadRefusal, birthDateOn, brokeUnique, type CheckInRefusal } from "./checkin";
import type { CreateResult, UpdateResult } from "./water";

// Fasts (T2.6, Phase 2 plan §6.3, feature spec §24): a start, an end and a
// target. One is open at a time, held by the partial unique index on the
// member where `ended_at` is null, so two phones starting at once leave one.
// Not offered on a day the member is under 18 (the owner's decision of 10 Dec
// 2026), checked on every write but a delete.

type Row = typeof fasts.$inferSelect;

export function toFast(row: Row): Fast {
  return {
    id: row.id,
    localDate: row.localDate,
    startedAt: row.startedAt,
    endedAt: row.endedAt,
    targetHours: row.targetHours,
    note: row.note,
    version: row.version,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/** A fast already open: the second start is shown it (feature spec §24.1). */
export type FastOpen = { open: Fast };

const PROBLEM: Record<FastProblem, string> = {
  endsBeforeStart: "A fast ends after it starts",
  tooLong: "A fast is at most 30 days long",
};

/** Everything a fast must pass before it is written. */
async function checkWrite(
  scope: Scope,
  fast: { localDate: string; startedAt: string; endedAt: string | null },
): Promise<CheckInRefusal | null> {
  const ahead = aheadRefusal(fast.localDate);
  if (ahead) return ahead;
  const now = new Date();
  if (isLater(fast.startedAt, now) || (fast.endedAt !== null && isLater(fast.endedAt, now))) {
    return { refused: "in_future" };
  }
  if (!couldBeDayOf(fast.localDate, fast.startedAt)) return { refused: "wrong_day" };
  const problems = checkFast(fast, now);
  if (problems.length > 0) {
    return {
      refused: "invalid_fast",
      issues: problems.map((code) => ({ path: ["endedAt"], code, message: PROBLEM[code] })),
    };
  }
  if (!fastingOffered(await birthDateOn(scope, fast.localDate), fast.localDate)) {
    return { refused: "fasting_not_offered" };
  }
  return null;
}

/** The fasts that started between two days, both included, the newest first. */
export async function listFasts(scope: Scope, from: string, to: string): Promise<Fast[]> {
  const rows = await scope
    .rows(fasts, gte(fasts.localDate, from), lte(fasts.localDate, to))
    .orderBy(desc(fasts.startedAt), desc(fasts.id));
  return rows.map(toFast);
}

export async function getFast(scope: Scope, id: string): Promise<Fast | null> {
  const row = await scope.rows(fasts, eq(fasts.id, id)).get();
  return row ? toFast(row) : null;
}

/** The query for the open fast, if there is one. */
export function openFastQuery(scope: Scope) {
  return scope.rows(fasts, isNull(fasts.endedAt)).limit(1);
}

/** The fasts that started on a day, the earliest first. */
export function fastsOnQuery(scope: Scope, localDate: string) {
  return scope.rows(fasts, eq(fasts.localDate, localDate)).orderBy(asc(fasts.startedAt));
}

async function openFast(scope: Scope): Promise<Fast | null> {
  const row = (await openFastQuery(scope))[0];
  return row ? toFast(row) : null;
}

/**
 * Starts a fast (no end) or adds a past one, with the client's ID. Sending an
 * ID again answers the fast made with it; a deleted fast's ID puts it back
 * (Undo). A second open fast is refused with the open one.
 */
export async function createFast(
  scope: Scope,
  input: CreateFastRequest,
): Promise<CreateResult<Fast> | FastOpen | CheckInRefusal> {
  scope.mustWrite(fasts);
  const same = await getFast(scope, input.id);
  if (same) return { existing: same };
  const refusal = await checkWrite(scope, input);
  if (refusal) return refusal;
  if (input.endedAt === null) {
    const open = await openFast(scope);
    if (open) return { open };
  }
  const [inserted] = await scope.write([
    scope.insert(
      fasts,
      {
        id: input.id,
        localDate: input.localDate,
        startedAt: input.startedAt,
        endedAt: input.endedAt,
        targetHours: input.targetHours,
        note: input.note,
      },
      // A start that races another breaks the open-fast index: nothing is
      // written, and the open fast is read back below.
      { onConflict: "any" },
    ),
  ]);
  const made = inserted[0];
  if (made) return { created: toFast(made) };
  const again = await getFast(scope, input.id);
  if (again) return { existing: again };
  const open = input.endedAt === null ? await openFast(scope) : null;
  return open ? { open } : { idTaken: true };
}

/**
 * Ends a fast, or changes its times, day, target or note, if still at the
 * version read (feature spec §24.2, §24.3). Opening an ended fast again while
 * another is open is refused with the open one.
 */
export async function updateFast(
  scope: Scope,
  id: string,
  input: UpdateFastRequest,
): Promise<UpdateResult<Fast> | FastOpen | CheckInRefusal> {
  scope.mustWrite(fasts);
  const current = await getFast(scope, id);
  if (current === null) return null;
  const next = {
    localDate: input.localDate ?? current.localDate,
    startedAt: input.startedAt ?? current.startedAt,
    endedAt: input.endedAt !== undefined ? input.endedAt : current.endedAt,
  };
  const refusal = await checkWrite(scope, next);
  if (refusal) return refusal;
  let updated: Row[];
  try {
    [updated] = await scope.write([
      scope.update(fasts, id, input.version, {
        ...next,
        ...(input.targetHours !== undefined ? { targetHours: input.targetHours } : {}),
        ...(input.note !== undefined ? { note: input.note } : {}),
      }),
    ]);
  } catch (error) {
    if (brokeUnique(error, "fasts.member_id")) {
      const open = await openFast(scope);
      if (open) return { open };
    }
    throw error;
  }
  const row = updated[0];
  if (row) return { updated: toFast(row) };
  const now = await getFast(scope, id);
  return now ? { stale: now } : null;
}

/** Deletes a fast. Allowed at any age: removing one offers nothing. */
export async function deleteFast(scope: Scope, id: string): Promise<void> {
  scope.mustWrite(fasts);
  await scope.write([scope.remove(fasts, id)]);
}
