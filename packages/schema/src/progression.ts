import { hasWeight, roundToStep } from "./strength";
import type { ProgressionRule, SetRecords } from "./training";

/*
 * What to lift next (Phase 3 plan §6.4; T3.4). This project's own design,
 * smaller than the reference product's: a suggestion for each planned work
 * set from the sets of the workouts before, moved by the routine's rule,
 * with the reason. It suggests and never writes: a suggestion fills a
 * planned set, which the member changes freely, and nothing here changes a
 * routine. It reads nothing of effort, pain or recovery, and it is offered
 * at any age, since it only repeats what the member did and adds a small
 * step (decision 11).
 *
 * Every number is a named constant below, and each is a Default the owner
 * can change (feature spec §45 and §58). The step is the exercise's own, or
 * the member's usual one: 5 lb or 2.5 kg (`usualStepKg()` in `training.ts`).
 *
 * A reason is a code with its numbers, never words: the words are the web
 * app's strings ("All 3 sets at 8 last time: up 2.5 kg").
 */

/** Short workouts running at which the suggestion says so ("twice running"), still at the same weight. */
export const SHORT_RUN_TO_SAY = 2;

/** Short workouts running at which it suggests a tenth less; the count starts again after. */
export const SHORT_RUN_TO_EASE = 3;

/** How much easing off takes off the weight: a tenth (of what is taken off, for an assisted set). */
export const EASE_SHARE = 0.1;

/** A done work set of an earlier workout, in its order. */
export type PastSet = { weightKg: number | null; reps: number | null };

/** A planned work set, as the routine has it now: its reps, and a starting weight if it has one. */
export type PlannedWork = { weightKg: number | null; reps: number | null };

/**
 * Which case a suggestion is, with the numbers its line needs (feature spec
 * §45): one sentence each in the web app's strings.
 */
export type SuggestionReason =
  /** Nothing logged for this yet: the routine's starting weight and reps, or empty. */
  | { kind: "never_logged" }
  /** No rule, or an exercise with no weight: last time's same set. */
  | { kind: "same_as_last" }
  /** Add when done, and every work set reached its planned reps: up the step. */
  | { kind: "all_reached"; sets: number; reps: number; stepKg: number }
  /** Add when done, and a set fell short: the same weight, the planned reps. `done` is each set's reps. */
  | { kind: "fell_short"; done: number[]; target: number }
  /** Reps, then weight, inside the range: last time's weight and reps. */
  | { kind: "in_range"; minReps: number; maxReps: number }
  /** Reps, then weight, and every work set reached the top: up the step, back to the bottom. */
  | { kind: "top_reached"; sets: number; maxReps: number; stepKg: number; minReps: number }
  /** Short two workouts running: the same weight again. */
  | { kind: "short_twice"; target: number }
  /** Short three workouts running: a tenth less, to the step. */
  | { kind: "ease_off"; target: number; weightKg: number };

export type Suggestion = { weightKg: number | null; reps: number | null; reason: SuggestionReason };

type Input = {
  rule: ProgressionRule;
  records: SetRecords;
  /** The exercise's own step in kilograms, or the member's usual one (`usualStepKg()`). */
  stepKg: number;
  /** The routine's work sets for the exercise, in order. */
  planned: readonly PlannedWork[];
  /** The latest finished workouts' done work sets of the exercise, the most recent workout first. */
  history: readonly (readonly PastSet[])[];
};

const at = <T>(list: readonly T[], index: number): T | undefined =>
  list[Math.min(index, list.length - 1)];

/** The reps a set was meant to reach: its planned reps, or for reps, then weight, the bottom of the range. */
function target(
  rule: ProgressionRule,
  planned: readonly PlannedWork[],
  index: number,
): number | null {
  if (rule.kind === "reps_then_weight") return rule.minReps;
  return at(planned, index)?.reps ?? null;
}

/** Whether a workout fell short: a set under its planned reps, or under the bottom of the range. */
function isShort(
  rule: ProgressionRule,
  sets: readonly PastSet[],
  planned: readonly PlannedWork[],
): boolean {
  if (sets.length === 0) return true;
  return sets.some((set, index) => {
    const want = target(rule, planned, index);
    return want !== null && (set.reps ?? 0) < want;
  });
}

/** A weight eased off by a tenth: lighter, or for an assisted set, more assisted. */
function eased(weightKg: number, stepKg: number): number {
  return roundToStep(weightKg - EASE_SHARE * Math.abs(weightKg), stepKg);
}

/**
 * A suggestion for each planned work set (feature spec §45). Each starts
 * from the last workout's same work set (its last where it did fewer), and
 * is moved by the rule:
 *
 * - **add when done**: every work set at its planned reps adds the step, at
 *   the planned reps; a set short keeps the weight;
 * - **reps, then weight**: every work set at the top of the range adds the
 *   step and goes back to the bottom; inside the range it is last time's
 *   weight and reps; a set under the bottom keeps the weight, at the bottom.
 *
 * Short workouts are counted running, from the latest: the second says so
 * and keeps the weight; the third suggests a tenth less, to the step; and
 * the count then starts again, so the fifth says so again and the sixth
 * eases off again. With no rule, or for an exercise that records no weight,
 * it is last time's set again. Warm-up and drop sets are not suggested.
 */
export function suggestSets(input: Input): Suggestion[] {
  const { rule, records, planned, history, stepKg } = input;
  const last = history[0];
  if (!last || last.length === 0) {
    return planned.map((set) => ({ ...set, reason: { kind: "never_logged" } }));
  }
  if (rule.kind === "none" || !hasWeight(records)) {
    return planned.map((_, index) => {
      const set = at(last, index) as PastSet;
      return { weightKg: set.weightKg, reps: set.reps, reason: { kind: "same_as_last" } };
    });
  }

  let run = 0;
  for (const sets of history) {
    if (!isShort(rule, sets, planned)) break;
    run += 1;
  }
  const inCount = run === 0 ? 0 : ((run - 1) % SHORT_RUN_TO_EASE) + 1;
  const allTop =
    rule.kind === "reps_then_weight" && last.every((set) => (set.reps ?? 0) >= rule.maxReps);

  return planned.map((plan, index) => {
    const before = at(last, index) as PastSet;
    const weight = before.weightKg ?? plan.weightKg ?? 0;
    const want = target(rule, planned, index) ?? before.reps ?? 0;
    const reps = rule.kind === "reps_then_weight" ? rule.minReps : (plan.reps ?? before.reps);
    if (inCount === SHORT_RUN_TO_EASE) {
      const weightKg = eased(weight, stepKg);
      return { weightKg, reps, reason: { kind: "ease_off", target: want, weightKg } };
    }
    if (inCount === SHORT_RUN_TO_SAY)
      return { weightKg: weight, reps, reason: { kind: "short_twice", target: want } };
    if (rule.kind === "add_when_done") {
      if (inCount === 0) {
        return {
          weightKg: weight + stepKg,
          reps,
          reason: { kind: "all_reached", sets: last.length, reps: want, stepKg },
        };
      }
      return {
        weightKg: weight,
        reps,
        reason: { kind: "fell_short", done: last.map((set) => set.reps ?? 0), target: want },
      };
    }
    if (allTop) {
      return {
        weightKg: weight + stepKg,
        reps: rule.minReps,
        reason: {
          kind: "top_reached",
          sets: last.length,
          maxReps: rule.maxReps,
          stepKg,
          minReps: rule.minReps,
        },
      };
    }
    const range = { kind: "in_range", minReps: rule.minReps, maxReps: rule.maxReps } as const;
    // Short once, under the bottom: the same weight, from the bottom.
    if (inCount === 1) return { weightKg: weight, reps: rule.minReps, reason: range };
    return { weightKg: weight, reps: before.reps, reason: range };
  });
}
