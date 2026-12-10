import type {
  CreateMindfulSessionRequest,
  MindfulKind,
  MindfulSession,
  UpdateMindfulSessionRequest,
} from "@fitnessflare/schema";
import { asc, desc, eq, gte, lte } from "drizzle-orm";
import { mindfulSessions } from "../core/schema";
import type { Scope } from "../core/scope";
import { aheadRefusal, type CheckInRefusal } from "./checkin";
import type { CreateResult, UpdateResult } from "./water";

// Mindfulness sessions (T2.6, Phase 2 plan §6.5, feature spec §26): minutes,
// a kind, the time it started and a note, typed or timed on the phone. A
// running timer is the phone's alone; only the finished session is sent.

type Row = typeof mindfulSessions.$inferSelect;

export function toMindfulSession(row: Row): MindfulSession {
  return {
    id: row.id,
    localDate: row.localDate,
    localTime: row.localTime,
    minutes: row.minutes,
    kind: row.kind as MindfulKind,
    note: row.note,
    version: row.version,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/** The sessions between two days, both included, the newest first. */
export async function listMindfulSessions(
  scope: Scope,
  from: string,
  to: string,
): Promise<MindfulSession[]> {
  const rows = await scope
    .rows(mindfulSessions, gte(mindfulSessions.localDate, from), lte(mindfulSessions.localDate, to))
    .orderBy(
      desc(mindfulSessions.localDate),
      desc(mindfulSessions.localTime),
      desc(mindfulSessions.id),
    );
  return rows.map(toMindfulSession);
}

export async function getMindfulSession(scope: Scope, id: string): Promise<MindfulSession | null> {
  const row = await scope.rows(mindfulSessions, eq(mindfulSessions.id, id)).get();
  return row ? toMindfulSession(row) : null;
}

/** A day's sessions, the earliest first. */
export function mindfulnessOnQuery(scope: Scope, localDate: string) {
  return scope
    .rows(mindfulSessions, eq(mindfulSessions.localDate, localDate))
    .orderBy(asc(mindfulSessions.localTime), asc(mindfulSessions.id));
}

/**
 * Logs a session with the client's ID. Sending an ID again answers the
 * session made with it; a deleted session's ID puts it back (Undo).
 */
export async function createMindfulSession(
  scope: Scope,
  input: CreateMindfulSessionRequest,
): Promise<CreateResult<MindfulSession> | CheckInRefusal> {
  scope.mustWrite(mindfulSessions);
  const same = await getMindfulSession(scope, input.id);
  if (same) return { existing: same };
  const ahead = aheadRefusal(input.localDate);
  if (ahead) return ahead;
  const [inserted] = await scope.write([
    scope.insert(mindfulSessions, {
      id: input.id,
      localDate: input.localDate,
      localTime: input.localTime,
      minutes: input.minutes,
      kind: input.kind,
      note: input.note,
    }),
  ]);
  const made = inserted[0];
  if (made) return { created: toMindfulSession(made) };
  const again = await getMindfulSession(scope, input.id);
  return again ? { existing: again } : { idTaken: true };
}

/** Changes a session, if still at the version read. */
export async function updateMindfulSession(
  scope: Scope,
  id: string,
  input: UpdateMindfulSessionRequest,
): Promise<UpdateResult<MindfulSession> | CheckInRefusal> {
  scope.mustWrite(mindfulSessions);
  const current = await getMindfulSession(scope, id);
  if (current === null) return null;
  const ahead = aheadRefusal(input.localDate ?? current.localDate);
  if (ahead) return ahead;
  const { version, ...changes } = input;
  const [updated] = await scope.write([scope.update(mindfulSessions, id, version, changes)]);
  const row = updated[0];
  if (row) return { updated: toMindfulSession(row) };
  const now = await getMindfulSession(scope, id);
  return now ? { stale: now } : null;
}

export async function deleteMindfulSession(scope: Scope, id: string): Promise<void> {
  scope.mustWrite(mindfulSessions);
  await scope.write([scope.remove(mindfulSessions, id)]);
}
