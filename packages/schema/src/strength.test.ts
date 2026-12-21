import { describe, expect, it } from "vitest";
import {
  bestsMadeIn,
  bestsOf,
  isVolumeRecord,
  NO_BESTS,
  newRecords,
  oneRepMax,
  platesFor,
  roundToStep,
  setVolume,
  warmUpSets,
  workoutDuration,
  workoutSummary,
} from "./strength";
import { KG_BAR, KG_PLATES, LB_BAR, LB_PLATES } from "./training";

// Every expected number below is worked by hand, the working in the comment beside it.

const LB = 0.45359237;

describe("the one-rep estimate, each formula from its publication", () => {
  it("Epley (1985): w × (1 + r / 30)", () => {
    // 100 × (1 + 10/30) = 100 × 4/3
    expect(oneRepMax(100, 10, "epley")).toBeCloseTo(133.3333333, 6);
    // 100 × (1 + 5/30) = 100 × 7/6
    expect(oneRepMax(100, 5, "epley")).toBeCloseTo(116.6666667, 6);
    // 60 × (1 + 8/30) = 60 × 38/30
    expect(oneRepMax(60, 8, "epley")).toBeCloseTo(76, 9);
  });

  it("Brzycki (1993): w / (1.0278 − 0.0278 r), that is w × 36 / (37 − r)", () => {
    // 100 × 36 / 32
    expect(oneRepMax(100, 5, "brzycki")).toBeCloseTo(112.5, 9);
    // 60 × 36 / 29
    expect(oneRepMax(60, 8, "brzycki")).toBeCloseTo(74.4827586, 6);
    // The article's own form, with its rounded coefficients, agrees within a tenth of a percent.
    for (let reps = 1; reps <= 12; reps++) {
      const article = 100 / (1.0278 - 0.0278 * reps);
      expect(Math.abs((oneRepMax(100, reps, "brzycki") as number) / article - 1)).toBeLessThan(
        0.001,
      );
    }
  });

  it("the two agree at 10 reps, and Epley is the higher below it", () => {
    expect(oneRepMax(100, 10, "brzycki")).toBeCloseTo(oneRepMax(100, 10, "epley") as number, 9);
    for (let reps = 2; reps < 10; reps++) {
      expect(oneRepMax(100, reps, "epley") as number).toBeGreaterThan(
        oneRepMax(100, reps, "brzycki") as number,
      );
    }
  });

  it("takes one rep as its own maximum", () => {
    expect(oneRepMax(140, 1, "epley")).toBe(140);
    expect(oneRepMax(140, 1, "brzycki")).toBe(140);
  });

  it("is given only for 1 to 12 reps and a weight", () => {
    expect(oneRepMax(100, 12, "epley")).toBeCloseTo(140, 9); // 100 × (1 + 12/30)
    expect(oneRepMax(100, 13, "epley")).toBeNull();
    expect(oneRepMax(100, 0, "brzycki")).toBeNull();
    expect(oneRepMax(100, 2.5, "brzycki")).toBeNull();
    expect(oneRepMax(0, 5, "epley")).toBeNull();
    expect(oneRepMax(-20, 5, "epley")).toBeNull();
  });
});

const done = "2026-11-02T12:00:00.000Z";
const set = (weightKg: number | null, reps: number | null, more: Record<string, unknown> = {}) => ({
  kind: "work" as const,
  weightKg,
  reps,
  durationS: null,
  distanceM: null,
  doneAt: done,
  deletedAt: null,
  ...more,
});

describe("volume and a workout's summaries", () => {
  it("counts weight times reps; an assisted set and an exercise with no weight add nothing", () => {
    expect(setVolume(set(60, 8), "weight_reps")).toBe(480);
    expect(setVolume(set(10, 5), "weighted_reps")).toBe(50);
    expect(setVolume(set(-20, 5), "weighted_reps")).toBe(0);
    expect(setVolume(set(null, 20), "reps")).toBe(0);
  });

  it("counts only done work and drop sets that are not deleted", () => {
    const sets = [
      set(20, 10, { kind: "warmup" }), // a warm-up: no
      set(60, 8), // 480
      set(60, 8), // 480
      set(40, 10, { kind: "drop" }), // 400
      set(60, 8, { doneAt: null }), // planned: no
      set(60, 8, { deletedAt: done }), // deleted: no
    ];
    expect(workoutSummary(sets, () => "weight_reps")).toEqual({ setsDone: 3, volumeKg: 1360 });
  });

  it("gives a workout's length once it has ended", () => {
    expect(workoutDuration("2026-11-02T12:00:00.000Z", "2026-11-02T13:05:30.000Z")).toBe(3930);
    expect(workoutDuration("2026-11-02T12:00:00.000Z", null)).toBeNull();
  });
});

describe("records", () => {
  // Two workouts of a bench press, worked by hand with Epley:
  // w1: 60 × 8 (76), 60 × 8 (76); volume 960. A warm-up of 20 × 10 does not count.
  // w2: 65 × 5 (75.83), 60 × 10 (80); volume 325 + 600 = 925.
  const bench = [
    { ...set(20, 10, { kind: "warmup" }), workoutId: "w1" },
    { ...set(60, 8), workoutId: "w1" },
    { ...set(60, 8), workoutId: "w1" },
    { ...set(65, 5), workoutId: "w2" },
    { ...set(60, 10), workoutId: "w2" },
    { ...set(100, 1, { deletedAt: done }), workoutId: "w2" },
    { ...set(90, 3, { doneAt: null }), workoutId: "w2" },
  ];

  it("works out an exercise's bests from the sets that count", () => {
    const bests = bestsOf(bench, "weight_reps", "epley");
    expect(bests.heaviestKg).toBe(65);
    expect(bests.oneRepKg).toBeCloseTo(80, 9);
    expect(bests.repsAtWeight).toEqual([
      { weightKg: 60, reps: 10 },
      { weightKg: 65, reps: 5 },
    ]);
    expect(bests.workoutVolumeKg).toBe(960);
    expect(bests.reps).toBeNull();
  });

  it("moves when a set is corrected", () => {
    const corrected = bench.map((row) =>
      row.reps === 10 && row.weightKg === 60 ? { ...row, reps: 6 } : row,
    );
    const bests = bestsOf(corrected, "weight_reps", "epley");
    // 60 × 6 = 72; the best is now w1's 76.
    expect(bests.oneRepKg).toBeCloseTo(76, 9);
    expect(bests.repsAtWeight[0]).toEqual({ weightKg: 60, reps: 8 });
  });

  it("keeps the bests of weight added or assisted by the weight added, with no estimate", () => {
    const pullUps = [
      { ...set(10, 6), workoutId: "a" }, // 10 added × 6: volume 60
      { ...set(null, 9), workoutId: "a" }, // bodyweight alone: reps at 0
      { ...set(-20, 12), workoutId: "b" }, // assisted: no volume
    ];
    const bests = bestsOf(pullUps, "weighted_reps", "epley");
    expect(bests.heaviestKg).toBe(10);
    expect(bests.oneRepKg).toBeNull();
    expect(bests.repsAtWeight).toEqual([
      { weightKg: 0, reps: 9 },
      { weightKg: 10, reps: 6 },
    ]);
    expect(bests.workoutVolumeKg).toBe(60);
    // Something has been done unassisted, so the least assistance is not kept.
    expect(bests.leastAssistanceKg).toBeNull();
    // Assisted alone: −30 and −20 taken off; the least is −20.
    const assisted = [
      { ...set(-30, 8), workoutId: "a" },
      { ...set(-20, 5), workoutId: "b" },
    ];
    expect(bestsOf(assisted, "weighted_reps", "epley").leastAssistanceKg).toBe(-20);
    expect(bestsOf(assisted, "weighted_reps", "epley").heaviestKg).toBeNull();
  });

  it("keeps the most reps in a set and in a workout for reps alone", () => {
    const pushUps = [
      { ...set(null, 20), workoutId: "a" },
      { ...set(null, 15), workoutId: "a" },
      { ...set(null, 25), workoutId: "b" },
    ];
    const bests = bestsOf(pushUps, "reps", "epley");
    expect(bests.reps).toBe(25);
    expect(bests.workoutReps).toBe(35); // 20 + 15
  });

  it("keeps the longest for time, and distance and time", () => {
    const plank = [{ ...set(null, null, { durationS: 90 }), workoutId: "a" }];
    expect(bestsOf(plank, "time", "epley").longestS).toBe(90);
    const row = [
      { ...set(null, null, { durationS: 600, distanceM: 2000 }), workoutId: "a" },
      { ...set(null, null, { durationS: 900, distanceM: null }), workoutId: "b" },
    ];
    const bests = bestsOf(row, "distance_time", "epley");
    expect(bests.longestM).toBe(2000);
    expect(bests.longestS).toBe(900);
  });

  it("marks the records a set beats as it is ticked", () => {
    const bests = bestsOf(bench, "weight_reps", "epley");
    // 70 × 3: heaviest (70 > 65); 70 × 1.1 = 77 < 80; no set at 70 before.
    expect(newRecords(set(70, 3), "weight_reps", bests, "epley")).toEqual(["heaviest"]);
    // 60 × 11: 60 × (1 + 11/30) = 82 > 80; 11 > 10 at 60.
    expect(newRecords(set(60, 11), "weight_reps", bests, "epley")).toEqual([
      "one_rep",
      "reps_at_weight",
    ]);
    // A warm-up, or a set not ticked, marks nothing.
    expect(newRecords(set(100, 5, { kind: "warmup" }), "weight_reps", bests, "epley")).toEqual([]);
    expect(newRecords(set(100, 5, { doneAt: null }), "weight_reps", bests, "epley")).toEqual([]);
  });

  it("counts an earlier set of the same workout as a best to beat", () => {
    const bests = bestsOf(bench, "weight_reps", "epley");
    // 70 × 3 already ticked: 70 × 2 is no longer the heaviest; 72.5 × 1 is.
    const earlier = [set(70, 3)];
    expect(newRecords(set(70, 2), "weight_reps", bests, "epley", earlier)).toEqual([]);
    expect(newRecords(set(72.5, 1), "weight_reps", bests, "epley", earlier)).toEqual(["heaviest"]);
  });

  it("marks nothing for a first time: no history, or a first set at a weight", () => {
    expect(newRecords(set(60, 8), "weight_reps", NO_BESTS, "epley")).toEqual([]);
    // Even after another set of this workout: an exercise with no history marks nothing.
    expect(newRecords(set(80, 8), "weight_reps", NO_BESTS, "epley", [set(60, 8)])).toEqual([]);
  });

  it("marks the most volume in the summary alone", () => {
    const bests = bestsOf(bench, "weight_reps", "epley");
    expect(isVolumeRecord(961, bests)).toBe(true);
    expect(isVolumeRecord(960, bests)).toBe(false);
    expect(isVolumeRecord(500, NO_BESTS)).toBe(false);
  });
});

describe("where each best was made (T3.7)", () => {
  const done = (
    workoutId: string,
    localDate: string,
    weightKg: number | null,
    reps: number | null,
    kind: "work" | "warmup" | "drop" = "work",
  ) => ({
    workoutId,
    localDate,
    kind,
    weightKg,
    reps,
    durationS: null,
    distanceM: null,
    doneAt: `${localDate}T10:00:00.000Z`,
  });

  it("names the earliest set or workout that reached each, oldest first", () => {
    // A: 100 × 5, 110 × 3. B: 105 × 5, 100 × 8, and a warm-up of 120 × 1 that counts for nothing.
    // C: 110 × 3 again, which is no new record: A made it first.
    const sets = [
      done("A", "2026-11-01", 100, 5),
      done("A", "2026-11-01", 110, 3),
      done("B", "2026-11-03", 105, 5),
      done("B", "2026-11-03", 100, 8),
      done("B", "2026-11-03", 120, 1, "warmup"),
      done("C", "2026-11-05", 110, 3),
    ];
    const bests = bestsOf(sets, "weight_reps", "epley");
    const made = bestsMadeIn(sets, "weight_reps", "epley", bests);
    expect(bests.heaviestKg).toBe(110);
    expect(made.heaviestKg).toEqual({ workoutId: "A", localDate: "2026-11-01" });
    // 100 × (1 + 8/30) = 126.67 beats 105 × 7/6 = 122.5 and 110 × 1.1 = 121.
    expect(made.oneRepKg?.workoutId).toBe("B");
    // 100: 8 in B; 105: 5 in B; 110: 3 in A.
    expect(made.repsAtWeight.map((place) => place.workoutId)).toEqual(["B", "B", "A"]);
    // A: 500 + 330 = 830. B: 525 + 800 = 1,325. C: 330.
    expect(bests.workoutVolumeKg).toBe(1325);
    expect(made.workoutVolumeKg?.workoutId).toBe("B");
    expect(made.reps).toBeNull();
  });

  it("finds a workout's reps, and the least assistance", () => {
    const reps = [done("A", "2026-11-01", null, 10), done("B", "2026-11-02", null, 12)];
    const repBests = bestsOf(reps, "reps", "epley");
    const repsMade = bestsMadeIn(reps, "reps", "epley", repBests);
    expect([repsMade.reps?.workoutId, repsMade.workoutReps?.workoutId]).toEqual(["B", "B"]);
    // Assisted: −30 then −20; the least assistance is −20, in B.
    const assisted = [done("A", "2026-11-01", -30, 8), done("B", "2026-11-02", -20, 8)];
    const assistedBests = bestsOf(assisted, "weighted_reps", "epley");
    expect(assistedBests.leastAssistanceKg).toBe(-20);
    expect(
      bestsMadeIn(assisted, "weighted_reps", "epley", assistedBests).leastAssistanceKg,
    ).toEqual({
      workoutId: "B",
      localDate: "2026-11-02",
    });
  });
});

describe("the plate calculator", () => {
  it("loads a weight that can be made, heaviest plates first", () => {
    // 100 on a 20 kg bar: 40 a side = 25 + 15.
    expect(platesFor(100, KG_BAR, KG_PLATES)).toEqual({
      perSide: [25, 15],
      totalKg: 100,
      exact: true,
    });
    // 142.5: 61.25 a side. 25 + 20 + 15 + 1.25 and 25 + 25 + 10 + 1.25 are four plates each;
    // the one with heavier plates is chosen.
    expect(platesFor(142.5, KG_BAR, KG_PLATES)).toEqual({
      perSide: [25, 25, 10, 1.25],
      totalKg: 142.5,
      exact: true,
    });
  });

  it("answers the nearest weight that can be made for one that cannot", () => {
    // 101: 40.5 a side; one side can make 40 or 41.25, and 40 is nearer.
    expect(platesFor(101, KG_BAR, KG_PLATES)).toEqual({
      perSide: [25, 15],
      totalKg: 100,
      exact: false,
    });
    // 61.25: 20.625 a side; 20 and 21.25 are equally near, and the lighter is chosen.
    expect(platesFor(61.25, KG_BAR, KG_PLATES)).toEqual({
      perSide: [20],
      totalKg: 60,
      exact: false,
    });
    // With as many pairs as a weight needs, a heavy weight is made: 190 a side = 25 × 7 + 15,
    // eight plates, as many as 25 × 6 + 20 + 20, but heavier.
    expect(platesFor(400, KG_BAR, KG_PLATES)).toEqual({
      perSide: [25, 25, 25, 25, 25, 25, 25, 15],
      totalKg: 400,
      exact: true,
    });
    // More than the pairs owned make: one pair of each, 78.75 a side, 177.5 in all.
    const onePair = KG_PLATES.map((plate) => ({ ...plate, pairs: 1 }));
    expect(platesFor(400, KG_BAR, onePair)).toEqual({
      perSide: [25, 20, 15, 10, 5, 2.5, 1.25],
      totalKg: 177.5,
      exact: false,
    });
  });

  it("answers the bar alone at or below the bar", () => {
    expect(platesFor(20, KG_BAR, KG_PLATES)).toEqual({ perSide: [], totalKg: 20, exact: true });
    expect(platesFor(15, KG_BAR, KG_PLATES)).toEqual({ perSide: [], totalKg: 20, exact: false });
  });

  it("finds a loading that taking the heaviest plate first would miss", () => {
    // 80 on a 20 kg bar is 30 a side: 20 first leaves 10, which these plates cannot make; 15 + 15 can.
    const stock = [
      { kg: 20, pairs: 1 },
      { kg: 15, pairs: 2 },
    ];
    expect(platesFor(80, 20, stock)).toEqual({ perSide: [15, 15], totalKg: 80, exact: true });
  });

  it("uses no more pairs of a size than the member has", () => {
    const stock = [
      { kg: 20, pairs: 1 },
      { kg: 10, pairs: null },
    ];
    // 100 is 40 a side: one 20, then two 10s.
    expect(platesFor(100, 20, stock)).toEqual({ perSide: [20, 10, 10], totalKg: 100, exact: true });
  });

  it("works in pounds, held as kilograms", () => {
    // 135 lb on a 45 lb bar: 45 lb a side.
    const one = platesFor(135 * LB, LB_BAR, LB_PLATES);
    expect(one.exact).toBe(true);
    expect(one.perSide.map((kg) => Math.round(kg / LB))).toEqual([45]);
    // 225 lb: 90 lb a side, two 45s.
    const two = platesFor(225 * LB, LB_BAR, LB_PLATES);
    expect(two.exact).toBe(true);
    expect(two.perSide.map((kg) => Math.round(kg / LB))).toEqual([45, 45]);
    // With one pair of 45s: 45 + 35 + 10.
    const fewer = LB_PLATES.map((plate) =>
      Math.round(plate.kg / LB) === 45 ? { ...plate, pairs: 1 } : plate,
    );
    expect(platesFor(225 * LB, LB_BAR, fewer).perSide.map((kg) => Math.round(kg / LB))).toEqual([
      45, 35, 10,
    ]);
    // 137 lb: 46 lb a side; 45 is 1 lb away, 47.5 is 1.5: 135.
    const three = platesFor(137 * LB, LB_BAR, LB_PLATES);
    expect(three.exact).toBe(false);
    expect(three.totalKg / LB).toBeCloseTo(135, 9);
  });

  it("merges two rows of the same plate", () => {
    const stock = [
      { kg: 10, pairs: 1 },
      { kg: 10, pairs: 1 },
    ];
    expect(platesFor(60, 20, stock)).toEqual({ perSide: [10, 10], totalKg: 60, exact: true });
  });
});

describe("rounding and warm-ups", () => {
  it("rounds to a step, the lower of two equally near", () => {
    expect(roundToStep(54, 2.5)).toBe(55); // 21.6 steps
    expect(roundToStep(53.75, 2.5)).toBe(52.5); // 21.5 steps: down
    expect(roundToStep(-22, 2.5)).toBe(-22.5); // −8.8 steps
    expect(Object.is(roundToStep(0.4, 2.5), 0)).toBe(true);
  });

  it("offers 50, 70 and 85 percent for 8, 5 and 2, rounded to the plates", () => {
    const toPlates = (kg: number) => platesFor(kg, KG_BAR, KG_PLATES).totalKg;
    expect(warmUpSets(100, KG_BAR, toPlates)).toEqual([
      { weightKg: 50, reps: 8 },
      { weightKg: 70, reps: 5 },
      { weightKg: 85, reps: 2 },
    ]);
    // 60: 30 is 5 a side; 42 is 11 a side, nearest 11.25 (10 + 1.25): 42.5;
    // 51 is 15.5 a side, 15 and 16.25 being 0.5 and 0.75 away: 50.
    expect(warmUpSets(60, KG_BAR, toPlates)).toEqual([
      { weightKg: 30, reps: 8 },
      { weightKg: 42.5, reps: 5 },
      { weightKg: 50, reps: 2 },
    ]);
  });

  it("puts the bar alone for one lighter than it, and makes two the same weight one", () => {
    const toPlates = (kg: number) => platesFor(kg, KG_BAR, KG_PLATES).totalKg;
    // 30: 15 and 21 both come to the bar (21 is 0.5 a side, nearer 0 than 1.25); 25.5 rounds to 25.
    expect(warmUpSets(30, KG_BAR, toPlates)).toEqual([
      { weightKg: 20, reps: 8 },
      { weightKg: 25, reps: 2 },
    ]);
    // At or below the bar: none, since every one would be the work weight or more.
    expect(warmUpSets(20, KG_BAR, toPlates)).toEqual([]);
  });

  it("works with no bar, rounded to the exercise's step", () => {
    // Dumbbells of 30 in steps of 2: 15 is 7.5 steps, down to 14; 21 is 10.5, down to 20; 25.5 is 12.75: 26.
    expect(warmUpSets(30, 0, (kg) => roundToStep(kg, 2))).toEqual([
      { weightKg: 14, reps: 8 },
      { weightKg: 20, reps: 5 },
      { weightKg: 26, reps: 2 },
    ]);
  });
});
