import {
  type CreateMoodEntryRequest,
  isEmptyMood,
  LIMITS,
  type MoodEntry,
  type UpdateMoodEntryRequest,
} from "@fitnessflare/schema";
import { asc, desc, eq, gte, lte, ne } from "drizzle-orm";
import { moodEntries } from "../core/schema";
import type { Scope } from "../core/scope";
import { aheadRefusal, type CheckInRefusal } from "./checkin";
import type { CreateResult, UpdateResult } from "./water";

// Mood entries (T2.6, Phase 2 plan §6.4, feature spec §25): a time, a mood,
// an energy level, tags as words and a note, at least one of the four. Any
// number a day up to `LIMITS.moodEntriesPerDay`.

type Row = typeof moodEntries.$inferSelect;

export function toMoodEntry(row: Row): MoodEntry {
  return {
    id: row.id,
    localDate: row.localDate,
    localTime: row.localTime,
    mood: row.mood,
    energy: row.energy,
    tags: JSON.parse(row.tags) as string[],
    note: row.note,
    version: row.version,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/** The mood entries between two days, both included, the newest first. */
export async function listMoodEntries(
  scope: Scope,
  from: string,
  to: string,
): Promise<MoodEntry[]> {
  const rows = await scope
    .rows(moodEntries, gte(moodEntries.localDate, from), lte(moodEntries.localDate, to))
    .orderBy(desc(moodEntries.localDate), desc(moodEntries.localTime), desc(moodEntries.id));
  return rows.map(toMoodEntry);
}

export async function getMoodEntry(scope: Scope, id: string): Promise<MoodEntry | null> {
  const row = await scope.rows(moodEntries, eq(moodEntries.id, id)).get();
  return row ? toMoodEntry(row) : null;
}

/** A day's entries, the earliest first. */
export function moodOnQuery(scope: Scope, localDate: string) {
  return scope
    .rows(moodEntries, eq(moodEntries.localDate, localDate))
    .orderBy(asc(moodEntries.localTime), asc(moodEntries.id));
}

/** Whether a day has room for one more entry, leaving out one being moved. */
async function dayFull(scope: Scope, localDate: string, except?: string): Promise<boolean> {
  const rows = await scope.rows(
    moodEntries,
    eq(moodEntries.localDate, localDate),
    except === undefined ? undefined : ne(moodEntries.id, except),
  );
  return rows.length >= LIMITS.moodEntriesPerDay;
}

/**
 * Logs a mood entry with the client's ID. Sending an ID again answers the
 * entry made with it; a deleted entry's ID puts it back (Undo).
 */
export async function createMoodEntry(
  scope: Scope,
  input: CreateMoodEntryRequest,
): Promise<CreateResult<MoodEntry> | CheckInRefusal> {
  scope.mustWrite(moodEntries);
  const same = await getMoodEntry(scope, input.id);
  if (same) return { existing: same };
  const ahead = aheadRefusal(input.localDate);
  if (ahead) return ahead;
  if (isEmptyMood(input)) return { refused: "empty_entry" };
  if (await dayFull(scope, input.localDate)) return { refused: "day_full" };
  const [inserted] = await scope.write([
    scope.insert(moodEntries, {
      id: input.id,
      localDate: input.localDate,
      localTime: input.localTime,
      mood: input.mood,
      energy: input.energy,
      tags: JSON.stringify(input.tags),
      note: input.note,
    }),
  ]);
  const made = inserted[0];
  if (made) return { created: toMoodEntry(made) };
  const again = await getMoodEntry(scope, input.id);
  return again ? { existing: again } : { idTaken: true };
}

/** Changes an entry, if still at the version read. It may not be left empty. */
export async function updateMoodEntry(
  scope: Scope,
  id: string,
  input: UpdateMoodEntryRequest,
): Promise<UpdateResult<MoodEntry> | CheckInRefusal> {
  scope.mustWrite(moodEntries);
  const current = await getMoodEntry(scope, id);
  if (current === null) return null;
  const next = {
    localDate: input.localDate ?? current.localDate,
    localTime: input.localTime ?? current.localTime,
    mood: input.mood !== undefined ? input.mood : current.mood,
    energy: input.energy !== undefined ? input.energy : current.energy,
    tags: input.tags ?? current.tags,
    note: input.note !== undefined ? input.note : current.note,
  };
  const ahead = aheadRefusal(next.localDate);
  if (ahead) return ahead;
  if (isEmptyMood(next)) return { refused: "empty_entry" };
  if (next.localDate !== current.localDate && (await dayFull(scope, next.localDate, id))) {
    return { refused: "day_full" };
  }
  const [updated] = await scope.write([
    scope.update(moodEntries, id, input.version, { ...next, tags: JSON.stringify(next.tags) }),
  ]);
  const row = updated[0];
  if (row) return { updated: toMoodEntry(row) };
  const now = await getMoodEntry(scope, id);
  return now ? { stale: now } : null;
}

export async function deleteMoodEntry(scope: Scope, id: string): Promise<void> {
  scope.mustWrite(moodEntries);
  await scope.write([scope.remove(moodEntries, id)]);
}
