import { describe, expect, it } from "vitest";
import { guidePlace, lastDoneExercise, setsLeft, walkOrder } from "./guide";
import type { ExerciseView, SetView } from "./types";

// Where the guide is (T3.15; feature spec §52): the first set not done, an
// exercise's sets in turn, a superset a round at a time, a skipped set passed
// over and left planned.

const set = (id: string, kind: SetView["kind"] = "work", done = false): SetView => ({
  id,
  kind,
  done,
  weightKg: 60,
  reps: 8,
  durationS: null,
  distanceM: null,
  effort: null,
  last: null,
  records: [],
});

const exercise = (id: string, sets: SetView[], superset: string | null = null): ExerciseView => ({
  id,
  name: id,
  records: "weight_reps",
  superset,
  memberNote: null,
  todayNote: null,
  suggestion: null,
  sets,
  bar: false,
  stepKg: 2.5,
});

const squat = exercise("squat", [
  set("w1", "warmup", true),
  set("s1", "work", true),
  set("s2"),
  set("s3"),
]);
const pullUp = exercise("pull", [set("p1"), set("p2")], "A");
const dip = exercise("dip", [set("d1"), set("d2"), set("d3")], "A");
const view = { exercises: [squat, pullUp, dip] };

describe("walkOrder", () => {
  it("goes through an exercise's sets, then a superset a round at a time", () => {
    expect(walkOrder(view).map((each) => each.set.id)).toEqual([
      "w1",
      "s1",
      "s2",
      "s3",
      "p1",
      "d1",
      "p2",
      "d2",
      "d3",
    ]);
  });
});

describe("guidePlace", () => {
  it("is the first set not done, numbered among the work sets", () => {
    const place = guidePlace(view, new Set());
    expect(place?.set.id).toBe("s2");
    expect(place?.number).toBe(2);
    expect(place?.of).toBe(3);
    expect(place?.round).toBeUndefined();
  });

  it("passes over what was skipped, and names a superset's round", () => {
    const place = guidePlace(view, new Set(["s2", "s3"]));
    expect(place?.set.id).toBe("p1");
    expect(place?.round).toEqual({ letter: "A", at: 1, of: 2 });
    const next = guidePlace(view, new Set(["s2", "s3", "p1"]));
    expect(next?.set.id).toBe("d1");
    expect(next?.round).toEqual({ letter: "A", at: 2, of: 2 });
  });

  it("gives a warm-up no number", () => {
    const fresh = exercise("bench", [set("bw", "warmup"), set("b1")]);
    expect(guidePlace({ exercises: [fresh] }, new Set())).toMatchObject({ number: 0, of: 1 });
  });

  it("is nothing once every set is done or skipped", () => {
    const all = walkOrder(view).map((each) => each.set.id);
    expect(guidePlace(view, new Set(all))).toBeNull();
  });
});

describe("setsLeft and lastDoneExercise", () => {
  it("lists an exercise's sets still to show, for Skip exercise", () => {
    expect(setsLeft(squat, new Set(["s3"]))).toEqual(["s2"]);
  });

  it("finds the exercise of the set done last, leaving out deleted sets", () => {
    expect(
      lastDoneExercise([
        { workoutExerciseId: "a", doneAt: "2026-12-22T10:00:00.000Z", deletedAt: null },
        { workoutExerciseId: "b", doneAt: "2026-12-22T10:05:00.000Z", deletedAt: null },
        {
          workoutExerciseId: "c",
          doneAt: "2026-12-22T10:09:00.000Z",
          deletedAt: "2026-12-22T10:10:00.000Z",
        },
        { workoutExerciseId: "d", doneAt: null, deletedAt: null },
      ]),
    ).toBe("b");
  });
});
