import type { ExerciseView, SetView, WorkoutView } from "./types";

/*
 * Where the guide is (T3.15; feature spec §52), worked out from the workout
 * alone: the first set not done, walked in the order the member does them.
 * An exercise's sets go in turn; a superset is walked a round at a time, each
 * exercise's next set before any second one. A set the member skipped in the
 * guide is passed over and left planned. Nothing of the guide's own is saved
 * but the sets skipped, so leaving and returning, closing the app, or ticking
 * a set in the list finds the same place.
 */

export type GuidePlace = {
  exercise: ExerciseView;
  set: SetView;
  /** Its number among the exercise's work sets (0 for a warm-up or a drop set), and how many there are. */
  number: number;
  of: number;
  /** In a superset: its letter, and the exercise's place in the round. */
  round?: { letter: string; at: number; of: number };
};

/** The exercises in the order they are walked, a superset as one group. */
function groupsOf(exercises: readonly ExerciseView[]): ExerciseView[][] {
  const groups: ExerciseView[][] = [];
  for (const exercise of exercises) {
    const last = groups.at(-1);
    const first = last?.[0];
    if (last && first && exercise.superset !== null && first.superset === exercise.superset) {
      last.push(exercise);
    } else {
      groups.push([exercise]);
    }
  }
  return groups;
}

/** Every set in the order the guide walks them, with its exercise and place in a superset. */
export function walkOrder(
  view: Pick<WorkoutView, "exercises">,
): { exercise: ExerciseView; set: SetView; at: number; of: number }[] {
  const out: { exercise: ExerciseView; set: SetView; at: number; of: number }[] = [];
  for (const group of groupsOf(view.exercises)) {
    const rounds = Math.max(0, ...group.map((exercise) => exercise.sets.length));
    if (group.length === 1) {
      const [exercise] = group as [ExerciseView];
      for (const set of exercise.sets) out.push({ exercise, set, at: 1, of: 1 });
      continue;
    }
    for (let round = 0; round < rounds; round++) {
      group.forEach((exercise, index) => {
        const set = exercise.sets[round];
        if (set) out.push({ exercise, set, at: index + 1, of: group.length });
      });
    }
  }
  return out;
}

/** The set the guide shows: the first not done and not skipped; null once there is none. */
export function guidePlace(
  view: Pick<WorkoutView, "exercises">,
  skipped: ReadonlySet<string>,
): GuidePlace | null {
  const next = walkOrder(view).find(({ set }) => !set.done && !skipped.has(set.id));
  if (!next) return null;
  const { exercise, set } = next;
  const work = exercise.sets.filter((each) => each.kind === "work");
  const index = work.findIndex((each) => each.id === set.id);
  return {
    exercise,
    set,
    number: index + 1,
    of: work.length,
    ...(next.of > 1 && exercise.superset
      ? { round: { letter: exercise.superset, at: next.at, of: next.of } }
      : {}),
  };
}

/** The sets of an exercise the guide would still show, for "Skip exercise". */
export function setsLeft(exercise: ExerciseView, skipped: ReadonlySet<string>): string[] {
  return exercise.sets.filter((set) => !set.done && !skipped.has(set.id)).map((set) => set.id);
}

/** The exercise of the set done last, so the rest can say "Next: set 2 of 3" or the next exercise's name. */
export function lastDoneExercise(
  sets: readonly { workoutExerciseId: string; doneAt: string | null; deletedAt: string | null }[],
): string | null {
  let last: { id: string; at: string } | null = null;
  for (const set of sets) {
    if (set.doneAt === null || set.deletedAt !== null) continue;
    if (!last || set.doneAt >= last.at) last = { id: set.workoutExerciseId, at: set.doneAt };
  }
  return last?.id ?? null;
}
