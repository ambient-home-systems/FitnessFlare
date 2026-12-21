import { describe, expect, it } from "vitest";
import { type PastSet, suggestSets } from "./progression";
import { usualStepKg } from "./training";

// Each case is one row of the feature spec's §45 table, worked by hand; the
// working is in the comment beside it.

const LB = 0.45359237;
const sets = (...pairs: [number | null, number | null][]): PastSet[] =>
  pairs.map(([weightKg, reps]) => ({ weightKg, reps }));

const threeByEight = sets([60, 8], [60, 8], [60, 8]);

describe("add when done", () => {
  const base = {
    rule: { kind: "add_when_done" } as const,
    records: "weight_reps" as const,
    stepKg: 2.5,
  };

  it("adds the step when every work set reached its planned reps", () => {
    const out = suggestSets({ ...base, planned: threeByEight, history: [threeByEight] });
    // 60 + 2.5 at 8, for each of the three sets: "All 3 sets reached 8 last time: up 2.5 kg."
    expect(out).toEqual(
      Array(3).fill({
        weightKg: 62.5,
        reps: 8,
        reason: { kind: "all_reached", sets: 3, reps: 8, stepKg: 2.5 },
      }),
    );
  });

  it("keeps the weight at the planned reps after a workout that fell short", () => {
    const out = suggestSets({
      ...base,
      planned: threeByEight,
      history: [sets([60, 8], [60, 7], [60, 6])],
    });
    // "8, 7 and 6 of 8 last time: same weight."
    expect(out).toEqual(
      Array(3).fill({
        weightKg: 60,
        reps: 8,
        reason: { kind: "fell_short", done: [8, 7, 6], target: 8 },
      }),
    );
  });

  it("says so after two short workouts running", () => {
    const short = sets([60, 7], [60, 7], [60, 6]);
    const out = suggestSets({
      ...base,
      planned: threeByEight,
      history: [short, short, threeByEight],
    });
    expect(out[0]).toEqual({ weightKg: 60, reps: 8, reason: { kind: "short_twice", target: 8 } });
  });

  it("eases off a tenth after three, to the step, then counts again", () => {
    const short = sets([60, 7], [60, 7], [60, 6]);
    const run = (n: number) =>
      suggestSets({ ...base, planned: threeByEight, history: Array(n).fill(short) });
    // 60 − 6 = 54, which is 21.6 steps of 2.5: 55.
    expect(run(3)[0]).toEqual({
      weightKg: 55,
      reps: 8,
      reason: { kind: "ease_off", target: 8, weightKg: 55 },
    });
    // The fourth is short once again, the fifth twice, the sixth eases off again.
    expect(run(4)[0]?.reason.kind).toBe("fell_short");
    expect(run(5)[0]?.reason.kind).toBe("short_twice");
    expect(run(6)[0]?.reason.kind).toBe("ease_off");
  });

  it("moves each set from the last workout's same set, or its last where it did fewer", () => {
    const out = suggestSets({ ...base, planned: threeByEight, history: [sets([60, 8], [65, 8])] });
    // Set 1 from 60, sets 2 and 3 from 65; every set done at 8, so each up 2.5.
    expect(out.map((s) => s.weightKg)).toEqual([62.5, 67.5, 67.5]);
  });

  it("adds the member's usual step: 5 lb, or 2.5 kg", () => {
    expect(usualStepKg("kg")).toBe(2.5);
    expect(usualStepKg("lb")).toBeCloseTo(5 * LB, 12);
    // 185 lb × 3 × 5 all reached: up 5 lb, to 190 lb.
    const planned = sets([null, 5], [null, 5], [null, 5]);
    const last = sets([185 * LB, 5], [185 * LB, 5], [185 * LB, 5]);
    const out = suggestSets({ ...base, stepKg: usualStepKg("lb"), planned, history: [last] });
    expect((out[0]?.weightKg as number) / LB).toBeCloseTo(190, 9);
  });

  it("eases off to the step in pounds", () => {
    // 165 lb, short three times: 148.5 lb, which is 29.7 steps of 5 lb: 150 lb.
    const short = sets([165 * LB, 6]);
    const out = suggestSets({
      ...base,
      stepKg: usualStepKg("lb"),
      planned: sets([null, 8]),
      history: Array(3).fill(short),
    });
    expect((out[0]?.weightKg as number) / LB).toBeCloseTo(150, 9);
  });

  it("makes an assisted set less assisted going up, and more assisted easing off", () => {
    const planned = sets([null, 8]);
    const up = suggestSets({
      ...base,
      records: "weighted_reps",
      planned,
      history: [sets([-20, 8])],
    });
    // −20 + 2.5
    expect(up[0]?.weightKg).toBe(-17.5);
    const down = suggestSets({
      ...base,
      records: "weighted_reps",
      planned,
      history: Array(3).fill(sets([-20, 5])),
    });
    // −20 − 2 = −22, which is −8.8 steps: −22.5.
    expect(down[0]?.weightKg).toBe(-22.5);
  });
});

describe("reps, then weight", () => {
  const rule = { kind: "reps_then_weight", minReps: 8, maxReps: 12 } as const;
  const base = { rule, records: "weight_reps" as const, stepKg: 2.5 };
  const planned = sets([null, 8], [null, 8]);

  it("adds the step and goes back to the bottom once every set reaches the top", () => {
    const out = suggestSets({ ...base, planned, history: [sets([50, 12], [50, 12])] });
    // "All 2 sets reached 12: up 2.5 kg, back to 8."
    expect(out).toEqual(
      Array(2).fill({
        weightKg: 52.5,
        reps: 8,
        reason: { kind: "top_reached", sets: 2, maxReps: 12, stepKg: 2.5, minReps: 8 },
      }),
    );
  });

  it("is last time's weight and reps inside the range", () => {
    const out = suggestSets({ ...base, planned, history: [sets([50, 12], [50, 9])] });
    expect(out).toEqual([
      { weightKg: 50, reps: 12, reason: { kind: "in_range", minReps: 8, maxReps: 12 } },
      { weightKg: 50, reps: 9, reason: { kind: "in_range", minReps: 8, maxReps: 12 } },
    ]);
  });

  it("counts a set under the bottom as short: the same weight, from the bottom", () => {
    const out = suggestSets({ ...base, planned, history: [sets([50, 7], [50, 9])] });
    expect(out.map((s) => [s.weightKg, s.reps])).toEqual([
      [50, 8],
      [50, 8],
    ]);
    const twice = suggestSets({
      ...base,
      planned,
      history: [sets([50, 7], [50, 9]), sets([50, 6], [50, 9])],
    });
    expect(twice[0]).toEqual({ weightKg: 50, reps: 8, reason: { kind: "short_twice", target: 8 } });
  });

  it("eases off a tenth at the bottom after three short workouts", () => {
    const out = suggestSets({ ...base, planned, history: Array(3).fill(sets([50, 6], [50, 5])) });
    // 50 − 5 = 45, a whole number of steps.
    expect(out[0]).toEqual({
      weightKg: 45,
      reps: 8,
      reason: { kind: "ease_off", target: 8, weightKg: 45 },
    });
  });
});

describe("never logged, no rule, and exercises with no weight", () => {
  it("offers the routine's starting weight and reps, or empty, the first time", () => {
    const out = suggestSets({
      rule: { kind: "add_when_done" },
      records: "weight_reps",
      stepKg: 2.5,
      planned: sets([60, 8], [null, 8]),
      history: [],
    });
    expect(out).toEqual([
      { weightKg: 60, reps: 8, reason: { kind: "never_logged" } },
      { weightKg: null, reps: 8, reason: { kind: "never_logged" } },
    ]);
  });

  it("ignores the starting weight once the exercise has been logged", () => {
    const out = suggestSets({
      rule: { kind: "add_when_done" },
      records: "weight_reps",
      stepKg: 2.5,
      planned: sets([40, 8]),
      history: [sets([60, 8])],
    });
    expect(out[0]?.weightKg).toBe(62.5);
  });

  it("offers last time's sets again with no rule", () => {
    const out = suggestSets({
      rule: { kind: "none" },
      records: "weight_reps",
      stepKg: 2.5,
      planned: threeByEight,
      history: [sets([70, 5], [70, 5], [70, 4])],
    });
    expect(out.map((s) => [s.weightKg, s.reps, s.reason.kind])).toEqual([
      [70, 5, "same_as_last"],
      [70, 5, "same_as_last"],
      [70, 4, "same_as_last"],
    ]);
  });

  it("offers last time's reps again for an exercise of reps alone", () => {
    const out = suggestSets({
      rule: { kind: "add_when_done" },
      records: "reps",
      stepKg: 2.5,
      planned: sets([null, 10]),
      history: [sets([null, 12])],
    });
    expect(out).toEqual([{ weightKg: null, reps: 12, reason: { kind: "same_as_last" } }]);
  });
});
