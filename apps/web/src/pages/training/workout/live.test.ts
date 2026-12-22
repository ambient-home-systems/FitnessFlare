import { LB_BAR, LB_PLATES, type PastWorkout, platesFor } from "@fitnessflare/schema";
import { benchPress, plank, pullUp, squat, strengthDay } from "@fitnessflare/schema/fixtures";
import { describe, expect, it } from "vitest";
import type { WorkoutDraft } from "../../../api/workoutStore";
import {
  addExercises,
  addSet,
  addWarmUps,
  draftAgain,
  draftFromRoutine,
  emptyDraft,
  exercisesOf,
  lastDoneAt,
  leaveSuperset,
  makeSuperset,
  missingField,
  moveExercise,
  nextSet,
  partOfDay,
  removeSet,
  replaceExercise,
  restoreDeleted,
  restsAfter,
  rounder,
  setsOf,
  setValues,
  tick,
} from "./live";

const LB = 0.45359237;
const STARTED = "2026-12-22T17:00:00.000Z";
const at = (minutes: number) => new Date(Date.parse(STARTED) + minutes * 60_000).toISOString();

/** IDs counted up, never the same twice in a test file. */
let counter = 0;
function ids() {
  return () => `0190a000-0000-7000-8000-${String(++counter).padStart(12, "0")}`;
}

const base = () =>
  emptyDraft({ id: "w", name: "Evening workout", date: "2026-12-22", startedAt: STARTED });

/** A finished workout of the squat: three work sets at `kg` for `reps`. */
function squatPast(kg: number, reps: number[]): PastWorkout {
  return {
    workoutId: "past",
    localDate: "2026-12-20",
    startedAt: "2026-12-20T17:00:00.000Z",
    endedAt: "2026-12-20T18:00:00.000Z",
    name: "Strength day A",
    kind: "strength",
    sets: [
      {
        id: "p0",
        workoutExerciseId: "pe",
        sort: 0,
        kind: "warmup",
        weightKg: 95 * LB,
        reps: 8,
        durationS: null,
        distanceM: null,
        effort: null,
        doneAt: "2026-12-20T17:05:00.000Z",
        records: "weight_reps",
      },
      ...reps.map((r, index) => ({
        id: `p${index + 1}`,
        workoutExerciseId: "pe",
        sort: index + 1,
        kind: "work" as const,
        weightKg: kg,
        reps: r,
        durationS: null,
        distanceM: null,
        effort: null,
        doneAt: "2026-12-20T17:10:00.000Z",
        records: "weight_reps" as const,
      })),
    ],
  };
}

function fromRoutine(past: Record<string, PastWorkout[]> = {}, suggest = true): WorkoutDraft {
  return draftFromRoutine({
    routine: strengthDay,
    base: base(),
    pastOf: (ref) => (past[ref] ? { workouts: past[ref] } : undefined),
    stepOf: () => 5 * LB,
    suggest,
    newId: ids(),
  });
}

describe("a workout from a routine (§42, §45)", () => {
  it("copies the exercises, their order, groups and planned sets, and names the routine", () => {
    const draft = fromRoutine();
    expect(draft.workout.name).toBe("Strength day A");
    expect(draft.workout.routineId).toBe(strengthDay.id);
    expect(exercisesOf(draft).map((row) => [row.name, row.superset])).toEqual([
      [squat.name, null],
      [pullUp.name, "A"],
      [plank.name, "A"],
    ]);
    const squatSets = setsOf(draft, exercisesOf(draft)[0]?.id ?? "");
    expect(squatSets.map((set) => [set.kind, set.reps, set.doneAt])).toEqual([
      ["warmup", 8, null],
      ["work", 5, null],
      ["work", 5, null],
      ["work", 5, null],
    ]);
    // Never logged: the routine's starting weight.
    expect(squatSets[1]?.weightKg).toBeCloseTo(135 * LB);
    expect(setsOf(draft, exercisesOf(draft)[2]?.id ?? "")[0]?.durationS).toBe(45);
  });

  it("fills work sets from the suggestion, and warm-ups from last time's", () => {
    const draft = fromRoutine({ [squat.ref]: [squatPast(185 * LB, [5, 5, 5])] });
    const sets = setsOf(draft, exercisesOf(draft)[0]?.id ?? "");
    // Add when done, every set reached: up the step.
    expect(sets[1]?.weightKg).toBeCloseTo(190 * LB);
    expect(sets[1]?.reps).toBe(5);
    expect(sets[0]?.weightKg).toBeCloseTo(95 * LB);
  });

  it("suggests nothing in a workout typed for an earlier day", () => {
    const draft = fromRoutine({ [squat.ref]: [squatPast(185 * LB, [5, 5, 5])] }, false);
    expect(setsOf(draft, exercisesOf(draft)[0]?.id ?? "")[1]?.weightKg).toBeCloseTo(135 * LB);
  });

  it("names an empty workout by the part of the day", () => {
    expect([partOfDay(7), partOfDay(13), partOfDay(19)]).toEqual([
      "morning",
      "afternoon",
      "evening",
    ]);
  });
});

describe("logging (§43.2)", () => {
  it("ticks what the row shows, and a second tick makes it planned again", () => {
    const draft = fromRoutine();
    const set = setsOf(draft, exercisesOf(draft)[0]?.id ?? "")[1];
    const ticked = tick(draft, set?.id ?? "", at(5));
    expect(ticked.sets.find((row) => row.id === set?.id)?.doneAt).toBe(at(5));
    const back = tick(ticked, set?.id ?? "", at(6));
    expect(back.sets.find((row) => row.id === set?.id)?.doneAt).toBeNull();
  });

  it("refuses a tick with a required field empty, and says which", () => {
    const draft = fromRoutine();
    const set = setsOf(draft, exercisesOf(draft)[0]?.id ?? "")[0];
    if (!set) throw new Error("No set");
    // The routine's warm-up has no weight.
    expect(missingField(set, "weight_reps")).toBe("weight");
    expect(tick(draft, set.id, at(1))).toBe(draft);
  });

  it("adds a planned work set repeating the set above", () => {
    const draft = fromRoutine();
    const exercise = exercisesOf(draft)[0]?.id ?? "";
    const next = addSet(draft, exercise, ids());
    const sets = setsOf(next, exercise);
    expect(sets).toHaveLength(5);
    expect(sets.at(-1)?.kind).toBe("work");
    expect(sets.at(-1)?.weightKg).toBeCloseTo(135 * LB);
    expect(sets.at(-1)?.doneAt).toBeNull();
  });

  it("removes a set as a deletion, and Undo puts it back", () => {
    const draft = fromRoutine();
    const set = setsOf(draft, exercisesOf(draft)[0]?.id ?? "")[1];
    const removed = removeSet(draft, set?.id ?? "", at(2));
    expect(removed.sets.find((row) => row.id === set?.id)?.deletedAt).toBe(at(2));
    expect(removed.sets).toHaveLength(draft.sets.length);
    expect(
      restoreDeleted(removed, at(2)).sets.find((row) => row.id === set?.id)?.deletedAt,
    ).toBeNull();
  });
});

describe("changing the workout (§43.4, §43.5)", () => {
  const choice = { ref: benchPress.ref, name: benchPress.name, records: "weight_reps" as const };

  it("adds an exercise with last time's sets, or one empty set", () => {
    const empty = addExercises(base(), [choice], () => undefined, ids());
    expect(setsOf(empty, exercisesOf(empty)[0]?.id ?? "")).toHaveLength(1);
    const withPast = addExercises(
      base(),
      [{ ...choice, ref: squat.ref }],
      () => ({ workouts: [squatPast(185 * LB, [5, 5, 4])] }),
      ids(),
    );
    const sets = setsOf(withPast, exercisesOf(withPast)[0]?.id ?? "");
    expect(sets.map((set) => [set.kind, set.reps])).toEqual([
      ["warmup", 8],
      ["work", 5],
      ["work", 5],
      ["work", 4],
    ]);
  });

  it("replaces an exercise: its place and planned sets, the done ones kept on the old card", () => {
    let draft = fromRoutine();
    const old = exercisesOf(draft)[0];
    const first = setsOf(draft, old?.id ?? "")[1];
    draft = tick(draft, first?.id ?? "", at(3));
    const next = replaceExercise(draft, old?.id ?? "", choice, () => undefined, ids(), at(4));
    const order = exercisesOf(next);
    expect(order.map((row) => row.name)).toEqual([
      benchPress.name,
      squat.name,
      pullUp.name,
      plank.name,
    ]);
    expect(setsOf(next, old?.id ?? "").map((set) => set.id)).toEqual([first?.id]);
    expect(setsOf(next, order[0]?.id ?? "")).toHaveLength(3);
  });

  it("moves a superset as one block, and a card within its group", () => {
    const draft = fromRoutine();
    const [squatRow, pull, plankRow] = exercisesOf(draft);
    const up = moveExercise(draft, pull?.id ?? "", -1);
    // First in its group: the group moves up past the squat, as one.
    expect(exercisesOf(up).map((row) => row.id)).toEqual([pull?.id, plankRow?.id, squatRow?.id]);
    // Inside the group, the pull-up moves past the plank.
    const down = moveExercise(draft, pull?.id ?? "", 1);
    expect(exercisesOf(down).map((row) => row.id)).toEqual([squatRow?.id, plankRow?.id, pull?.id]);
    // The squat, alone, moves past the whole group.
    const squatDown = moveExercise(draft, squatRow?.id ?? "", 1);
    expect(exercisesOf(squatDown).map((row) => row.id)).toEqual([
      pull?.id,
      plankRow?.id,
      squatRow?.id,
    ]);
  });

  it("makes and leaves a superset; a group of one is no group", () => {
    const draft = fromRoutine();
    const [squatRow, pull, plankRow] = exercisesOf(draft);
    const left = leaveSuperset(draft, pull?.id ?? "");
    expect(exercisesOf(left).map((row) => [row.id, row.superset])).toEqual([
      [squatRow?.id, null],
      [plankRow?.id, null],
      [pull?.id, null],
    ]);
    const made = makeSuperset(left, squatRow?.id ?? "", [pull?.id ?? ""]);
    expect(exercisesOf(made).map((row) => [row.id, row.superset])).toEqual([
      [squatRow?.id, "A"],
      [pull?.id, "A"],
      [plankRow?.id, null],
    ]);
  });
});

describe("the set to do next and the rest (§43.4, §44)", () => {
  it("walks a superset in turn, and rests only after the last of the round", () => {
    let draft = fromRoutine();
    const [, pull, plankRow] = exercisesOf(draft);
    const pullSets = setsOf(draft, pull?.id ?? "");
    const plankSets = setsOf(draft, plankRow?.id ?? "");
    draft = tick(draft, pullSets[0]?.id ?? "", at(10));
    expect(nextSet(draft)).toBe(plankSets[0]?.id);
    expect(restsAfter(draft, pullSets[0]?.id ?? "")).toBe(false);
    expect(restsAfter(draft, plankSets[0]?.id ?? "")).toBe(true);
    draft = tick(draft, plankSets[0]?.id ?? "", at(11));
    expect(nextSet(draft)).toBe(pullSets[1]?.id);
    expect(lastDoneAt(draft)).toBe(at(11));
  });

  it("starts no rest after a warm-up", () => {
    const draft = fromRoutine();
    const warmUp = setsOf(draft, exercisesOf(draft)[0]?.id ?? "")[0];
    expect(restsAfter(draft, warmUp?.id ?? "")).toBe(false);
  });
});

describe("warm-ups (§46.1)", () => {
  it("adds them above the first work set, rounded to the plates, and replaces those not done", () => {
    let draft = fromRoutine();
    const exercise = exercisesOf(draft)[0]?.id ?? "";
    const work = setsOf(draft, exercise).find((set) => set.kind === "work");
    draft = setValues(draft, work?.id ?? "", { weightKg: 225 * LB });
    const round = rounder({ barKg: LB_BAR, stock: LB_PLATES }, 5 * LB);
    const once = addWarmUps(draft, exercise, LB_BAR, round, ids(), at(1));
    const sets = setsOf(once, exercise);
    const warmUps = sets.filter((set) => set.kind === "warmup");
    expect(warmUps.map((set) => Math.round((set.weightKg ?? 0) / LB))).toEqual([110, 155, 190]);
    expect(sets.at(warmUps.length)?.id).toBe(work?.id);
    // The routine's own undone warm-up went with the first press.
    expect(once.sets.filter((set) => set.deletedAt === at(1))).toHaveLength(1);
    // Pressed again: still three, not six.
    const twice = addWarmUps(once, exercise, LB_BAR, round, ids(), at(2));
    expect(setsOf(twice, exercise).filter((set) => set.kind === "warmup")).toHaveLength(3);
    // 112.5 lb cannot be made: 110 and 115 are as near, and the lower is used (§46.2).
    expect(platesFor(112.5 * LB, LB_BAR, LB_PLATES).totalKg / LB).toBeCloseTo(110);
  });
});

describe("do it again (§48)", () => {
  it("plans the same exercises and done sets in a new workout", () => {
    let draft = fromRoutine();
    const exercise = exercisesOf(draft)[0]?.id ?? "";
    const sets = setsOf(draft, exercise);
    draft = tick(draft, sets[1]?.id ?? "", at(5));
    const again = draftAgain(draft, base(), ids());
    expect(exercisesOf(again)).toHaveLength(3);
    const copied = setsOf(again, exercisesOf(again)[0]?.id ?? "");
    expect(copied).toHaveLength(1);
    expect(copied[0]?.doneAt).toBeNull();
    expect(again.workout.routineId).toBe(strengthDay.id);
  });
});
