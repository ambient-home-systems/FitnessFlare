/* A workout's addresses (T3.14), kept apart so a page can link to one without loading the workout's code. */

/** Where a workout was started from, so "Done" returns there (§43.7). */
export type StartedFrom = "today" | "training" | "log" | "history";

/** The workout screen's address. */
export function workoutLink(id: string, from?: StartedFrom) {
  return from
    ? { to: `/training/workout/${encodeURIComponent(id)}`, search: { from } }
    : { to: `/training/workout/${encodeURIComponent(id)}` };
}

/** The start sheet's own address (§42): with a routine it starts it at once. */
export function startLink(from: StartedFrom, routineId?: string) {
  return {
    to: "/training/start",
    search: routineId ? { from, routine: routineId } : { from },
  };
}
