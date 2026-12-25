import type {
  ExerciseHistoryResponse,
  ExerciseRecordsResponse,
  SetRecords,
} from "@fitnessflare/schema";
import type { Target } from "../../../ui/AppLink";
import type { ExerciseHistory, HeldRecord } from "./types";

/*
 * An exercise's records and history as its screen draws them (feature spec
 * §47, §41.2; T3.29), from the server's two answers: the records, worked out
 * when read with where each was made, and the first page of its workouts.
 */

type Bests = ExerciseRecordsResponse["bests"];
type MadeIn = ExerciseRecordsResponse["madeIn"];

/** Which bests each kind of exercise holds, in the order the screen lists them (§47's table). */
const HELD: Record<
  SetRecords,
  { kind: HeldRecord["kind"]; best: keyof Omit<Bests, "repsAtWeight"> }[]
> = {
  weight_reps: [
    { kind: "heaviest", best: "heaviestKg" },
    { kind: "one_rep", best: "oneRepKg" },
    { kind: "workout_volume", best: "workoutVolumeKg" },
  ],
  reps: [
    { kind: "reps", best: "reps" },
    { kind: "workout_reps", best: "workoutReps" },
  ],
  weighted_reps: [
    { kind: "most_added", best: "heaviestKg" },
    // Shown only while nothing has been done unassisted: the shared `bestsOf()`
    // leaves it out once something has.
    { kind: "least_assistance", best: "leastAssistanceKg" },
  ],
  time: [{ kind: "longest_time", best: "longestS" }],
  distance_time: [
    { kind: "longest_distance", best: "longestM" },
    { kind: "longest_time", best: "longestS" },
  ],
};

/**
 * The screen's shape. An exercise done in fewer than two workouts holds no
 * record (§47: a first time is not a record), though its one workout is
 * listed. `link` opens a workout the history or a record names.
 */
export function exerciseHistoryOf({
  name,
  records,
  history,
  link,
}: {
  name: string;
  records: ExerciseRecordsResponse;
  history: ExerciseHistoryResponse;
  link: (workoutId: string) => Target;
}): ExerciseHistory {
  const kind: SetRecords = records.records ?? "weight_reps";
  const counted = history.workouts.length >= 2 || history.next !== null;
  const bests: Bests = records.bests;
  const madeIn: MadeIn = records.madeIn;
  const held: HeldRecord[] = counted
    ? HELD[kind].flatMap(({ kind: shown, best }) => {
        const value = bests[best];
        const place = madeIn[best];
        return value === null || place === null
          ? []
          : [{ kind: shown, value, date: place.localDate, link: link(place.workoutId) }];
      })
    : [];
  const repsAtWeight =
    counted && (kind === "weight_reps" || kind === "weighted_reps")
      ? bests.repsAtWeight.flatMap((row, index) => {
          const place = madeIn.repsAtWeight[index];
          return place ? [{ weightKg: row.weightKg, reps: row.reps, date: place.localDate }] : [];
        })
      : [];
  return {
    name,
    records: kind,
    formula: records.formula,
    held,
    repsAtWeight: [...repsAtWeight].sort((a, b) => a.weightKg - b.weightKg),
    workouts: history.workouts.map((workout) => ({
      id: workout.workoutId,
      date: workout.localDate,
      name: workout.name,
      sets: workout.sets.map((set) => ({
        kind: set.kind,
        weightKg: set.weightKg,
        reps: set.reps,
        durationS: set.durationS,
        distanceM: set.distanceM,
      })),
      link: link(workout.workoutId),
    })),
  };
}
