import { z } from "zod";
import { addDays, LocalDate, WEEKDAYS, Weekday, weekdayOf } from "./dates";
import { Id } from "./id";
import { LIMITS } from "./primitives";
import type { TimerShape } from "./timers";

/*
 * Run programs (Phase 3 plan §9.7, feature spec §70 and §71; T3.16): the
 * three programs written fresh for this project on 22 Dec 2026, as data, and
 * the one rule for when a session falls, which the phone and the server
 * both use. Their words (names, who each is for, how each is done) are the
 * web app's, in `strings/`, by the program's key.
 *
 * A program is weeks of sessions; a session is a list of steps, each one of
 * four kinds (walk, run, easy, steady) by time or by distance, with a
 * repeated group held as a group and its count. A session's key is its week
 * and its number, "3-2" for week 3's second, and is what a member's progress
 * names. Every program here has three sessions a week.
 *
 * Every session is a Default, and the owner reads them at the design gate
 * (T3.23) before they ship.
 *
 * A member fits a program to themselves (feature spec §70.6, Defaults for the
 * owner to see): Walking start below First 5K, beginning at a later week
 * (the weeks before are marked "passed"), two or three days a week, and
 * moving to another week while on it.
 */

export const STEP_KINDS = ["walk", "run", "easy", "steady"] as const;
export const StepKind = z.enum(STEP_KINDS);
export type StepKind = z.infer<typeof StepKind>;

/** One step: its kind, and its time in seconds or its distance in metres. */
export type ProgramStep =
  | { kind: StepKind; seconds: number; metres?: undefined }
  | { kind: StepKind; metres: number; seconds?: undefined };

/** A group of steps done `times` times over. */
export type ProgramRepeat = { times: number; steps: ProgramStep[] };

export type SessionItem = ProgramStep | ProgramRepeat;
export type ProgramSession = SessionItem[];

/** In order of what each asks, the gentlest first, as the list shows them. */
export const PROGRAM_KEYS = ["walking_start", "first_5k", "5k_to_10k", "steady_running"] as const;
export const ProgramKey = z.enum(PROGRAM_KEYS);
export type ProgramKey = z.infer<typeof ProgramKey>;

export type Program = {
  key: ProgramKey;
  /** Sessions in each week, in order. */
  weeks: ProgramSession[][];
  /** The programs it leads on to, offered when it ends (feature spec §70.4). */
  next: ProgramKey[];
};

/** Sessions in each of a program's weeks, in every program here. */
export const SESSIONS_A_WEEK = 3;

/**
 * How many days a week a member may choose (feature spec §70.6, Default):
 * three, one a session of a program's week, or two, which spreads the same
 * sessions over more weeks. The sessions and their order never change.
 */
export const DAYS_A_WEEK = [2, 3] as const;

const min = (minutes: number) => Math.round(minutes * 60);
const walk = (minutes: number): ProgramStep => ({ kind: "walk", seconds: min(minutes) });
const run = (minutes: number): ProgramStep => ({ kind: "run", seconds: min(minutes) });
const easy = (minutes: number): ProgramStep => ({ kind: "easy", seconds: min(minutes) });
const steady = (minutes: number): ProgramStep => ({ kind: "steady", seconds: min(minutes) });
const times = (count: number, ...steps: ProgramStep[]): ProgramRepeat => ({ times: count, steps });
const thrice = (session: ProgramSession): ProgramSession[] => [session, session, session];

/** First 5K's sessions: a 5-minute walk, the steps, a 5-minute walk; then runs alone (§71.1). */
const walked = (...items: SessionItem[]): ProgramSession => [walk(5), ...items, walk(5)];

/** Walking start: brisk walks from 10 minutes to 30, the way into First 5K (§71.0). */
const WALKING_START: Program = {
  key: "walking_start",
  weeks: [
    [[walk(10)], [walk(12)], [walk(15)]],
    [[walk(15)], [walk(15)], [walk(20)]],
    [[walk(20)], [walk(20)], [walk(25)]],
    [[walk(25)], [walk(25)], [walk(30)]],
  ],
  next: ["first_5k"],
};

const FIRST_5K: Program = {
  key: "first_5k",
  weeks: [
    thrice(walked(times(10, run(1), walk(1.5)))),
    thrice(walked(times(6, run(2), walk(2)))),
    thrice(walked(times(5, run(3), walk(2)))),
    thrice(walked(times(4, run(4), walk(2)))),
    thrice(walked(times(4, run(5), walk(2)))),
    thrice(walked(times(3, run(7), walk(2)))),
    thrice(walked(times(3, run(8), walk(2)))),
    thrice(walked(times(2, run(13), walk(2)))),
    [
      walked(run(15), walk(2), run(12)),
      walked(run(15), walk(2), run(12)),
      walked(run(20), walk(2), run(8)),
    ],
    [walked(run(25)), walked(run(28)), walked(run(30))],
  ],
  next: ["5k_to_10k", "steady_running"],
};

const FIVE_TO_TEN: Program = {
  key: "5k_to_10k",
  weeks: [
    [[easy(30)], [easy(10), times(3, steady(3), easy(2)), easy(10)], [easy(35)]],
    [[easy(30)], [easy(10), times(4, steady(3), easy(2)), easy(10)], [easy(40)]],
    [[easy(30)], [easy(10), times(3, steady(5), easy(3)), easy(6)], [easy(45)]],
    [[easy(25)], [easy(30)], [easy(40)]],
    [[easy(35)], [easy(10), times(4, steady(5), easy(2)), easy(7)], [easy(50)]],
    [[easy(35)], [easy(10), times(2, steady(10), easy(3)), easy(9)], [easy(55)]],
    [[easy(35)], [easy(10), steady(20), easy(10)], [easy(60)]],
    [[easy(30)], [easy(25)], [{ kind: "easy", metres: 10_000 }]],
  ],
  next: ["steady_running"],
};

const STEADY: Program = {
  key: "steady_running",
  weeks: [
    [[easy(25)], [easy(25)], [easy(30)]],
    [[easy(25)], [easy(30)], [easy(35)]],
    [[easy(30)], [easy(30)], [easy(40)]],
    [[easy(25)], [easy(25)], [easy(30)]],
    [[easy(30)], [easy(30)], [easy(40)]],
    [[easy(30)], [easy(35)], [easy(45)]],
    [[easy(30)], [easy(35)], [easy(50)]],
    [[easy(30)], [easy(30)], [easy(40)]],
  ],
  next: ["steady_running"],
};

export const PROGRAMS: Record<ProgramKey, Program> = {
  walking_start: WALKING_START,
  first_5k: FIRST_5K,
  "5k_to_10k": FIVE_TO_TEN,
  steady_running: STEADY,
};

export function programOf(key: ProgramKey): Program {
  return PROGRAMS[key];
}

// ---------------------------------------------------------------------------
// Sessions.

/** A session's key: its week and its number, from 1. */
export const SessionKey = z.string().regex(/^[1-9]\d?-[1-9]$/, "Not a session");
export type SessionKey = z.infer<typeof SessionKey>;

export function sessionKey(week: number, session: number): SessionKey {
  return `${week}-${session}`;
}

/** Every session's key, in the order they are done. */
export function sessionKeys(program: Program): SessionKey[] {
  return program.weeks.flatMap((week, w) => week.map((_, s) => sessionKey(w + 1, s + 1)));
}

/** A session's week and number, or null for a key the program does not have. */
export function sessionPlace(
  program: Program,
  key: string,
): { week: number; session: number; steps: ProgramSession } | null {
  const match = /^(\d+)-(\d+)$/.exec(key);
  if (!match) return null;
  const week = Number(match[1]);
  const session = Number(match[2]);
  const steps = program.weeks[week - 1]?.[session - 1];
  return steps ? { week, session, steps } : null;
}

const isRepeat = (item: SessionItem): item is ProgramRepeat => "times" in item;

/** A session's steps one after another, its repeats written out. */
export function expandSteps(session: ProgramSession): ProgramStep[] {
  return session.flatMap((item) =>
    isRepeat(item) ? Array.from({ length: item.times }, () => item.steps).flat() : [item],
  );
}

/** A session's whole time in seconds, or null when a step is by distance. */
export function sessionSeconds(session: ProgramSession): number | null {
  let total = 0;
  for (const step of expandSteps(session)) {
    if (step.seconds === undefined) return null;
    total += step.seconds;
  }
  return total;
}

/**
 * A session as the Steps timer runs it (feature spec §70.2), each step named
 * by the words the app gives for its kind; null for a session with a step by
 * distance, which offers the stopwatch instead.
 */
export function sessionTimer(
  session: ProgramSession,
  names: Record<StepKind, string>,
): Extract<TimerShape, { kind: "steps" }> | null {
  const steps = expandSteps(session);
  if (steps.some((step) => step.seconds === undefined)) return null;
  if (steps.length > LIMITS.timerSteps) return null;
  return {
    kind: "steps",
    steps: steps.map((step) => ({ name: names[step.kind], seconds: step.seconds ?? 0 })),
  };
}

// ---------------------------------------------------------------------------
// A member on a program (plan §5, `program_enrolments`).

/**
 * What a session was marked with, and on which day (feature spec §70.2).
 * "passed" is a session before the week the member began at, or moved past
 * (§70.6): neither done nor skipped, and counted as neither.
 */
export const SessionMark = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("activity"), activityId: Id, day: LocalDate }).strict(),
  z.object({ kind: z.literal("tick"), day: LocalDate }).strict(),
  z.object({ kind: z.literal("skipped"), day: LocalDate }).strict(),
  z.object({ kind: z.literal("passed"), day: LocalDate }).strict(),
]);
export type SessionMark = z.infer<typeof SessionMark>;

/** A member's progress: each marked session's mark, by its key. */
export const ProgramDone = z.record(SessionKey, SessionMark);
export type ProgramDone = z.infer<typeof ProgramDone>;

/** Two or three weekdays, each once (feature spec §70.1, §70.6). */
export const ProgramWeekdays = z
  .array(Weekday)
  .min(2)
  .max(3)
  .refine((days) => new Set(days).size === days.length, "A weekday is there twice");
export type ProgramWeekdays = z.infer<typeof ProgramWeekdays>;

export type Enrolment = {
  program: ProgramKey;
  startsOn: LocalDate;
  weekdays: readonly Weekday[];
  done: ProgramDone;
};

/** The first day on or after `day` (or after it, with `after`) that is one of `weekdays`. */
export function nextWeekday(
  day: LocalDate,
  weekdays: readonly Weekday[],
  after = false,
): LocalDate {
  if (weekdays.length === 0) throw new RangeError("No weekdays");
  for (let i = after ? 1 : 0; i < 8; i += 1) {
    const candidate = addDays(day, i);
    if (weekdays.includes(weekdayOf(candidate))) return candidate;
  }
  throw new RangeError("No weekday found");
}

/** The next session: the first, in order, not yet marked in any way; null once every session is. */
export function nextSession(program: Program, done: ProgramDone): SessionKey | null {
  return sessionKeys(program).find((key) => done[key] === undefined) ?? null;
}

/**
 * The day the next session falls on (feature spec §70.3): the first session
 * on the first of the member's weekdays on or after the program's start;
 * each later one on the first of them after the day the session before it
 * was done or skipped. A session after ones passed over falls on the first
 * weekday on or after the day they were passed (or the start, if later), as
 * a program's first does. Null once every session is.
 */
export function nextFallsOn(enrolment: Enrolment): { key: SessionKey; day: LocalDate } | null {
  const program = programOf(enrolment.program);
  const keys = sessionKeys(program);
  const key = nextSession(program, enrolment.done);
  if (key === null) return null;
  const before = keys[keys.indexOf(key) - 1];
  const mark = before === undefined ? undefined : enrolment.done[before];
  const day =
    mark === undefined
      ? nextWeekday(enrolment.startsOn, enrolment.weekdays)
      : mark.kind === "passed"
        ? nextWeekday(
            mark.day > enrolment.startsOn ? mark.day : enrolment.startsOn,
            enrolment.weekdays,
          )
        : nextWeekday(mark.day, enrolment.weekdays, true);
  return { key, day };
}

/**
 * The session Today offers on a day (feature spec §62, §70.3): the next one,
 * from the day it falls on until it is done or skipped. A session waits:
 * there is no late.
 */
export function sessionDue(enrolment: Enrolment, day: LocalDate): SessionKey | null {
  const next = nextFallsOn(enrolment);
  return next !== null && next.day <= day ? next.key : null;
}

/**
 * Sessions marked, sessions done (neither skipped nor passed over), and how
 * many the member has to do: the program's, less those passed over.
 */
export function programProgress(enrolment: Enrolment): {
  marked: number;
  done: number;
  of: number;
} {
  const keys = sessionKeys(programOf(enrolment.program));
  const marks = keys.map((key) => enrolment.done[key]).filter((m) => m !== undefined);
  const passed = marks.filter((m) => m.kind === "passed").length;
  return {
    marked: marks.length,
    done: marks.filter((m) => m.kind === "tick" || m.kind === "activity").length,
    of: keys.length - passed,
  };
}

/** The weeks a member may begin at (feature spec §70.6, Default): any but the last. */
export function weeksToBeginAt(program: Program): number[] {
  return Array.from({ length: Math.max(program.weeks.length - 1, 1) }, (_, i) => i + 1);
}

/**
 * Beginning at a later week (feature spec §70.6, Default): every session of
 * the weeks before it passed over on the day the program starts. Week 1 is
 * nothing passed.
 */
export function startingAt(program: Program, week: number, day: LocalDate): ProgramDone {
  if (!weeksToBeginAt(program).includes(week)) throw new RangeError("Not a week to begin at");
  const done: ProgramDone = {};
  for (let w = 1; w < week; w += 1) {
    (program.weeks[w - 1] ?? []).forEach((_, s) => {
      done[sessionKey(w, s + 1)] = { kind: "passed", day };
    });
  }
  return done;
}

/** The week a member began at: the first with a session not passed over. */
export function firstWeek(enrolment: Enrolment): number {
  const program = programOf(enrolment.program);
  const key = sessionKeys(program).find((k) => enrolment.done[k]?.kind !== "passed");
  return key === undefined ? 1 : (sessionPlace(program, key)?.week ?? 1);
}

/**
 * Moving to another week while on a program (feature spec §70.6, Default):
 * the marks of that week and every week after it are taken away, and every
 * session before it not yet marked is passed over on `day`. Back is a
 * longer "Repeat this week"; forward is beginning later. Activities stay
 * activities: only the marks change.
 */
export function moveToWeek(enrolment: Enrolment, week: number, day: LocalDate): ProgramDone {
  const program = programOf(enrolment.program);
  if (!Number.isInteger(week) || week < 1 || week > program.weeks.length) {
    throw new RangeError("Not a week of this program");
  }
  const done: ProgramDone = {};
  for (const key of sessionKeys(program)) {
    const place = sessionPlace(program, key);
    if (place === null || place.week >= week) continue;
    done[key] = enrolment.done[key] ?? { kind: "passed", day };
  }
  return done;
}

/**
 * "Repeat this week" (feature spec §70.3, Default): the week the member is
 * in begins again, its marks taken away. That week is the next session's,
 * unless nothing of it is marked yet, when it is the week before, the one
 * just finished; once every session is marked, the last week.
 */
export function repeatWeek(enrolment: Enrolment): ProgramDone {
  const program = programOf(enrolment.program);
  const next = nextSession(program, enrolment.done);
  let week = next === null ? program.weeks.length : (sessionPlace(program, next)?.week ?? 1);
  // A week passed over is not one to go back to.
  const marked = (w: number) =>
    (program.weeks[w - 1] ?? []).some((_, s) => {
      const mark = enrolment.done[sessionKey(w, s + 1)];
      return mark !== undefined && mark.kind !== "passed";
    });
  if (!marked(week) && week > 1 && marked(week - 1)) week -= 1;
  const done: ProgramDone = {};
  for (const [key, mark] of Object.entries(enrolment.done)) {
    if (sessionPlace(program, key)?.week !== week) done[key] = mark;
  }
  return done;
}

/** A program's sessions as a week's days would see them, for tests and screens: weekdays in the week's order. */
export function sortWeekdays(days: readonly Weekday[]): Weekday[] {
  return [...days].sort((a, b) => WEEKDAYS.indexOf(a) - WEEKDAYS.indexOf(b));
}
