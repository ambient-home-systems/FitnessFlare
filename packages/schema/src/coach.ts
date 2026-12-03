import type { LocalDate } from "./dates";
import { basisFactor, type FoodBasis, type Measure, type Portion } from "./food";
import type { GoalDirection, NutrientAmounts, NutrientKey } from "./nutrients";

/*
 * The coach's line on Today (feature spec §3.3, the owner's decision of
 * 2 Dec 2026): fixed rules pick one finding, and where a food would help, the
 * suggestion names one of the member's own recent foods. These rules and
 * their thresholds are this project's own design. One pure function, so the
 * rules are tested without a screen; the screen words what it returns.
 */

/** Energy within this share of the target either way is on target (feature spec §1.4, Default). */
export const COACH_ON_TARGET = 0.05;
/** A minimum is behind when the share of it still to go is this much larger than energy's (Default). */
export const COACH_BEHIND_POINTS = 0.1;
/** The day must be at least this far into its energy before a minimum can be behind (Default). */
export const COACH_BEHIND_FROM = 0.5;
/** A suggested food must give at least this share of what is still to go (Default). */
export const COACH_SUGGESTION_SHARE = 0.25;

/** What a food is, as far as the coach needs: what its nutrients are stated against, and its portions. */
export type CoachFood = {
  basis: FoodBasis;
  nutrients: NutrientAmounts;
  portions: readonly Pick<Portion, "id" | "size">[];
};

/** A food the member logged in the last 30 days, at the amount they last logged it. */
export type RecentLog<F extends CoachFood> = { food: F; quantity: number; measure: Measure };

/** The coach's one finding for the day. The screen words it, in the past tense on a day gone by. */
export type CoachFinding<F extends CoachFood = CoachFood> =
  | { kind: "energyOver"; over: number }
  | { kind: "limitOver"; nutrient: NutrientKey; over: number }
  | {
      kind: "behind";
      nutrient: NutrientKey;
      behind: number;
      /** A recent food at its last amount, and how much of the nutrient it gives. */
      suggestion: { food: F; quantity: number; measure: Measure; gives: number } | null;
    }
  | { kind: "onTarget" };

export type CoachInput<F extends CoachFood> = {
  /** The day on screen, and the phone's today. */
  date: LocalDate;
  today: LocalDate;
  /** How many entries the day has. */
  entries: number;
  /** What the day's entries come to. */
  eaten: NutrientAmounts;
  /** The day's energy target in kilocalories, or null with none. */
  target: number | null;
  /** The day's goal for each nutrient but energy, in its own unit. */
  goals: NutrientAmounts;
  /**
   * The nutrients on Today's card beyond energy (the three macros, then the
   * ones the member chose to show), in the member's order, each with its
   * direction.
   */
  shown: readonly { key: NutrientKey; direction: GoalDirection }[];
  /** The member's foods from the last 30 days, each at the amount last logged. */
  recent: readonly RecentLog<F>[];
};

/** What a food comes to at an amount; a nutrient it does not state is left out. */
function logged(food: CoachFood, quantity: number, measure: Measure): NutrientAmounts {
  const factor = basisFactor(food.basis, food.portions, quantity, measure);
  const out: NutrientAmounts = {};
  if (!Number.isFinite(factor) || factor <= 0) return out;
  for (const [key, value] of Object.entries(food.nutrients) as [NutrientKey, number][]) {
    out[key] = value * factor;
  }
  return out;
}

/**
 * The finding for a day, or null for no line: the first rule of feature spec
 * §3.3 that holds. No line on a day with no target or no entries, nor on a day
 * after today; no suggestion on a day before today.
 */
export function coach<F extends CoachFood>(input: CoachInput<F>): CoachFinding<F> | null {
  const { target } = input;
  if (target === null || target <= 0 || input.entries === 0 || input.date > input.today) {
    return null;
  }
  const energy = input.eaten.energy ?? 0;

  // 1. Energy over the target by more than 5%.
  if (energy > target * (1 + COACH_ON_TARGET)) {
    return { kind: "energyOver", over: energy - target };
  }

  const withGoal = input.shown.filter(({ key }) => {
    const goal = input.goals[key];
    return goal !== undefined && goal > 0;
  });

  // 2. A limit passed: the one furthest over as a share of its limit.
  let limit: { key: NutrientKey; over: number; share: number } | null = null;
  for (const { key, direction } of withGoal) {
    if (direction !== "maximum") continue;
    const goal = input.goals[key] as number;
    const over = (input.eaten[key] ?? 0) - goal;
    if (over > 0 && (limit === null || over / goal > limit.share)) {
      limit = { key, over, share: over / goal };
    }
  }
  if (limit) return { kind: "limitOver", nutrient: limit.key, over: limit.over };

  // 3. Half the energy eaten, and a minimum further behind than energy: protein first.
  if (energy >= target * COACH_BEHIND_FROM) {
    const energyToGo = Math.max(target - energy, 0) / target;
    const minimums = withGoal.filter(({ direction }) => direction === "minimum");
    const ordered = [
      ...minimums.filter(({ key }) => key === "protein"),
      ...minimums.filter(({ key }) => key !== "protein"),
    ];
    for (const { key } of ordered) {
      const goal = input.goals[key] as number;
      const behind = goal - (input.eaten[key] ?? 0);
      if (behind / goal - energyToGo > COACH_BEHIND_POINTS) {
        const suggestion =
          input.date < input.today ? null : suggest(input.recent, key, behind, target - energy);
        return { kind: "behind", nutrient: key, behind, suggestion };
      }
    }
  }

  // 4. On target.
  if (Math.abs(energy - target) <= target * COACH_ON_TARGET) {
    return { kind: "onTarget" };
  }
  return null;
}

/**
 * The recent food that gives the most of the nutrient for its energy, at its
 * last amount, among those that give at least a quarter of what is to go and
 * fit in the energy left; null when none does.
 */
function suggest<F extends CoachFood>(
  recent: readonly RecentLog<F>[],
  key: NutrientKey,
  behind: number,
  energyLeft: number,
): { food: F; quantity: number; measure: Measure; gives: number } | null {
  let best: { log: RecentLog<F>; gives: number; ratio: number } | null = null;
  for (const log of recent) {
    const amounts = logged(log.food, log.quantity, log.measure);
    const gives = amounts[key];
    const energy = amounts.energy;
    if (gives === undefined || energy === undefined) continue;
    if (gives < behind * COACH_SUGGESTION_SHARE || energy > energyLeft) continue;
    const ratio = energy > 0 ? gives / energy : Number.POSITIVE_INFINITY;
    if (best === null || ratio > best.ratio) best = { log, gives, ratio };
  }
  return best
    ? {
        food: best.log.food,
        quantity: best.log.quantity,
        measure: best.log.measure,
        gives: best.gives,
      }
    : null;
}
