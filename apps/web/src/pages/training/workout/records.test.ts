import type { ExerciseHistoryResponse, ExerciseRecordsResponse } from "@fitnessflare/schema";
import { describe, expect, it } from "vitest";
import { exerciseHistoryOf } from "./records";

const noBests: ExerciseRecordsResponse["bests"] = {
  heaviestKg: null,
  oneRepKg: null,
  repsAtWeight: [],
  workoutVolumeKg: null,
  reps: null,
  workoutReps: null,
  leastAssistanceKg: null,
  longestS: null,
  longestM: null,
};
const nowhere: ExerciseRecordsResponse["madeIn"] = {
  heaviestKg: null,
  oneRepKg: null,
  repsAtWeight: [],
  workoutVolumeKg: null,
  reps: null,
  workoutReps: null,
  leastAssistanceKg: null,
  longestS: null,
  longestM: null,
};
const at = (workoutId: string, localDate: string) => ({ workoutId, localDate });
const W1 = "01900000-0000-7000-8000-000000000001";
const W2 = "01900000-0000-7000-8000-000000000002";

function workout(id: string, day: string, sets: [number, number][]) {
  return {
    workoutId: id,
    localDate: day,
    startedAt: `${day}T07:00:00.000Z`,
    endedAt: `${day}T07:40:00.000Z`,
    name: "Push",
    kind: "strength" as const,
    sets: sets.map(([kg, reps], sort) => ({
      id: `01900000-0000-7000-8000-0000000001${String(sort).padStart(2, "0")}`,
      workoutExerciseId: "01900000-0000-7000-8000-000000000100",
      sort,
      kind: "work" as const,
      weightKg: kg,
      reps,
      durationS: null,
      distanceM: null,
      effort: null,
      doneAt: `${day}T07:30:00.000Z`,
      records: "weight_reps" as const,
    })),
  };
}

const ref = "own:01900000-0000-7000-8000-000000000999";
const link = (id: string) => ({ to: `/training/workout/${id}` });

describe("exerciseHistoryOf", () => {
  it("lists weight and reps records as §47's table names them, each opening its workout", () => {
    const records: ExerciseRecordsResponse = {
      ref,
      records: "weight_reps",
      formula: "epley",
      bests: {
        ...noBests,
        heaviestKg: 60,
        oneRepKg: 76,
        workoutVolumeKg: 960,
        repsAtWeight: [
          { weightKg: 60, reps: 8 },
          { weightKg: 55, reps: 8 },
        ],
      },
      madeIn: {
        ...nowhere,
        heaviestKg: at(W2, "2026-12-24"),
        oneRepKg: at(W2, "2026-12-24"),
        workoutVolumeKg: at(W2, "2026-12-24"),
        repsAtWeight: [at(W2, "2026-12-24"), at(W1, "2026-12-21")],
      },
    };
    const history: ExerciseHistoryResponse = {
      ref,
      workouts: [
        workout(W2, "2026-12-24", [
          [60, 8],
          [60, 8],
        ]),
        workout(W1, "2026-12-21", [
          [55, 8],
          [55, 8],
        ]),
      ],
      next: null,
    };
    const shown = exerciseHistoryOf({ name: "Bench press", records, history, link });
    expect(shown.held).toEqual([
      { kind: "heaviest", value: 60, date: "2026-12-24", link: link(W2) },
      { kind: "one_rep", value: 76, date: "2026-12-24", link: link(W2) },
      { kind: "workout_volume", value: 960, date: "2026-12-24", link: link(W2) },
    ]);
    // Lightest first.
    expect(shown.repsAtWeight).toEqual([
      { weightKg: 55, reps: 8, date: "2026-12-21" },
      { weightKg: 60, reps: 8, date: "2026-12-24" },
    ]);
    expect(shown.workouts.map((w) => [w.id, w.sets.length])).toEqual([
      [W2, 2],
      [W1, 2],
    ]);
  });

  it("holds no record after one workout: a first time is not a record", () => {
    const shown = exerciseHistoryOf({
      name: "Bench press",
      records: {
        ref,
        records: "weight_reps",
        formula: "brzycki",
        bests: { ...noBests, heaviestKg: 60, repsAtWeight: [{ weightKg: 60, reps: 8 }] },
        madeIn: {
          ...nowhere,
          heaviestKg: at(W1, "2026-12-21"),
          repsAtWeight: [at(W1, "2026-12-21")],
        },
      },
      history: { ref, workouts: [workout(W1, "2026-12-21", [[60, 8]])], next: null },
      link,
    });
    expect(shown.held).toEqual([]);
    expect(shown.repsAtWeight).toEqual([]);
    expect(shown.workouts).toHaveLength(1);
    expect(shown.formula).toBe("brzycki");
  });

  it("gives each kind of exercise its own records", () => {
    const base = {
      ref,
      formula: "epley" as const,
      madeIn: {
        ...nowhere,
        reps: at(W1, "2026-12-21"),
        workoutReps: at(W2, "2026-12-24"),
        longestS: at(W1, "2026-12-21"),
        longestM: at(W2, "2026-12-24"),
        leastAssistanceKg: at(W1, "2026-12-21"),
      },
    };
    const history = {
      ref,
      workouts: [workout(W2, "2026-12-24", []), workout(W1, "2026-12-21", [])],
      next: null,
    };
    const kinds = (records: ExerciseRecordsResponse) =>
      exerciseHistoryOf({ name: "x", records, history, link }).held.map((h) => [h.kind, h.value]);
    expect(
      kinds({ ...base, records: "reps", bests: { ...noBests, reps: 20, workoutReps: 55 } }),
    ).toEqual([
      ["reps", 20],
      ["workout_reps", 55],
    ]);
    expect(
      kinds({
        ...base,
        records: "distance_time",
        bests: { ...noBests, longestM: 5000, longestS: 1800 },
      }),
    ).toEqual([
      ["longest_distance", 5000],
      ["longest_time", 1800],
    ]);
    expect(
      kinds({ ...base, records: "weighted_reps", bests: { ...noBests, leastAssistanceKg: -20 } }),
    ).toEqual([["least_assistance", -20]]);
  });
});
