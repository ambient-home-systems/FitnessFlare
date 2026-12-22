import { NO_BESTS, type PastWorkout } from "@fitnessflare/schema";
import { squat, strengthDay } from "@fitnessflare/schema/fixtures";
import { describe, expect, it } from "vitest";
import type { WaitingWorkout } from "../../../api/workoutStore";
import { finishWorkout } from "../../../api/workoutStore";
import {
  countsOf,
  finishSummaryOf,
  type PastEntry,
  routineChangeOf,
  routineItemsOf,
  type WorkoutContext,
  workoutViewOf,
} from "./fromStore";
import { draftFromRoutine, emptyDraft, exercisesOf, setsOf, setValues, tick } from "./live";
import { historyRows } from "./WorkoutPages";

const LB = 0.45359237;
const STARTED = "2026-12-22T17:00:00.000Z";
const at = (minutes: number) => new Date(Date.parse(STARTED) + minutes * 60_000).toISOString();
let counter = 0;
const newId = () => `0190b000-0000-7000-8000-${String(++counter).padStart(12, "0")}`;

const past: PastWorkout = {
  workoutId: "0190b000-0000-7000-8000-0000000fffff",
  localDate: "2026-12-20",
  startedAt: "2026-12-20T17:00:00.000Z",
  endedAt: "2026-12-20T18:00:00.000Z",
  name: "Strength day A",
  kind: "strength",
  sets: [5, 5, 5].map((reps, index) => ({
    id: `0190b000-0000-7000-8000-00000000f0${index}0`,
    workoutExerciseId: "0190b000-0000-7000-8000-00000000eeee",
    sort: index,
    kind: "work" as const,
    weightKg: 185 * LB,
    reps,
    durationS: null,
    distanceM: null,
    effort: null,
    doneAt: "2026-12-20T17:10:00.000Z",
    records: "weight_reps" as const,
  })),
};

const squatPast: PastEntry = {
  ref: squat.ref,
  records: "weight_reps",
  workouts: [past],
  bests: {
    ...NO_BESTS,
    heaviestKg: 185 * LB,
    oneRepKg: 185 * LB * (1 + 5 / 30),
    repsAtWeight: [{ weightKg: 185 * LB, reps: 5 }],
    workoutVolumeKg: 185 * LB * 15,
  },
};

function context(overrides: Partial<WorkoutContext> = {}): WorkoutContext {
  return {
    units: { weight: "lb", distance: "mi" },
    formula: "epley",
    pastOf: (ref) => (ref === squat.ref ? squatPast : undefined),
    stepOf: () => 5 * LB,
    noteOf: () => null,
    barOf: (ref) => ref === squat.ref,
    retiredOf: () => false,
    routine: strengthDay,
    ...overrides,
  };
}

function started() {
  return draftFromRoutine({
    routine: strengthDay,
    base: emptyDraft({ id: newId(), name: "x", date: "2026-12-22", startedAt: STARTED }),
    pastOf: (ref) => (ref === squat.ref ? squatPast : undefined),
    stepOf: () => 5 * LB,
    suggest: true,
    newId,
  });
}

describe("a workout as the screen draws it", () => {
  it("gives each set last time's same set, the suggestion's line and the plates", () => {
    const view = workoutViewOf(started(), { kind: "kept" }, context());
    const [squatCard, pullCard] = view.exercises;
    expect(view.routineName).toBe("Strength day A");
    expect(squatCard?.bar).toBe(true);
    expect(squatCard?.suggestion).toEqual({
      kind: "all_reached",
      sets: 3,
      reps: 5,
      stepKg: 5 * LB,
    });
    expect(squatCard?.sets[1]?.last?.weightKg).toBeCloseTo(185 * LB);
    // The warm-up had none last time.
    expect(squatCard?.sets[0]?.last).toBeNull();
    // An exercise the phone holds no past of needs a connection for its line.
    expect(pullCard?.suggestion).toEqual({ kind: "needs_connection" });
  });

  it("marks a set that beats the bests as it is ticked, and a first time not at all", () => {
    let draft = started();
    const squatId = exercisesOf(draft)[0]?.id ?? "";
    const work = setsOf(draft, squatId).filter((set) => set.kind === "work");
    draft = tick(draft, work[0]?.id ?? "", at(5));
    draft = setValues(draft, work[1]?.id ?? "", { weightKg: 185 * LB, reps: 7 });
    draft = tick(draft, work[1]?.id ?? "", at(8));
    const view = workoutViewOf(draft, { kind: "kept" }, context());
    const sets = view.exercises[0]?.sets ?? [];
    // 190 lb x 5: heavier than ever, and the best estimate.
    expect(sets[1]?.records).toEqual(["heaviest", "one_rep"]);
    // 185 lb x 7: the most reps at 185.
    expect(sets[2]?.records).toContain("reps_at_weight");
  });

  it("counts done work and drop sets, and finishing sums them as the server does", () => {
    let draft = started();
    const squatId = exercisesOf(draft)[0]?.id ?? "";
    for (const set of setsOf(draft, squatId).filter((row) => row.kind === "work")) {
      draft = tick(draft, set.id, at(10));
    }
    expect(countsOf(draft).setsDone).toBe(3);
    expect(countsOf(draft).volumeKg).toBeCloseTo(190 * LB * 15);
    const finished = finishWorkout(draft, at(40));
    const summary = finishSummaryOf(finished, context());
    expect(summary.durationS).toBe(40 * 60);
    expect(summary.setsDone).toBe(3);
    expect(summary.records.map((record) => record.kind)).toEqual([
      "heaviest",
      "one_rep",
      "workout_volume",
    ]);
    // Only the squat was done: the routine would lose two exercises.
    expect(summary.routineChange).toEqual({ added: 0, removed: 2, sets: -4 });
  });

  it("offers no routine change for a workout done as planned", () => {
    let draft = started();
    for (const set of draft.sets) {
      if (set.weightKg === null && set.kind === "warmup") {
        draft = setValues(draft, set.id, { weightKg: 95 * LB });
      }
      if (set.reps === null && set.durationS === null) {
        draft = setValues(draft, set.id, { reps: 6 });
      }
    }
    for (const set of draft.sets) draft = tick(draft, set.id, at(10));
    expect(routineChangeOf(finishWorkout(draft, at(30)), strengthDay)).toBeNull();
  });

  it("makes a routine's items from a workout, keeping its rules and starting weights", () => {
    const items = routineItemsOf(started(), strengthDay, newId);
    expect(items.map((item) => item.id)).toEqual(strengthDay.items.map((item) => item.id));
    expect(items[0]?.rule).toEqual({ kind: "add_when_done" });
    expect(items[0]?.sets[1]?.weightKg).toBeCloseTo(135 * LB);
    expect(items[0]?.sets[0]?.weightKg).toBeNull();
  });
});

describe("history's rows (§48)", () => {
  it("lists the phone's own first-hand and the server's not held here, none deleted, latest first", () => {
    const mine = finishWorkout(started(), at(30));
    const record: WaitingWorkout = {
      ...mine,
      key: `m ${mine.workout.id}`,
      memberId: "m",
      id: mine.workout.id,
      taken: {},
      refused: null,
      changedElsewhere: false,
      deletedElsewhere: false,
      changedAt: at(30),
    };
    const server = {
      workout: {
        ...mine.workout,
        id: newId(),
        startedAt: "2026-12-21T17:00:00.000Z",
        localDate: "2026-12-21",
        endedAt: "2026-12-21T18:00:00.000Z",
        setsDone: 4,
        volumeKg: 100,
        durationS: 3600,
      },
      exercises: [],
      sets: [],
    };
    const deleted = { ...server, workout: { ...server.workout, id: newId(), deletedAt: at(1) } };
    const rows = historyRows(
      [record],
      [
        server,
        deleted,
        {
          ...server,
          workout: { ...server.workout, ...mine.workout, setsDone: 0, volumeKg: 0, durationS: 1 },
        },
      ],
      false,
    );
    expect(rows.map((row) => row.id)).toEqual([mine.workout.id, server.workout.id]);
    expect(rows[0]?.sync).toEqual({ kind: "kept" });
    expect(rows[1]?.sync).toEqual({ kind: "sent" });
  });
});
