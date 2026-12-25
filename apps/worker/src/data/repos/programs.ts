import {
  type MarkSessionRequest,
  type MoveWeekRequest,
  moveToWeek,
  nextSession,
  type ProgramDone,
  ProgramDone as ProgramDoneSchema,
  type ProgramEnrolment,
  ProgramKey,
  ProgramWeekdays,
  programOf,
  repeatWeek,
  type SessionMark,
  Sport,
  type StartProgramRequest,
  type StopProgramRequest,
  sessionPlace,
  startingAt,
  type UpdateEnrolmentRequest,
  wearsShoes,
  weeksToBeginAt,
} from "@fitnessflare/schema";
import { desc, eq, isNotNull, isNull, sql } from "drizzle-orm";
import { RowMoved } from "../core/errors";
import { activities, programEnrolments } from "../core/schema";
import type { Scope, Write } from "../core/scope";
import { aheadRefusal } from "./checkin";
import type { CreateResult, UpdateResult } from "./water";

// Run programs (T3.18, Phase 3 plan §9.7, feature spec §70): a member's time
// on one of the shared package's programs, with each session's mark. One
// program at a time, held by the partial unique index on the member where
// `ended_on` is null, so two starts racing leave one. When a session falls
// is the shared `nextFallsOn()`'s, on the phone and here alike; the server
// keeps the marks and checks that sessions are marked in order.
//
// A session done by an activity is undone when the activity is deleted:
// `deleteActivity()` takes the mark away in the same batch
// (`sessionsOfActivity()`), and a mark whose activity is gone for any other
// reason is left out when read.

type Row = typeof programEnrolments.$inferSelect;

function rawDone(row: Row): ProgramDone {
  return ProgramDoneSchema.parse(JSON.parse(row.done));
}

function toEnrolment(row: Row, alive: (activityId: string) => boolean): ProgramEnrolment {
  const done: ProgramDone = {};
  for (const [key, mark] of Object.entries(rawDone(row))) {
    if (mark.kind !== "activity" || alive(mark.activityId)) done[key] = mark;
  }
  return {
    id: row.id,
    program: ProgramKey.parse(row.program),
    startsOn: row.startsOn,
    weekdays: ProgramWeekdays.parse(JSON.parse(row.weekdays)),
    done,
    endedOn: row.endedOn,
    version: row.version,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/** The activities the rows' marks name, as a test of which are still the member's. One read. */
async function aliveIn(scope: Scope, rows: readonly Row[]): Promise<(id: string) => boolean> {
  const named = rows.flatMap((row) =>
    Object.values(rawDone(row)).flatMap((mark) =>
      mark.kind === "activity" ? [mark.activityId] : [],
    ),
  );
  if (named.length === 0) return () => true;
  const found = await scope.rows(
    activities,
    sql`${activities.id} IN (SELECT value FROM json_each(${JSON.stringify(named)}))`,
  );
  const ids = new Set(found.map((a) => a.id));
  return (id) => ids.has(id);
}

async function enrolmentsOf(scope: Scope, rows: readonly Row[]): Promise<ProgramEnrolment[]> {
  const alive = await aliveIn(scope, rows);
  return rows.map((row) => toEnrolment(row, alive));
}

async function readOne(scope: Scope, row: Row | undefined): Promise<ProgramEnrolment | null> {
  return row ? ((await enrolmentsOf(scope, [row]))[0] ?? null) : null;
}

export async function getEnrolment(scope: Scope, id: string): Promise<ProgramEnrolment | null> {
  return await readOne(
    scope,
    await scope.rows(programEnrolments, eq(programEnrolments.id, id)).get(),
  );
}

async function currentRow(scope: Scope): Promise<Row | undefined> {
  return await scope.rows(programEnrolments, isNull(programEnrolments.endedOn)).get();
}

/** The program in progress, or null, and earlier ones, the latest stopped first (feature spec §70.4). */
export async function listEnrolments(
  scope: Scope,
): Promise<{ current: ProgramEnrolment | null; earlier: ProgramEnrolment[] }> {
  const [open, ended] = await scope.read([
    scope.rows(programEnrolments, isNull(programEnrolments.endedOn)).limit(1),
    scope
      .rows(programEnrolments, isNotNull(programEnrolments.endedOn))
      .orderBy(desc(programEnrolments.endedOn), desc(programEnrolments.updatedAt)),
  ]);
  const all = await enrolmentsOf(scope, [...open, ...ended]);
  return { current: open.length > 0 ? (all[0] ?? null) : null, earlier: all.slice(open.length) };
}

/** Why a program could not be started or a session marked. */
export type ProgramRefusal =
  | { refused: "day_ahead" }
  /** A program stopped: its sessions are kept as they were. */
  | { refused: "ended" }
  /** A session key the program does not have. */
  | { refused: "no_session" }
  /**
   * A session after the next one, which waits its turn (feature spec §70.3),
   * or one passed over, reached only by moving back to its week (§70.6).
   */
  | { refused: "not_next" }
  /** A week the program cannot begin at or move to (feature spec §70.6). */
  | { refused: "no_week" }
  /** An activity that is not the member's. */
  | { refused: "no_activity" }
  /** An activity of a sport a program session is not (a run, a walk or a hike only). */
  | { refused: "activity_sport" }
  /** An activity that already does another of the program's sessions. */
  | { refused: "activity_used" };

/** Another program is in progress: the start is refused with it, so the screen can ask. */
export type InProgress = { inProgress: ProgramEnrolment };

/**
 * "Start" (feature spec §70.1), with the client's ID. With a program in
 * progress the start is refused with it, unless `replaces` names that one at
 * the version read, which is stopped in the same batch. Two starts racing
 * leave one: the second breaks the open-program index and writes nothing.
 */
export async function startProgram(
  scope: Scope,
  input: StartProgramRequest,
): Promise<CreateResult<ProgramEnrolment> | InProgress | ProgramRefusal> {
  scope.mustWrite(programEnrolments);
  const same = await getEnrolment(scope, input.id);
  if (same) return { existing: same };
  if (input.replaces !== null && aheadRefusal(input.replaces.endedOn)) {
    return { refused: "day_ahead" };
  }
  const program = programOf(input.program);
  if (!weeksToBeginAt(program).includes(input.firstWeek)) return { refused: "no_week" };
  const open = await currentRow(scope);
  if (open && (input.replaces === null || input.replaces.id !== open.id)) {
    return { inProgress: (await readOne(scope, open)) as ProgramEnrolment };
  }
  const insert = scope.insert(
    programEnrolments,
    {
      id: input.id,
      program: input.program,
      startsOn: input.startsOn,
      weekdays: JSON.stringify(input.weekdays),
      // Beginning at a later week passes the weeks before over, on the first day.
      done: JSON.stringify(startingAt(program, input.firstWeek, input.startsOn)),
      endedOn: null,
    },
    // A start that races another breaks the open-program index: nothing is
    // written, and the program in progress is read back below.
    { onConflict: "any" },
  );
  let made: Row | undefined;
  try {
    made =
      open && input.replaces !== null
        ? (
            await scope.write([
              // The one in progress is stopped first, so the new one may open.
              scope.updateOrFail(programEnrolments, open.id, input.replaces.version, {
                endedOn: input.replaces.endedOn,
              }),
              insert,
            ])
          )[1][0]
        : (await scope.write([insert]))[0][0];
  } catch (error) {
    // The one in progress changed since it was read: ask again.
    if (!(error instanceof RowMoved)) throw error;
  }
  if (made) return { created: (await readOne(scope, made)) as ProgramEnrolment };
  const again = await getEnrolment(scope, input.id);
  if (again) return { existing: again };
  const now = await currentRow(scope);
  return now ? { inProgress: (await readOne(scope, now)) as ProgramEnrolment } : { idTaken: true };
}

/** Writes a program's row at the version read, and answers it as it then is. */
async function change(
  scope: Scope,
  row: Row,
  version: number,
  values: Partial<{ weekdays: string; done: string; endedOn: string | null }>,
): Promise<UpdateResult<ProgramEnrolment>> {
  const [updated] = await scope.write([scope.update(programEnrolments, row.id, version, values)]);
  const changed = updated[0];
  if (changed) return { updated: (await readOne(scope, changed)) as ProgramEnrolment };
  const current = await getEnrolment(scope, row.id);
  return current ? { stale: current } : null;
}

/** Changes the weekdays, which changes when the next session falls and nothing before it. */
export async function updateEnrolment(
  scope: Scope,
  id: string,
  input: UpdateEnrolmentRequest,
): Promise<UpdateResult<ProgramEnrolment> | ProgramRefusal> {
  scope.mustWrite(programEnrolments);
  const row = await scope.rows(programEnrolments, eq(programEnrolments.id, id)).get();
  if (!row) return null;
  if (row.endedOn !== null) return { refused: "ended" };
  return await change(scope, row, input.version, { weekdays: JSON.stringify(input.weekdays) });
}

/** "Stop this program" (feature spec §70.4): its place and marks are kept under earlier programs. */
export async function stopProgram(
  scope: Scope,
  id: string,
  input: StopProgramRequest,
): Promise<UpdateResult<ProgramEnrolment> | ProgramRefusal> {
  scope.mustWrite(programEnrolments);
  const row = await scope.rows(programEnrolments, eq(programEnrolments.id, id)).get();
  if (!row) return null;
  if (row.endedOn !== null) return { refused: "ended" };
  if (aheadRefusal(input.endedOn)) return { refused: "day_ahead" };
  return await change(scope, row, input.version, { endedOn: input.endedOn });
}

/**
 * Reads a program in progress for a change to its marks: null when the scope
 * cannot see it, a refusal when it was stopped, and its marks as read (with
 * any whose activity is gone left out).
 */
async function openForMarks(
  scope: Scope,
  id: string,
): Promise<{ row: Row; done: ProgramDone } | ProgramRefusal | null> {
  const row = await scope.rows(programEnrolments, eq(programEnrolments.id, id)).get();
  if (!row) return null;
  if (row.endedOn !== null) return { refused: "ended" };
  const alive = await aliveIn(scope, [row]);
  return { row, done: toEnrolment(row, alive).done };
}

/**
 * Marks a session (feature spec §70.2): the next one, done by a tick, an
 * activity or skipped; or a session already marked, given another mark (a
 * tick replaced by the activity brought in later). A session past the next
 * waits its turn. An activity must be the member's own run, walk or hike,
 * doing no other session of this program, and the mark takes its day.
 */
export async function markSession(
  scope: Scope,
  id: string,
  session: string,
  input: MarkSessionRequest,
): Promise<UpdateResult<ProgramEnrolment> | ProgramRefusal> {
  scope.mustWrite(programEnrolments);
  const open = await openForMarks(scope, id);
  if (open === null || "refused" in open) return open;
  const { row, done } = open;
  const program = programOf(ProgramKey.parse(row.program));
  if (sessionPlace(program, session) === null) return { refused: "no_session" };
  if (done[session]?.kind === "passed") return { refused: "not_next" };
  if (done[session] === undefined && nextSession(program, done) !== session) {
    return { refused: "not_next" };
  }
  let mark: SessionMark;
  if (input.mark.kind === "activity") {
    const { activityId } = input.mark;
    const activity = await scope.rows(activities, eq(activities.id, activityId)).get();
    if (!activity) return { refused: "no_activity" };
    if (!wearsShoes(Sport.parse(activity.sport))) return { refused: "activity_sport" };
    const elsewhere = Object.entries(done).some(
      ([key, m]) => key !== session && m.kind === "activity" && m.activityId === activityId,
    );
    if (elsewhere) return { refused: "activity_used" };
    mark = { kind: "activity", activityId, day: activity.localDate };
  } else {
    if (aheadRefusal(input.mark.day)) return { refused: "day_ahead" };
    mark = input.mark;
  }
  return await change(scope, row, input.version, {
    done: JSON.stringify({ ...done, [session]: mark }),
  });
}

/** "Not done" (feature spec §70.2): the session's mark taken away. Its activity stays an activity. */
export async function unmarkSession(
  scope: Scope,
  id: string,
  session: string,
  version: number,
): Promise<UpdateResult<ProgramEnrolment> | ProgramRefusal> {
  scope.mustWrite(programEnrolments);
  const open = await openForMarks(scope, id);
  if (open === null || "refused" in open) return open;
  const { row, done } = open;
  if (sessionPlace(programOf(ProgramKey.parse(row.program)), session) === null) {
    return { refused: "no_session" };
  }
  // A session passed over is reached by moving back to its week (feature spec §70.6).
  if (done[session]?.kind === "passed") return { refused: "not_next" };
  const { [session]: _gone, ...rest } = done;
  return await change(scope, row, version, { done: JSON.stringify(rest) });
}

/** "Repeat this week" (feature spec §70.3): the shared `repeatWeek()`'s marks. */
export async function repeatProgramWeek(
  scope: Scope,
  id: string,
  version: number,
): Promise<UpdateResult<ProgramEnrolment> | ProgramRefusal> {
  scope.mustWrite(programEnrolments);
  const open = await openForMarks(scope, id);
  if (open === null || "refused" in open) return open;
  const { row, done } = open;
  const enrolment = toEnrolment(row, () => true);
  return await change(scope, row, version, {
    done: JSON.stringify(repeatWeek({ ...enrolment, done })),
  });
}

/**
 * "Move to another week" (feature spec §70.6): the shared `moveToWeek()`'s
 * marks on the day of the move. Back takes the marks of that week and after
 * away; forward passes over every session before it not yet marked.
 */
export async function moveProgramWeek(
  scope: Scope,
  id: string,
  input: MoveWeekRequest,
): Promise<UpdateResult<ProgramEnrolment> | ProgramRefusal> {
  scope.mustWrite(programEnrolments);
  const open = await openForMarks(scope, id);
  if (open === null || "refused" in open) return open;
  const { row, done } = open;
  const enrolment = toEnrolment(row, () => true);
  if (input.week > programOf(enrolment.program).weeks.length) return { refused: "no_week" };
  if (aheadRefusal(input.day)) return { refused: "day_ahead" };
  return await change(scope, row, input.version, {
    done: JSON.stringify(moveToWeek({ ...enrolment, done }, input.week, input.day)),
  });
}

/**
 * The writes that take an activity's marks off every program of the
 * member's, stopped ones included, for `deleteActivity()`'s batch: a session
 * done by an activity is undone when the activity is deleted. Each is
 * written at the version read, and fails the whole batch if the program has
 * moved on since (`RowMoved`), so the delete is tried again on what is there.
 */
export async function sessionsOfActivity(scope: Scope, activityId: string): Promise<Write[]> {
  scope.mustWrite(programEnrolments);
  const rows = await scope.rows(
    programEnrolments,
    sql`EXISTS (SELECT 1 FROM json_each(${programEnrolments.done})
                WHERE json_extract(value, '$.activityId') = ${activityId})`,
  );
  return rows.map((row) => {
    const done = Object.fromEntries(
      Object.entries(rawDone(row)).filter(
        ([, mark]) => !(mark.kind === "activity" && mark.activityId === activityId),
      ),
    );
    return scope.updateOrFail(programEnrolments, row.id, row.version, {
      done: JSON.stringify(done),
    });
  });
}

/**
 * Removes a program outright. No route does: a program is stopped and kept
 * under earlier programs (feature spec §70.4). The permission matrix removes
 * one through it, as it removes a workout.
 */
export async function removeEnrolment(scope: Scope, id: string): Promise<void> {
  scope.mustWrite(programEnrolments);
  await scope.write([scope.remove(programEnrolments, id)]);
}
