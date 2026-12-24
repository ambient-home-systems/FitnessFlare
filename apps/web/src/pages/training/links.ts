import { PROGRAM_KEYS, type ProgramKey } from "@fitnessflare/schema";
import type { Target } from "../../ui/AppLink";

/** Where adding an activity was opened from: closing it goes back there. */
export const ACTIVITY_FROM = ["today", "training", "log", "history"] as const;
export type ActivityFrom = (typeof ACTIVITY_FROM)[number];

/**
 * A run program's session that a typed activity is added for, at the end of
 * its timer (feature spec §70.2): the editor is filled with the session's day,
 * start and time, and the activity saved then does the session.
 */
export type ForSession = {
  program: ProgramKey;
  session: string;
  /** When the timer's first step began, in milliseconds since the epoch. */
  startedAt: number;
  /** The time the timer ran, without its lead-in and pauses. */
  seconds: number;
};

const numberOf = (value: unknown): number | null => {
  const n = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
};

/** A session read back from an address's search, whole or not at all. */
export function forSessionOf(raw: Record<string, unknown>): ForSession | null {
  const startedAt = numberOf(raw.startedAt);
  const seconds = numberOf(raw.seconds);
  if (
    !PROGRAM_KEYS.includes(raw.program as ProgramKey) ||
    typeof raw.session !== "string" ||
    !/^\d{1,2}-\d$/.test(raw.session) ||
    startedAt === null ||
    startedAt <= 0 ||
    seconds === null ||
    seconds < 0 ||
    seconds > 86_400
  ) {
    return null;
  }
  return {
    program: raw.program as ProgramKey,
    session: raw.session,
    startedAt: Math.round(startedAt),
    seconds: Math.round(seconds),
  };
}

/**
 * Training's addresses (feature spec §39). The workout, history, timers and
 * waiting screens are connected by T3.14 and T3.15; until then they lead to
 * one page that says so.
 */
export const trainingLinks = {
  place: { to: "/training" } as Target,
  exercises: { to: "/training/exercises" } as Target,
  exercise: (ref: string): Target => ({ to: `/training/exercises/${encodeURIComponent(ref)}` }),
  newExercise: (from?: { name?: string; copy?: string }): Target => {
    const search: Record<string, string> = {};
    if (from?.name) search.name = from.name;
    if (from?.copy) search.copy = from.copy;
    return Object.keys(search).length > 0
      ? { to: "/training/exercises/new", search }
      : { to: "/training/exercises/new" };
  },
  editExercise: (ref: string): Target => ({
    to: `/training/exercises/${encodeURIComponent(ref)}/edit`,
  }),
  routines: { to: "/training/routines" } as Target,
  routine: (id: string): Target => ({ to: `/training/routines/${encodeURIComponent(id)}` }),
  newRoutine: { to: "/training/routines/new" } as Target,
  editRoutine: (id: string): Target => ({
    to: `/training/routines/${encodeURIComponent(id)}/edit`,
  }),
  plan: { to: "/training/plan" } as Target,
  editPlan: { to: "/training/plan/edit" } as Target,
  settings: { to: "/training/settings" } as Target,
  plates: { to: "/training/settings", search: { view: "plates" } } as Target,
  /** A workout (T3.14), and the start sheet's own address, from the Training place. */
  workout: (id: string): Target => ({
    to: `/training/workout/${encodeURIComponent(id)}`,
    search: { from: "training" },
  }),
  start: (routineId?: string): Target =>
    routineId
      ? { to: "/training/start", search: { from: "training", routine: routineId } }
      : { to: "/training/start", search: { from: "training" } },
  /** Timers: connected by T3.15. */
  history: { to: "/training/history" } as Target,
  timers: { to: "/training/timers" } as Target,
  waiting: { to: "/training/waiting" } as Target,
  /** Activities, shoes and zones (T3.24, feature spec §61). */
  addActivity: (from: ActivityFrom): Target => ({
    to: "/training/activities/new",
    search: { from },
  }),
  typedActivity: (from: ActivityFrom): Target => ({
    to: "/training/activities/new",
    search: { from, typed: "1" },
  }),
  /** A typed run or walk for a program's session, filled from its timer (§70.2). */
  sessionActivity: (forSession: ForSession): Target => ({
    to: "/training/activities/new",
    search: {
      from: "training",
      typed: "1",
      program: forSession.program,
      session: forSession.session,
      startedAt: String(forSession.startedAt),
      seconds: String(forSession.seconds),
    },
  }),
  review: (fileId: string): Target => ({
    to: `/training/activities/review/${encodeURIComponent(fileId)}`,
  }),
  activity: (id: string): Target => ({ to: `/training/activities/${encodeURIComponent(id)}` }),
  editActivity: (id: string): Target => ({
    to: `/training/activities/${encodeURIComponent(id)}/edit`,
  }),
  zones: { to: "/training/settings/zones" } as Target,
  shoes: { to: "/training/shoes" } as Target,
  newShoe: { to: "/training/shoes/new" } as Target,
  shoe: (id: string): Target => ({ to: `/training/shoes/${encodeURIComponent(id)}` }),
  editShoe: (id: string): Target => ({ to: `/training/shoes/${encodeURIComponent(id)}/edit` }),
  map: { to: "/more/map" } as Target,
  /** Fitness tests (T3.25, feature spec §69); a one-rep maximum's for one exercise. */
  tests: { to: "/training/tests" } as Target,
  test: (kind: string, exercise?: string): Target =>
    exercise
      ? { to: `/training/tests/${encodeURIComponent(kind)}`, search: { exercise } }
      : { to: `/training/tests/${encodeURIComponent(kind)}` },
  /** Run programs (T3.25, feature spec §70). */
  programs: { to: "/training/programs" } as Target,
  program: (key: string): Target => ({ to: `/training/programs/${encodeURIComponent(key)}` }),
  session: (key: string, session: string): Target => ({
    to: `/training/programs/${encodeURIComponent(key)}/session/${encodeURIComponent(session)}`,
  }),
  exerciseLibrary: { to: "/more/exercise-library" } as Target,
  credits: { to: "/more/credits" } as Target,
};
