import { z } from "zod";
import { LocalDate } from "./dates";
import { TEST_KINDS, TestKind, testValueOk } from "./fitnessTests";
import { Id } from "./id";
import { Note, Timestamp } from "./primitives";
import { ProgramDone, ProgramKey, ProgramWeekdays, SessionKey } from "./programs";
import { ExerciseRef } from "./training";

/*
 * Fitness tests and run programs on the server (Phase 3 plan §9.6 and §9.7,
 * feature spec §69 and §70; T3.18): what the routes take and answer. The
 * tests themselves, their ranges and what an activity gives one are
 * `fitnessTests.ts`'s; the programs, their sessions and when a session falls
 * are `programs.ts`'s, which the phone and the server both use.
 *
 * Both are written with a connection (feature spec §60.1).
 */

// ---------------------------------------------------------------------------
// Fitness tests (feature spec §69).

/** The tests an activity can give a result for: push-ups and a one-rep maximum are typed. */
export const ACTIVITY_TESTS = ["twelve_minute_run", "five_km", "max_heart_rate"] as const;
export const ActivityTest = z.enum(ACTIVITY_TESTS);
export type ActivityTest = z.infer<typeof ActivityTest>;

/**
 * A result as the member reads it: a number in its test's unit
 * (`TEST_UNITS`), on a day. `activityId` names the activity it was worked
 * out from, whose day and number it keeps; `exerciseRef` names a one-rep
 * maximum's exercise and is null for every other test. Nothing is graded,
 * and Cooper's estimate is the phone's to show (`cooperShown()`).
 */
export const FitnessTest = z.object({
  id: Id,
  kind: TestKind,
  localDate: LocalDate,
  value: z.number(),
  activityId: Id.nullable(),
  exerciseRef: ExerciseRef.nullable(),
  note: z.string().nullable(),
  version: z.number().int().positive(),
  createdAt: Timestamp,
  updatedAt: Timestamp,
});
export type FitnessTest = z.infer<typeof FitnessTest>;

type Typed = { kind: TestKind; value: number; exerciseRef: string | null };

/** A one-rep maximum names its exercise; no other test names one. */
const exerciseFits = (body: { kind: TestKind; exerciseRef: string | null }) =>
  (body.kind === "one_rep_max") === (body.exerciseRef !== null);
const EXERCISE_FITS = {
  message: "A one-rep maximum names its exercise, and no other test does",
  path: ["exerciseRef"],
};
const valueFits = (body: Typed) => testValueOk(body.kind, body.value);
const VALUE_FITS = { message: "Check this number", path: ["value"] };

const typedRules = <S extends z.ZodType<Typed>>(schema: S) =>
  schema.refine(exerciseFits, EXERCISE_FITS).refine(valueFits, VALUE_FITS);

/**
 * `POST /fitness-tests`: a result typed, with the client's ID, on a day no
 * later than today (feature spec §69, "Add a result").
 */
export const CreateTypedTestRequest = typedRules(
  z
    .object({
      id: Id,
      kind: TestKind,
      localDate: LocalDate,
      value: z.number(),
      exerciseRef: ExerciseRef.nullable(),
      note: Note.nullable(),
    })
    .strict(),
);
export type CreateTypedTestRequest = z.infer<typeof CreateTypedTestRequest>;

/**
 * `POST /fitness-tests`: a result worked out from one of the member's
 * activities ("Use an activity"). The server works the number out with
 * `resultFromActivity()` and takes the activity's day; deleting the activity
 * removes the result.
 */
export const CreateActivityTestRequest = z
  .object({
    id: Id,
    kind: ActivityTest,
    activityId: Id,
    note: Note.nullable(),
  })
  .strict();
export type CreateActivityTestRequest = z.infer<typeof CreateActivityTestRequest>;

export const CreateTestRequest = z.union([CreateTypedTestRequest, CreateActivityTestRequest]);
export type CreateTestRequest = z.infer<typeof CreateTestRequest>;

/**
 * `PUT /fitness-tests/:id`: a result changed at the version read. A result
 * from an activity keeps the activity's day and number, so for one of those
 * only the note may change.
 */
export const UpdateTestRequest = z
  .object({
    version: z.number().int().positive(),
    localDate: LocalDate,
    value: z.number(),
    exerciseRef: ExerciseRef.nullable(),
    note: Note.nullable(),
  })
  .strict();
export type UpdateTestRequest = z.infer<typeof UpdateTestRequest>;

/**
 * `GET /fitness-tests?kind=&exerciseRef=&activityId=`: results, the newest
 * day first. A kind gives that test's (a one-rep maximum's narrowed to an
 * exercise when one is named); an activity gives the results made from it.
 */
export const TestsQuery = z
  .object({
    kind: TestKind.optional(),
    exerciseRef: ExerciseRef.optional(),
    activityId: Id.optional(),
  })
  .strict()
  .refine((q) => q.kind !== undefined || q.activityId !== undefined, {
    message: "Name a test or an activity",
    path: ["kind"],
  });
export type TestsQuery = z.infer<typeof TestsQuery>;

export const TestsResponse = z.object({ results: z.array(FitnessTest) });
export type TestsResponse = z.infer<typeof TestsResponse>;

/**
 * `GET /fitness-tests/latest`: the list's rows (feature spec §69): each
 * test's latest result, or none when it has not been tried; a one-rep
 * maximum's is the latest of any exercise.
 */
export const LatestTestsResponse = z.object({
  latest: z.object(
    Object.fromEntries(TEST_KINDS.map((kind) => [kind, FitnessTest.nullable()])) as Record<
      TestKind,
      z.ZodNullable<typeof FitnessTest>
    >,
  ),
});
export type LatestTestsResponse = z.infer<typeof LatestTestsResponse>;

export const TestResponse = z.object({ result: FitnessTest });
export type TestResponse = z.infer<typeof TestResponse>;

// ---------------------------------------------------------------------------
// Run programs (feature spec §70).

/**
 * A member's time on a program, as they read it. `done` holds each marked
 * session's mark; a mark whose activity has been deleted is not in it.
 * `endedOn` is the day it was stopped, or null while it is the one in
 * progress. When the next session falls is the phone's to work out, with
 * `nextFallsOn()`.
 */
export const ProgramEnrolment = z.object({
  id: Id,
  program: ProgramKey,
  startsOn: LocalDate,
  weekdays: ProgramWeekdays,
  done: ProgramDone,
  endedOn: LocalDate.nullable(),
  version: z.number().int().positive(),
  createdAt: Timestamp,
  updatedAt: Timestamp,
});
export type ProgramEnrolment = z.infer<typeof ProgramEnrolment>;

/** The one in progress, as read, that a start stops (feature spec §70.1: "Stop it and start this one?"). */
export const StopEnrolment = z
  .object({ id: Id, version: z.number().int().positive(), endedOn: LocalDate })
  .strict();
export type StopEnrolment = z.infer<typeof StopEnrolment>;

/**
 * `POST /program-enrolments`: "Start", with the client's ID, a first day, two
 * or three weekdays and the week to begin at (feature spec §70.6; the weeks
 * before it are passed over on the first day, by the shared `startingAt()`).
 * With another program in progress it is refused unless `replaces` names that
 * one as read, which is stopped in the same batch.
 */
export const StartProgramRequest = z
  .object({
    id: Id,
    program: ProgramKey,
    startsOn: LocalDate,
    weekdays: ProgramWeekdays,
    firstWeek: z.number().int().positive().default(1),
    replaces: StopEnrolment.nullable(),
  })
  .strict();
export type StartProgramRequest = z.infer<typeof StartProgramRequest>;

/** `PUT /program-enrolments/:id`: the weekdays changed, which changes when the next session falls. */
export const UpdateEnrolmentRequest = z
  .object({ version: z.number().int().positive(), weekdays: ProgramWeekdays })
  .strict();
export type UpdateEnrolmentRequest = z.infer<typeof UpdateEnrolmentRequest>;

/** `POST /program-enrolments/:id/stop`: "Stop this program", on a day. */
export const StopProgramRequest = z
  .object({ version: z.number().int().positive(), endedOn: LocalDate })
  .strict();
export type StopProgramRequest = z.infer<typeof StopProgramRequest>;

/**
 * How a session is marked (feature spec §70.2): ticked or skipped on a day,
 * or done by one of the member's activities, whose day the mark takes.
 */
export const SessionMarkRequest = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("tick"), day: LocalDate }).strict(),
  z.object({ kind: z.literal("skipped"), day: LocalDate }).strict(),
  z.object({ kind: z.literal("activity"), activityId: Id }).strict(),
]);
export type SessionMarkRequest = z.infer<typeof SessionMarkRequest>;

/**
 * `PUT /program-enrolments/:id/sessions/:session`: marks the next session,
 * or changes the mark of one already marked (a tick replaced by the activity
 * brought in later).
 */
export const MarkSessionRequest = z
  .object({ version: z.number().int().positive(), mark: SessionMarkRequest })
  .strict();
export type MarkSessionRequest = z.infer<typeof MarkSessionRequest>;

/** `DELETE /program-enrolments/:id/sessions/:session?version=`: "Not done". */
export const UnmarkSessionQuery = z
  .object({ version: z.coerce.number().int().positive() })
  .strict();
export type UnmarkSessionQuery = z.infer<typeof UnmarkSessionQuery>;

/** `POST /program-enrolments/:id/repeat-week`: "Repeat this week", at the version read. */
export const RepeatWeekRequest = z.object({ version: z.number().int().positive() }).strict();
export type RepeatWeekRequest = z.infer<typeof RepeatWeekRequest>;

/**
 * `POST /program-enrolments/:id/move-week`: "Move to another week" (feature
 * spec §70.6), at the version read, on a day: the shared `moveToWeek()`'s marks.
 */
export const MoveWeekRequest = z
  .object({
    version: z.number().int().positive(),
    week: z.number().int().positive(),
    day: LocalDate,
  })
  .strict();
export type MoveWeekRequest = z.infer<typeof MoveWeekRequest>;

/** A session's key in a route, checked against its program by the server. */
export const SessionParam = SessionKey;

/**
 * `GET /program-enrolments`: the program in progress, or none, and earlier
 * programs, the latest stopped first (feature spec §70.4).
 */
export const EnrolmentsResponse = z.object({
  current: ProgramEnrolment.nullable(),
  earlier: z.array(ProgramEnrolment),
});
export type EnrolmentsResponse = z.infer<typeof EnrolmentsResponse>;

export const EnrolmentResponse = z.object({ enrolment: ProgramEnrolment });
export type EnrolmentResponse = z.infer<typeof EnrolmentResponse>;

/** A start refused because another program is in progress: that one, so the screen can ask. */
export const ProgramInProgressBody = z.object({ current: ProgramEnrolment });
export type ProgramInProgressBody = z.infer<typeof ProgramInProgressBody>;
