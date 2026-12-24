import type { Target } from "../../ui/AppLink";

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
  /** An activity: connected by T3.24. */
  activity: (id: string): Target => ({ to: `/training/activities/${encodeURIComponent(id)}` }),
  exerciseLibrary: { to: "/more/exercise-library" } as Target,
  credits: { to: "/more/credits" } as Target,
};
