import type { OneRepFormula, PlateStock, SetKind, SetRecords, SetValues } from "./training";

/*
 * Strength's arithmetic (Phase 3 plan §6.2 and §6.3; T3.4): the one-rep
 * estimate, a workout's summaries, an exercise's records, warm-up sets and
 * the plate calculator. Pure functions, shared by the server and the phone:
 * the server works records out when they are read, and the phone marks a
 * record as a set is ticked, with no connection too.
 *
 * Weights are kilograms. A weighted bodyweight exercise's weight is the
 * weight added, below 0 when assisted; the member's own weight is never
 * added in (plan §6.1, Default).
 */

// ---------------------------------------------------------------------------
// The one-rep estimate (plan §6.2).

/** The reps either formula is given for: 1 to 12, beyond which neither was meant to be used. */
export const ONE_REP_REPS = { min: 1, max: 12 } as const;

/**
 * An estimated one-rep maximum from a set of `reps` at `weightKg`, or null
 * outside 1 to 12 reps or for no weight.
 *
 * - **Epley** (B. Epley, *Poundage Chart*, Boyd Epley Workout, Lincoln, NE,
 *   1985): 1RM = w × (1 + r / 30).
 * - **Brzycki** (M. Brzycki, "Strength testing: predicting a one-rep max
 *   from reps-to-fatigue", *JOPERD* 64(1), 1993, pp. 88–90):
 *   1RM = w / (1.0278 − 0.0278 r), which is w × 36 / (37 − r).
 *
 * A set of one rep is its own maximum: Brzycki's formula gives exactly that,
 * and Epley's chart, which would add a thirtieth, is not used for a weight
 * already lifted once (this project's reading).
 */
export function oneRepMax(weightKg: number, reps: number, formula: OneRepFormula): number | null {
  if (!(weightKg > 0) || !Number.isInteger(reps)) return null;
  if (reps < ONE_REP_REPS.min || reps > ONE_REP_REPS.max) return null;
  if (reps === 1) return weightKg;
  return formula === "epley" ? weightKg * (1 + reps / 30) : (weightKg * 36) / (37 - reps);
}

// ---------------------------------------------------------------------------
// Sets that count, volume and a workout's summaries.

export type CountedSet = SetValues & {
  kind: SetKind;
  doneAt: string | null;
  deletedAt?: string | null;
};

/** Only a done work or drop set that has not been deleted counts (plan §6.1, §7.3). */
export function counts(set: CountedSet): boolean {
  return set.kind !== "warmup" && set.doneAt !== null && !set.deletedAt;
}

/** Whether what a set records carries a weight. */
export function hasWeight(records: SetRecords): boolean {
  return records === "weight_reps" || records === "weighted_reps";
}

/**
 * A set's volume in kilograms: weight times reps. An assisted set (weight
 * below 0) adds nothing; an exercise with no weight has no volume.
 */
export function setVolume(set: SetValues, records: SetRecords): number {
  if (!hasWeight(records) || set.weightKg === null || set.reps === null) return 0;
  return Math.max(0, set.weightKg) * set.reps;
}

/**
 * A workout's summaries, as `workouts` stores them beside its sets: the sets
 * that count, and their volume. `recordsOf` gives what each set's exercise
 * records.
 */
export function workoutSummary<S extends CountedSet>(
  sets: readonly S[],
  recordsOf: (set: S) => SetRecords,
): { setsDone: number; volumeKg: number } {
  let setsDone = 0;
  let volumeKg = 0;
  for (const set of sets) {
    if (!counts(set)) continue;
    setsDone += 1;
    volumeKg += setVolume(set, recordsOf(set));
  }
  return { setsDone, volumeKg };
}

/** A workout's length in seconds, or null while it has not ended. */
export function workoutDuration(startedAt: string, endedAt: string | null): number | null {
  if (endedAt === null) return null;
  return Math.max(0, (Date.parse(endedAt) - Date.parse(startedAt)) / 1000);
}

// ---------------------------------------------------------------------------
// Records (plan §6.2, feature spec §47).

/** The records a set can be marked with as it is ticked. The most volume is marked in the summary alone. */
export type RecordKind =
  | "heaviest"
  | "one_rep"
  | "reps_at_weight"
  | "reps"
  | "longest_time"
  | "longest_distance";

/**
 * An exercise's bests, from its done sets (feature spec §47). A best with
 * no set behind it is null. What each kind of exercise keeps:
 *
 * - weight and reps: the heaviest, the best estimate, the most reps at each
 *   weight, the most volume in one workout;
 * - reps: the most reps in a set and in one workout;
 * - weight added or assisted: the most weight added, the most reps at each
 *   weight added (0 for none), the most volume in one workout (weight added
 *   alone counts), and the least assistance, only while no set has been
 *   done unassisted; no estimate is made from added weight;
 * - time: the longest; distance and time: the longest distance and the
 *   longest time.
 */
export type Bests = {
  heaviestKg: number | null;
  oneRepKg: number | null;
  /** The most reps done at each weight, lightest first. */
  repsAtWeight: { weightKg: number; reps: number }[];
  workoutVolumeKg: number | null;
  reps: number | null;
  workoutReps: number | null;
  /** The assisted set with the least taken off (a weight below 0), while none has been done unassisted. */
  leastAssistanceKg: number | null;
  longestS: number | null;
  longestM: number | null;
};

export const NO_BESTS: Bests = {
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

/** Two weights are the same weight when they agree to the gram. */
const weightKey = (kg: number) => Math.round(kg * 1000);

const more = (best: number | null, value: number | null) =>
  value === null ? best : best === null || value > best ? value : best;

/** An exercise's bests from its sets, each with the workout it was in. Sets that do not count are left out. */
export function bestsOf(
  sets: readonly (CountedSet & { workoutId: string })[],
  records: SetRecords,
  formula: OneRepFormula,
): Bests {
  const bests: Bests = { ...NO_BESTS, repsAtWeight: [] };
  const atWeight = new Map<number, { weightKg: number; reps: number }>();
  const volumes = new Map<string, number>();
  const repsIn = new Map<string, number>();
  let unassisted = false;
  for (const set of sets) {
    if (!counts(set)) continue;
    const reps = set.reps;
    if (records === "weight_reps" && set.weightKg !== null && reps !== null && reps > 0) {
      bests.heaviestKg = more(bests.heaviestKg, set.weightKg);
      bests.oneRepKg = more(bests.oneRepKg, oneRepMax(set.weightKg, reps, formula));
    }
    if (records === "weighted_reps" && reps !== null && reps > 0) {
      const added = set.weightKg ?? 0;
      if (added > 0) bests.heaviestKg = more(bests.heaviestKg, added);
      if (added < 0) bests.leastAssistanceKg = more(bests.leastAssistanceKg, added);
      else unassisted = true;
    }
    if (hasWeight(records) && reps !== null && reps > 0) {
      const weightKg = set.weightKg ?? 0;
      if (weightKg >= 0) {
        const key = weightKey(weightKg);
        const held = atWeight.get(key);
        if (!held || reps > held.reps) atWeight.set(key, { weightKg, reps });
      }
      volumes.set(set.workoutId, (volumes.get(set.workoutId) ?? 0) + setVolume(set, records));
    }
    if (records === "reps" && reps !== null) {
      bests.reps = more(bests.reps, reps);
      repsIn.set(set.workoutId, (repsIn.get(set.workoutId) ?? 0) + reps);
    }
    if (records === "time" || records === "distance_time")
      bests.longestS = more(bests.longestS, set.durationS);
    if (records === "distance_time") bests.longestM = more(bests.longestM, set.distanceM);
  }
  if (unassisted) bests.leastAssistanceKg = null;
  bests.repsAtWeight = [...atWeight.values()].sort((a, b) => a.weightKg - b.weightKg);
  for (const volume of volumes.values()) {
    if (volume > 0) bests.workoutVolumeKg = more(bests.workoutVolumeKg, volume);
  }
  for (const total of repsIn.values()) bests.workoutReps = more(bests.workoutReps, total);
  return bests;
}

/** True when there is no best at all: an exercise never done. */
export function noBests(bests: Bests): boolean {
  return (
    bests.repsAtWeight.length === 0 &&
    bests.heaviestKg === null &&
    bests.oneRepKg === null &&
    bests.workoutVolumeKg === null &&
    bests.reps === null &&
    bests.workoutReps === null &&
    bests.leastAssistanceKg === null &&
    bests.longestS === null &&
    bests.longestM === null
  );
}

/** Where a best was made: the workout, and its day. */
export type BestPlace = { workoutId: string; localDate: string };

/** Where each of an exercise's bests was first made (feature spec §47: each record opens its workout). */
export type BestsMadeIn = {
  heaviestKg: BestPlace | null;
  oneRepKg: BestPlace | null;
  /** One a row of `Bests.repsAtWeight`, in the same order. */
  repsAtWeight: BestPlace[];
  workoutVolumeKg: BestPlace | null;
  reps: BestPlace | null;
  workoutReps: BestPlace | null;
  leastAssistanceKg: BestPlace | null;
  longestS: BestPlace | null;
  longestM: BestPlace | null;
};

/** The bests made by one set alone. */
const SET_BESTS = [
  "heaviestKg",
  "oneRepKg",
  "reps",
  "leastAssistanceKg",
  "longestS",
  "longestM",
] as const;

/** The bests made by a whole workout. */
const WORKOUT_BESTS = ["workoutVolumeKg", "workoutReps"] as const;

/**
 * Where each of `bests` (from `bestsOf()` over the same sets) was first
 * made: the earliest set, or workout, that reached it. `sets` are given
 * oldest first. Each is found by `bestsOf()` itself over the one set or the
 * one workout, so a place agrees with its best to the last digit.
 */
export function bestsMadeIn(
  sets: readonly (CountedSet & { workoutId: string; localDate: string })[],
  records: SetRecords,
  formula: OneRepFormula,
  bests: Bests,
): BestsMadeIn {
  const made: BestsMadeIn = {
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
  const atWeight = new Map<number, BestPlace>();
  const workouts = new Map<string, { place: BestPlace; sets: typeof sets }>();
  for (const set of sets) {
    if (!counts(set)) continue;
    const place = { workoutId: set.workoutId, localDate: set.localDate };
    const one = bestsOf([set], records, formula);
    for (const key of SET_BESTS) {
      if (made[key] === null && bests[key] !== null && one[key] === bests[key]) made[key] = place;
    }
    for (const row of one.repsAtWeight) {
      const key = weightKey(row.weightKg);
      const best = bests.repsAtWeight.find((held) => weightKey(held.weightKg) === key);
      if (best && best.reps === row.reps && !atWeight.has(key)) atWeight.set(key, place);
    }
    const workout = workouts.get(set.workoutId) ?? { place, sets: [] };
    workouts.set(set.workoutId, { place: workout.place, sets: [...workout.sets, set] });
  }
  for (const { place, sets: inWorkout } of workouts.values()) {
    const whole = bestsOf(inWorkout, records, formula);
    for (const key of WORKOUT_BESTS) {
      if (made[key] === null && bests[key] !== null && whole[key] === bests[key]) made[key] = place;
    }
  }
  made.repsAtWeight = bests.repsAtWeight.map(
    (row) => atWeight.get(weightKey(row.weightKg)) ?? { workoutId: "", localDate: "" },
  );
  return made;
}

/** Two sets of bests as one: the better of each. */
export function mergeBests(a: Bests, b: Bests): Bests {
  const atWeight = new Map<number, { weightKg: number; reps: number }>();
  for (const row of [...a.repsAtWeight, ...b.repsAtWeight]) {
    const held = atWeight.get(weightKey(row.weightKg));
    if (!held || row.reps > held.reps) atWeight.set(weightKey(row.weightKg), row);
  }
  return {
    heaviestKg: more(a.heaviestKg, b.heaviestKg),
    oneRepKg: more(a.oneRepKg, b.oneRepKg),
    repsAtWeight: [...atWeight.values()].sort((x, y) => x.weightKg - y.weightKg),
    workoutVolumeKg: more(a.workoutVolumeKg, b.workoutVolumeKg),
    reps: more(a.reps, b.reps),
    workoutReps: more(a.workoutReps, b.workoutReps),
    leastAssistanceKg: more(a.leastAssistanceKg, b.leastAssistanceKg),
    longestS: more(a.longestS, b.longestS),
    longestM: more(a.longestM, b.longestM),
  };
}

/**
 * The records a set beats as it is ticked (feature spec §47), from the bests
 * the phone was given when the workout was opened and the sets ticked
 * before it in the same workout. A first time is not a record: an exercise
 * with no history marks nothing, and a set at a weight never done before is
 * no record of reps at that weight.
 */
export function newRecords(
  set: CountedSet,
  records: SetRecords,
  history: Bests,
  formula: OneRepFormula,
  earlier: readonly CountedSet[] = [],
): RecordKind[] {
  if (!counts(set) || noBests(history)) return [];
  const bests = mergeBests(
    history,
    bestsOf(
      earlier.map((row) => ({ ...row, workoutId: "" })),
      records,
      formula,
    ),
  );
  const beaten: RecordKind[] = [];
  const beats = (best: number | null, value: number | null) =>
    best !== null && value !== null && value > best;
  const reps = set.reps;
  if (hasWeight(records) && reps !== null && reps > 0) {
    const weightKg = set.weightKg ?? 0;
    if (weightKg > 0 && beats(bests.heaviestKg, weightKg)) beaten.push("heaviest");
    if (records === "weight_reps" && beats(bests.oneRepKg, oneRepMax(weightKg, reps, formula))) {
      beaten.push("one_rep");
    }
    const held = bests.repsAtWeight.find((row) => weightKey(row.weightKg) === weightKey(weightKg));
    if (held && reps > held.reps) beaten.push("reps_at_weight");
  }
  if (records === "reps" && beats(bests.reps, reps)) beaten.push("reps");
  if ((records === "time" || records === "distance_time") && beats(bests.longestS, set.durationS)) {
    beaten.push("longest_time");
  }
  if (records === "distance_time" && beats(bests.longestM, set.distanceM))
    beaten.push("longest_distance");
  return beaten;
}

/** Whether a workout's volume for an exercise beats its best, for the summary (feature spec §47). */
export function isVolumeRecord(volumeKg: number, history: Bests): boolean {
  return history.workoutVolumeKg !== null && volumeKg > history.workoutVolumeKg;
}

// ---------------------------------------------------------------------------
// Plates (plan §6.3).

export type PlateAnswer = {
  /** The plates on each side, heaviest first. */
  perSide: number[];
  /** The weight they make with the bar. */
  totalKg: number;
  /** True when that is the weight asked for. */
  exact: boolean;
};

/** Sums are compared to the milligram, so pounds turned into kilograms still add up. */
const sumKey = (kg: number) => Math.round(kg * 1e6);

/**
 * The plates to load for `targetKg` on a bar of `barKg`, from the plates
 * owned, and the weight they make: the target when it can be made,
 * otherwise the nearest weight that can, the lighter of two equally near.
 * Each side takes the same plates. A size with no count of pairs has as
 * many as a weight needs (feature spec §54). Of two ways to load the same
 * weight, the one with fewer plates is chosen, and of two with as many,
 * the one with heavier plates.
 * Below the bar the answer is the bar alone.
 */
export function platesFor(
  targetKg: number,
  barKg: number,
  stock: readonly PlateStock[],
): PlateAnswer {
  const side = (targetKg - barKg) / 2;
  const pairs = new Map<number, { kg: number; pairs: number }>();
  for (const plate of stock) {
    const key = sumKey(plate.kg);
    const held = pairs.get(key);
    // As many as a weight needs: as many as reach one past the side.
    const owned = plate.pairs ?? Math.max(0, Math.floor(side / plate.kg) + 1);
    pairs.set(key, { kg: plate.kg, pairs: (held?.pairs ?? 0) + owned });
  }
  const kinds = [...pairs.values()].filter((kind) => kind.pairs > 0).sort((a, b) => b.kg - a.kg);
  if (!(side > 0) || kinds.length === 0) {
    return { perSide: [], totalKg: barKg, exact: sumKey(targetKg) === sumKey(barKg) };
  }

  // Every sum one side can make up to just past the target, with the fewest plates.
  const ceiling = side + (kinds[0] as { kg: number }).kg;
  let reach = new Map<number, { sum: number; plates: number[] }>([[0, { sum: 0, plates: [] }]]);
  for (const kind of kinds) {
    const next = new Map(reach);
    for (const way of reach.values()) {
      let sum = way.sum;
      const plates = [...way.plates];
      for (let n = 1; n <= kind.pairs; n++) {
        sum += kind.kg;
        if (sum > ceiling + 1e-9) break;
        plates.push(kind.kg);
        const key = sumKey(sum);
        const held = next.get(key);
        if (!held || fewerOrHeavier(plates, held.plates))
          next.set(key, { sum, plates: [...plates] });
      }
    }
    reach = next;
  }

  let best: { sum: number; plates: number[] } | null = null;
  for (const way of reach.values()) {
    if (best === null) {
      best = way;
      continue;
    }
    const gap = Math.abs(way.sum - side);
    const bestGap = Math.abs(best.sum - side);
    if (sumKey(gap) < sumKey(bestGap) || (sumKey(gap) === sumKey(bestGap) && way.sum < best.sum)) {
      best = way;
    }
  }
  const chosen = best as { sum: number; plates: number[] };
  const totalKg = barKg + 2 * chosen.sum;
  return { perSide: chosen.plates, totalKg, exact: sumKey(totalKg) === sumKey(targetKg) };
}

/** Whether one loading is better than another: fewer plates, or as many and heavier first. */
function fewerOrHeavier(a: readonly number[], b: readonly number[]): boolean {
  if (a.length !== b.length) return a.length < b.length;
  const sorted = (list: readonly number[]) => [...list].sort((x, y) => y - x);
  const [x, y] = [sorted(a), sorted(b)];
  for (let i = 0; i < x.length; i++) {
    if ((x[i] as number) !== (y[i] as number)) return (x[i] as number) > (y[i] as number);
  }
  return false;
}

/** A weight rounded to a multiple of `stepKg`, the lower of two equally near. */
export function roundToStep(kg: number, stepKg: number): number {
  const steps = Math.ceil(kg / stepKg - 0.5 - 1e-9);
  return steps * stepKg + 0;
}

// ---------------------------------------------------------------------------
// Warm-ups (plan §6.3, feature spec §46.1).

/**
 * The warm-up sets offered before a first work set: these shares of its
 * weight, each for fewer reps. This project's own rule (feature spec §46.1,
 * Default).
 */
export const WARM_UP_STEPS = [
  { share: 0.5, reps: 8 },
  { share: 0.7, reps: 5 },
  { share: 0.85, reps: 2 },
] as const;

/**
 * Warm-up sets for a first work set of `workKg`, lightest first. Each is
 * rounded by `round` to a weight the member can make (the plates, or the
 * exercise's step); one that would be lighter than the bar is the bar
 * alone; two that come out the same weight are one set, the first; and one
 * at or above the work weight is left out. A suggestion only: the member
 * adds or ignores them.
 */
export function warmUpSets(
  workKg: number,
  barKg: number,
  round: (kg: number) => number,
): { weightKg: number; reps: number }[] {
  const sets: { weightKg: number; reps: number }[] = [];
  if (!(workKg > 0)) return sets;
  for (const step of WARM_UP_STEPS) {
    const weightKg = Math.max(barKg, round(workKg * step.share));
    if (weightKg >= workKg - 1e-9) continue;
    const last = sets.at(-1);
    if (last && Math.abs(last.weightKg - weightKg) < 1e-6) continue;
    sets.push({ weightKg, reps: step.reps });
  }
  return sets;
}
