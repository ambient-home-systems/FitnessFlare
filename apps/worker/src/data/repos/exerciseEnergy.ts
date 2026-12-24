import {
  type DayExercise,
  EnergySource,
  type ExerciseActivity,
  type ExerciseWorkout,
  Sport,
  WorkoutKind,
} from "@fitnessflare/schema";
import { and, asc, gte, isNotNull, isNull, lte } from "drizzle-orm";
import { activities, workouts } from "../core/schema";
import type { Scope } from "../core/scope";

// The day's exercise as the energy target reads it (T3.20; Phase 3 plan
// §11.2, feature spec §73.1): each activity, and each finished workout not
// deleted, with no more of it than its energy and the breakdown's line need.
// The day view, the calculation settings route and Trends' goals all read it
// here, so each day's target is worked out from the same rows.

/**
 * The activities and finished workouts of a range of days, oldest first.
 * Both are `scope.query()`s because `rows()` reads whole rows, and an
 * activity's row holds its laps, splits and zones as JSON: Trends reads up
 * to ten years of them for its goals, and needs a few columns of each.
 * `own()` keeps each to the profile; the matrix case is in
 * `test/goals/exercise.test.ts` (another member's training adds nothing).
 */
export function exerciseQueries(scope: Scope, from: string, to: string) {
  return [
    scope.query([activities], (db, own) =>
      db
        .select({
          id: activities.id,
          localDate: activities.localDate,
          name: activities.name,
          sport: activities.sport,
          startedAt: activities.startedAt,
          movingS: activities.movingS,
          energyKcal: activities.energyKcal,
          energySource: activities.energySource,
        })
        .from(activities)
        .where(and(own(activities), gte(activities.localDate, from), lte(activities.localDate, to)))
        .orderBy(asc(activities.localDate), asc(activities.startedAt), asc(activities.id)),
    ),
    scope.query([workouts], (db, own) =>
      db
        .select({
          id: workouts.id,
          localDate: workouts.localDate,
          name: workouts.name,
          kind: workouts.kind,
          startedAt: workouts.startedAt,
          durationS: workouts.durationS,
        })
        .from(workouts)
        .where(
          and(
            own(workouts),
            gte(workouts.localDate, from),
            lte(workouts.localDate, to),
            // Finished and not deleted: an open workout's length is not known yet.
            isNotNull(workouts.endedAt),
            isNull(workouts.deletedAt),
          ),
        )
        .orderBy(asc(workouts.localDate), asc(workouts.startedAt), asc(workouts.id)),
    ),
  ] as const;
}

export type ExerciseActivityRow = {
  id: string;
  localDate: string;
  name: string | null;
  sport: string;
  startedAt: string;
  movingS: number;
  energyKcal: number | null;
  energySource: string;
};

export type ExerciseWorkoutRow = {
  id: string;
  localDate: string;
  name: string;
  kind: string;
  startedAt: string;
  durationS: number | null;
};

function toActivity(row: ExerciseActivityRow): ExerciseActivity {
  return {
    id: row.id,
    name: row.name,
    sport: Sport.parse(row.sport),
    startedAt: row.startedAt,
    movingS: row.movingS,
    energyKcal: row.energyKcal,
    energySource: EnergySource.parse(row.energySource),
  };
}

function toWorkout(row: ExerciseWorkoutRow): ExerciseWorkout {
  return {
    id: row.id,
    name: row.name,
    kind: WorkoutKind.parse(row.kind),
    startedAt: row.startedAt,
    durationS: row.durationS,
  };
}

/** Each day's training from what `exerciseQueries()` read; a day with none gives no training. */
export function exerciseByDay(
  activityRows: readonly ExerciseActivityRow[],
  workoutRows: readonly ExerciseWorkoutRow[],
): (day: string) => DayExercise {
  const days = new Map<string, DayExercise>();
  const dayOf = (day: string) => {
    let found = days.get(day);
    if (!found) {
      found = { activities: [], workouts: [] };
      days.set(day, found);
    }
    return found;
  };
  for (const row of activityRows) dayOf(row.localDate).activities.push(toActivity(row));
  for (const row of workoutRows) dayOf(row.localDate).workouts.push(toWorkout(row));
  return (day) => days.get(day) ?? { activities: [], workouts: [] };
}
