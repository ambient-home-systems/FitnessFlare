import {
  type CreateSleepSessionRequest,
  checkSleep,
  couldBeDayOf,
  isLater,
  LIMITS,
  SLEEP_SUMMARY_FIELDS,
  type SleepProblem,
  type SleepSession,
  type SleepStageSpan,
  type UpdateSleepSessionRequest,
} from "@fitnessflare/schema";
import { asc, desc, eq, gte, lte, ne } from "drizzle-orm";
import { sleepSessions } from "../core/schema";
import type { Scope } from "../core/scope";
import { aheadRefusal, type CheckInRefusal } from "./checkin";
import type { CreateResult, UpdateResult } from "./water";

// Sleep sessions (T2.6, Phase 2 plan §6.5, feature spec §27): a bedtime and a
// wake time, listed on the day the member woke. A nap is a session of its
// own, at most `LIMITS.sleepSessionsPerDay` ending on a day. Sessions may
// overlap: the screen says so, and the server does not refuse it (feature
// spec §36). The summaries and stages come from an import; changing either
// time removes them.

type Row = typeof sleepSessions.$inferSelect;

export function toSleepSession(row: Row): SleepSession {
  return {
    id: row.id,
    localDate: row.localDate,
    startedAt: row.startedAt,
    endedAt: row.endedAt,
    asleepMinutes: row.asleepMinutes,
    awakeMinutes: row.awakeMinutes,
    lightMinutes: row.lightMinutes,
    deepMinutes: row.deepMinutes,
    remMinutes: row.remMinutes,
    stages: row.stages === null ? null : (JSON.parse(row.stages) as SleepStageSpan[]),
    note: row.note,
    version: row.version,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

const PROBLEM: Record<SleepProblem["code"], string> = {
  endsBeforeStart: "The wake time is after the bedtime",
  tooLong: "A session is at most 24 hours long",
  summaryTooLong: "That is longer than the session",
  stagesTooLong: "The stages add up to more than the time they are part of",
  stageOutside: "A stage is outside the session",
};

type Night = Omit<CreateSleepSessionRequest, "id" | "note">;

/** Everything a session must pass before it is written. */
function checkWrite(night: Night): CheckInRefusal | null {
  const ahead = aheadRefusal(night.localDate);
  if (ahead) return ahead;
  const now = new Date();
  if (isLater(night.startedAt, now) || isLater(night.endedAt, now)) {
    return { refused: "in_future" };
  }
  const problems = checkSleep(night);
  if (problems.length > 0) {
    return {
      refused: "invalid_sleep",
      issues: problems.map(({ code, field }) => ({
        path: [field],
        code,
        message: PROBLEM[code],
      })),
    };
  }
  // A night belongs to the day the member woke (feature spec §27).
  if (!couldBeDayOf(night.localDate, night.endedAt)) return { refused: "wrong_day" };
  return null;
}

/** The sessions that ended between two days, both included, the newest first. */
export async function listSleepSessions(
  scope: Scope,
  from: string,
  to: string,
): Promise<SleepSession[]> {
  const rows = await scope
    .rows(sleepSessions, gte(sleepSessions.localDate, from), lte(sleepSessions.localDate, to))
    .orderBy(desc(sleepSessions.localDate), desc(sleepSessions.endedAt), desc(sleepSessions.id));
  return rows.map(toSleepSession);
}

export async function getSleepSession(scope: Scope, id: string): Promise<SleepSession | null> {
  const row = await scope.rows(sleepSessions, eq(sleepSessions.id, id)).get();
  return row ? toSleepSession(row) : null;
}

/** The sessions that ended on a day, the earliest first. */
export function sleepOnQuery(scope: Scope, localDate: string) {
  return scope
    .rows(sleepSessions, eq(sleepSessions.localDate, localDate))
    .orderBy(asc(sleepSessions.endedAt), asc(sleepSessions.id));
}

async function dayFull(scope: Scope, localDate: string, except?: string): Promise<boolean> {
  const rows = await scope.rows(
    sleepSessions,
    eq(sleepSessions.localDate, localDate),
    except === undefined ? undefined : ne(sleepSessions.id, except),
  );
  return rows.length >= LIMITS.sleepSessionsPerDay;
}

/**
 * Logs a session with the client's ID. Sending an ID again answers the
 * session made with it; a deleted session's ID puts it back (Undo).
 */
export async function createSleepSession(
  scope: Scope,
  input: CreateSleepSessionRequest,
): Promise<CreateResult<SleepSession> | CheckInRefusal> {
  scope.mustWrite(sleepSessions);
  const same = await getSleepSession(scope, input.id);
  if (same) return { existing: same };
  const refusal = checkWrite(input);
  if (refusal) return refusal;
  if (await dayFull(scope, input.localDate)) return { refused: "day_full" };
  const [inserted] = await scope.write([
    scope.insert(sleepSessions, {
      ...input,
      stages: input.stages === null ? null : JSON.stringify(input.stages),
    }),
  ]);
  const made = inserted[0];
  if (made) return { created: toSleepSession(made) };
  const again = await getSleepSession(scope, input.id);
  return again ? { existing: again } : { idTaken: true };
}

/**
 * Changes a session's times, day or note, if still at the version read.
 * Changing either time removes the summaries and stages, which described the
 * night as it was (feature spec §27).
 */
export async function updateSleepSession(
  scope: Scope,
  id: string,
  input: UpdateSleepSessionRequest,
): Promise<UpdateResult<SleepSession> | CheckInRefusal> {
  scope.mustWrite(sleepSessions);
  const current = await getSleepSession(scope, id);
  if (current === null) return null;
  const startedAt = input.startedAt ?? current.startedAt;
  const endedAt = input.endedAt ?? current.endedAt;
  const retimed = startedAt !== current.startedAt || endedAt !== current.endedAt;
  const summaries = retimed
    ? Object.fromEntries(SLEEP_SUMMARY_FIELDS.map((field) => [field, null]))
    : Object.fromEntries(SLEEP_SUMMARY_FIELDS.map((field) => [field, current[field]]));
  const night = {
    localDate: input.localDate ?? current.localDate,
    startedAt,
    endedAt,
    ...(summaries as Pick<SleepSession, (typeof SLEEP_SUMMARY_FIELDS)[number]>),
    stages: retimed ? null : current.stages,
  };
  const refusal = checkWrite(night);
  if (refusal) return refusal;
  if (night.localDate !== current.localDate && (await dayFull(scope, night.localDate, id))) {
    return { refused: "day_full" };
  }
  const [updated] = await scope.write([
    scope.update(sleepSessions, id, input.version, {
      ...night,
      stages: night.stages === null ? null : JSON.stringify(night.stages),
      ...(input.note !== undefined ? { note: input.note } : {}),
    }),
  ]);
  const row = updated[0];
  if (row) return { updated: toSleepSession(row) };
  const now = await getSleepSession(scope, id);
  return now ? { stale: now } : null;
}

export async function deleteSleepSession(scope: Scope, id: string): Promise<void> {
  scope.mustWrite(sleepSessions);
  await scope.write([scope.remove(sleepSessions, id)]);
}
