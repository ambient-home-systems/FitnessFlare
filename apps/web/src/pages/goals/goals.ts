import { KCAL_PER_GRAM, type LocalDate } from "@fitnessflare/schema";
import type { Formula, GoalMode } from "../today/types";
import type { GoalValues, Missing, Profile } from "./types";

/*
 * The rules behind Goals and calculation settings that are not drawing,
 * tested on their own (feature spec §10 and §11). The formulas themselves
 * are T1.13's `energy.ts`; nothing here works out resting energy.
 */

/** Size caps the feature spec sets (§1.6). The tasks that store them move them into `LIMITS`. */
export const RANGES = {
  weightKg: [20, 500],
  heightCm: [50, 272],
  energyKcal: [0, 20_000],
  customPercent: [-25, 15],
  weeklyKg: [-1, 0.5],
} as const;

/** 7,700 kcal per kilogram of body weight (Wishnofsky, 1958; feature spec §11.3). */
export const KCAL_PER_KG = 7700;

/** Each goal mode's change to the day's energy, in percent; custom and weekly are worked out. */
export const MODE_PERCENT: Record<Exclude<GoalMode, "custom" | "weekly">, number> = {
  maintain: 0,
  loseGently: -10,
  loseSteadily: -20,
  gainGently: 5,
  gainSteadily: 10,
};

/** Modes offered to a member under 18 (feature spec §11.6): no losing. */
export function modeOffered(
  mode: GoalMode,
  under18: boolean,
  weeklyKg = 0,
  customPercent = 0,
): boolean {
  if (!under18) return true;
  if (mode === "loseGently" || mode === "loseSteadily") return false;
  if (mode === "custom") return customPercent >= 0;
  if (mode === "weekly") return weeklyKg >= 0;
  return true;
}

/** Formulas offered to a member under 18: Oxford (Henry) alone. */
export function formulaOffered(formula: Formula, under18: boolean): boolean {
  return !under18 || formula === "oxford";
}

/** A member's age in whole years on a day, from their birth date. */
export function ageOn(birthDate: LocalDate, day: LocalDate): number {
  const [by, bm, bd] = birthDate.split("-").map(Number) as [number, number, number];
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  return y - by - (m < bm || (m === bm && d < bd) ? 1 : 0);
}

/** What each formula needs (feature spec §11.1). */
const NEEDS: Record<Formula, Missing[]> = {
  mifflin: ["weight", "height", "birthDate", "sex"],
  harris: ["weight", "height", "birthDate", "sex"],
  oxford: ["weight", "birthDate", "sex"],
  katch: ["weight", "bodyFat"],
  cunningham: ["weight", "bodyFat"],
};

/** What a formula needs that the member has not given. Body fat arrives in Phase 2, so it is always missing. */
export function missingFor(formula: Formula, profile: Profile, hasWeight: boolean): Missing[] {
  return NEEDS[formula].filter(
    (need) =>
      (need === "weight" && !hasWeight) ||
      (need === "height" && profile.heightCm === null) ||
      (need === "birthDate" && profile.birthDate === null) ||
      (need === "sex" && profile.sex === null) ||
      need === "bodyFat",
  );
}

/** A weekly change as a daily one, in kilocalories: an estimate. */
export function weeklyDailyKcal(weeklyKg: number): number {
  return (weeklyKg * KCAL_PER_KG) / 7;
}

/** A goal's macros in grams, against the day's energy target when they are percentages. */
export function macroGrams(
  goal: GoalValues,
  targetKcal: number | null,
): { protein: number; carbs: number; fat: number } | null {
  if (goal.macroMode === "grams") return goal.macros;
  if (targetKcal === null) return null;
  const grams = (key: "protein" | "carbs" | "fat") =>
    (targetKcal * goal.macros[key]) / 100 / KCAL_PER_GRAM[key];
  return { protein: grams("protein"), carbs: grams("carbs"), fat: grams("fat") };
}

/** The new member's goal (feature spec §10.2, Default): Calculated, 20 / 50 / 30 percent, no water. */
export const NEW_MEMBER_GOAL: GoalValues = {
  energy: { kind: "calculated" },
  macroMode: "percent",
  macros: { protein: 20, carbs: 50, fat: 30 },
  others: [],
  waterMl: null,
};

/** Whether a typed number lies in a range, both ends included. */
export function within(value: number, [low, high]: readonly [number, number]): boolean {
  return Number.isFinite(value) && value >= low && value <= high;
}
