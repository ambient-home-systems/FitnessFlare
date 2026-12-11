import { FORMULA_NEEDS, type Formula } from "@fitnessflare/schema";
import type { Missing, Profile } from "./types";

/*
 * The rules behind Goals and calculation settings that are not drawing,
 * tested on their own (feature spec §10 and §11). The formulas, the
 * under-18 rules, the weekly change and macros from percentages are the
 * shared package's `energy.ts` (T1.13), so the server and the screens agree;
 * they are passed on from here for the screens that already import them.
 */
export {
  ageOn,
  formulaOffered,
  KCAL_PER_KG,
  MODE_PERCENT,
  macroGrams,
  modeOffered,
  NEW_MEMBER_GOAL,
  weeklyDailyKcal,
} from "@fitnessflare/schema";

/** Size caps the feature spec sets (§1.6). The tasks that store them move them into `LIMITS`. */
export const RANGES = {
  weightKg: [20, 500],
  heightCm: [50, 272],
  energyKcal: [0, 20_000],
  customPercent: [-25, 15],
  weeklyKg: [-1, 0.5],
} as const;

/** What a formula needs that the member has not given. Body fat is a Check-in reading (T2.18). */
export function missingFor(
  formula: Formula,
  profile: Profile,
  hasWeight: boolean,
  hasBodyFat = false,
): Missing[] {
  return FORMULA_NEEDS[formula].filter(
    (need) =>
      (need === "weight" && !hasWeight) ||
      (need === "height" && profile.heightCm === null) ||
      (need === "birthDate" && profile.birthDate === null) ||
      (need === "sex" && profile.sex === null) ||
      (need === "bodyFat" && !hasBodyFat),
  );
}

/** Whether a typed number lies in a range, both ends included. */
export function within(value: number, [low, high]: readonly [number, number]): boolean {
  return Number.isFinite(value) && value >= low && value <= high;
}
