import {
  type Activity,
  clockText,
  type Enrolment,
  firstWeek,
  type LocalDate,
  nextFallsOn,
  nextSession,
  type ProgramEnrolment,
  type ProgramKey,
  programOf,
  programProgress,
  type SessionKey,
  type SessionMark,
  sessionDue,
  sessionKeys,
  sessionPlace,
  sessionSeconds,
  type TimeZone,
} from "@fitnessflare/schema";
import { strings } from "../../../strings";
import { distanceText } from "../activities/format";
import { trainingLinks } from "../links";
import { activityName } from "../tests/fromServer";
import type {
  EarlierProgram,
  EnrolmentView,
  SessionActivity,
  SessionMarkView,
  SessionPlace,
} from "./ProgramScreens";

/*
 * The server's programs mapped to what the program screens are given (T3.25).
 * When a session falls is the shared package's, as on the server.
 */

/** A program as the shared rules read it. */
export function enrolmentOf(row: ProgramEnrolment): Enrolment {
  return { program: row.program, startsOn: row.startsOn, weekdays: row.weekdays, done: row.done };
}

/**
 * A member's program as the screens draw it. An activity a mark names is
 * looked up in `activities` for its name; one not there yet is "an activity".
 */
export function enrolmentView(
  row: ProgramEnrolment,
  activities: ReadonlyMap<string, Activity>,
  timeZone: TimeZone,
): EnrolmentView {
  const marks: EnrolmentView["marks"] = {};
  for (const [key, mark] of Object.entries(row.done)) {
    marks[key as SessionKey] =
      mark.kind === "activity"
        ? {
            kind: "activity",
            day: mark.day,
            name: (() => {
              const activity = activities.get(mark.activityId);
              return activity ? activityName(activity, timeZone) : strings.fitnessTests.anActivity;
            })(),
            link: trainingLinks.activity(mark.activityId),
          }
        : (mark satisfies SessionMarkView);
  }
  const enrolment = enrolmentOf(row);
  return {
    startsOn: row.startsOn,
    firstWeek: firstWeek(enrolment),
    weekdays: [...row.weekdays],
    marks,
    next: nextFallsOn(enrolment),
  };
}

/** Where the member is: the next session's week and number, or null once every session is marked. */
export function whereNext(row: ProgramEnrolment): { week: number; session: number } | null {
  const program = programOf(row.program);
  const key = nextSession(program, row.done);
  const place = key === null ? null : sessionPlace(program, key);
  return place ? { week: place.week, session: place.session } : null;
}

/** The week the member is in, for "You are on First 5K, week 3". */
export function weekNow(row: ProgramEnrolment): number {
  return whereNext(row)?.week ?? programOf(row.program).weeks.length;
}

/** A program stopped, under Earlier programs: its days and how many sessions were done. */
export function earlierView(row: ProgramEnrolment): EarlierProgram {
  const progress = programProgress(enrolmentOf(row));
  return {
    key: row.program,
    from: row.startsOn,
    to: row.endedOn ?? row.startsOn,
    done: progress.done,
    of: progress.of,
  };
}

/**
 * Where a session stands against the member's progress, on a day: marked;
 * the next one, due, waiting from an earlier day or ahead of its day; or a
 * later one, read only. A member not on the program reads it only.
 */
export function placeOf(
  row: ProgramEnrolment | null,
  program: ProgramKey,
  session: SessionKey,
  today: LocalDate,
): SessionPlace {
  if (row === null || row.program !== program) return "later";
  if (row.done[session] !== undefined) return "marked";
  const next = nextFallsOn(enrolmentOf(row));
  if (next === null || next.key !== session) return "later";
  return next.day > today ? "early" : next.day < today ? "waiting" : "due";
}

/** An activity offered to do a session: its name and a line with its day, distance and time. */
export function sessionActivityView(
  activity: Activity,
  timeZone: TimeZone,
  unit: "mi" | "km",
): SessionActivity {
  return {
    id: activity.id,
    name: activityName(activity, timeZone),
    line: [
      strings.today.shortDay(activity.localDate),
      activity.distanceM === null ? null : distanceText(activity.distanceM, unit),
      clockText(activity.movingS),
    ]
      .filter(Boolean)
      .join(" · "),
  };
}

/**
 * The session Today's card shows on a day (§62): the one done on it (the
 * last, if more than one was), else, today, the next one from the day it
 * falls on. Skipped and passed sessions are not shown.
 */
export function sessionOnDay(
  row: ProgramEnrolment,
  date: LocalDate,
  today: LocalDate,
): {
  key: SessionKey;
  week: number;
  session: number;
  minutes: number;
  mark: Extract<SessionMark, { kind: "tick" | "activity" }> | null;
} | null {
  const program = programOf(row.program);
  const doneOn = sessionKeys(program).filter((key) => {
    const mark = row.done[key];
    return (mark?.kind === "tick" || mark?.kind === "activity") && mark.day === date;
  });
  const key = doneOn.at(-1) ?? (date === today ? sessionDue(enrolmentOf(row), today) : null);
  const place = key === null ? null : sessionPlace(program, key);
  if (key === null || place === null) return null;
  const mark = row.done[key];
  return {
    key,
    week: place.week,
    session: place.session,
    minutes: Math.round((sessionSeconds(place.steps) ?? 0) / 60),
    mark: mark && (mark.kind === "tick" || mark.kind === "activity") ? mark : null,
  };
}

/**
 * The program session a file's run, walk or hike is offered for at review
 * (feature spec §63.3): one ticked by hand on the activity's day, which the
 * activity then replaces (§70.2), else the next session. It starts ticked
 * when it was ticked that day or the day is on or after the one the next
 * session falls on (Default); the app does not check the run against the
 * session's steps.
 */
export function reviewSession(
  row: ProgramEnrolment,
  date: LocalDate,
): { key: SessionKey; week: number; session: number; ticked: boolean } | null {
  if (row.endedOn !== null) return null;
  const program = programOf(row.program);
  const tickedOn = sessionKeys(program).filter((key) => {
    const mark = row.done[key];
    return mark?.kind === "tick" && mark.day === date;
  });
  const byHand = tickedOn.at(-1) ?? null;
  const next = byHand === null ? nextFallsOn(enrolmentOf(row)) : null;
  const key = byHand ?? next?.key ?? null;
  const place = key === null ? null : sessionPlace(program, key);
  if (key === null || place === null) return null;
  return {
    key,
    week: place.week,
    session: place.session,
    ticked: byHand !== null || (next !== null && date >= next.day),
  };
}
