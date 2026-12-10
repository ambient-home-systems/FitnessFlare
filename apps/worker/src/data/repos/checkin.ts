import { type FieldIssue, isAhead, type LocalDate } from "@fitnessflare/schema";
import { desc, lte } from "drizzle-orm";
import { profiles } from "../core/schema";
import type { Scope } from "../core/scope";

// What the check-in rows of T2.6 share: fasts, mood entries, mindfulness and
// sleep sessions each refuse a write with one of these, and hold the rules of
// feature spec §18.2 (nothing logged ahead, no time later than now).

export type CheckInRefusal = {
  refused:
    | "day_ahead"
    | "in_future"
    | "wrong_day"
    | "day_full"
    | "fasting_not_offered"
    | "invalid_fast"
    | "invalid_sleep"
    | "empty_entry";
  issues?: FieldIssue[];
};

/** A day more than one day past the server's UTC date is refused (feature spec §18.2). */
export function aheadRefusal(localDate: LocalDate): CheckInRefusal | null {
  return isAhead(localDate, new Date()) ? { refused: "day_ahead" } : null;
}

/** The birth date on the profile in force on a day, or null. */
export async function birthDateOn(scope: Scope, localDate: LocalDate): Promise<LocalDate | null> {
  const profile = await scope
    .rows(profiles, lte(profiles.effectiveFrom, localDate))
    .orderBy(desc(profiles.effectiveFrom), desc(profiles.updatedAt))
    .get();
  return profile?.birthDate ?? null;
}

/** Whether a failed write broke a unique index of this table, by the index's first column. */
export function brokeUnique(error: unknown, column: string): boolean {
  for (let cause = error; cause instanceof Error; cause = cause.cause) {
    if (cause.message.includes(`UNIQUE constraint failed: ${column}`)) return true;
  }
  return false;
}
