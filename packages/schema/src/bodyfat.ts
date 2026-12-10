import type { BodyFatMethod } from "./measurements";
import { measurementKind } from "./measurements";
import type { Sex } from "./profile";

/*
 * Body fat estimated from a member's other figures (Phase 2 plan §6.1; built
 * in T2.4), by two published methods, each implemented from its publication
 * and tested against hand-worked cases. Nothing here rounds: the screen
 * rounds for display. Both are offered to adults only; under 18 body fat is
 * typed or left empty.
 */

/**
 * Siri WE. Body composition from fluid spaces and density: analysis of
 * methods. In: Brozek J, Henschel A, eds. Techniques for measuring body
 * composition. Washington: National Academy of Sciences; 1961:223-44. Body
 * fat in percent from body density in g/cm³; both Hodgdon and Beckett
 * reports convert density this way.
 */
export function siriBodyFat(density: number): number {
  return 495 / density - 450;
}

/**
 * The circumference method of Hodgdon JA, Beckett MB. Prediction of percent
 * body fat for U.S. Navy men from body circumferences and height. Naval
 * Health Research Center report 84-11, 1984; and Prediction of percent body
 * fat for U.S. Navy women from body circumferences and height. Report 84-29,
 * 1984. Body density from circumferences and height in centimetres:
 *
 * - men: 1.0324 − 0.19077 × log10(waist − neck) + 0.15456 × log10(height),
 *   the waist taken at the navel;
 * - women: 1.29579 − 0.35004 × log10(waist + hips − neck) + 0.22100 ×
 *   log10(height), the waist at its narrowest and the hips at their widest.
 *
 * Then Siri's equation. The logarithm is of a difference, so a neck as wide
 * as the waist (or the waist and hips) gives no answer: null.
 */
export function hodgdonBeckett(input: {
  sex: Sex;
  heightCm: number;
  neckCm: number;
  waistCm: number;
  /** Needed for a woman; not used for a man. */
  hipsCm: number | null;
}): number | null {
  const { sex, heightCm, neckCm, waistCm, hipsCm } = input;
  let density: number;
  if (sex === "male") {
    const girth = waistCm - neckCm;
    if (!(girth > 0) || !(heightCm > 0)) return null;
    density = 1.0324 - 0.19077 * Math.log10(girth) + 0.15456 * Math.log10(heightCm);
  } else {
    if (hipsCm === null) return null;
    const girth = waistCm + hipsCm - neckCm;
    if (!(girth > 0) || !(heightCm > 0)) return null;
    density = 1.29579 - 0.35004 * Math.log10(girth) + 0.221 * Math.log10(heightCm);
  }
  return siriBodyFat(density);
}

/** Body mass index: kilograms over the square of the height in metres. */
export function bodyMassIndex(weightKg: number, heightCm: number): number {
  const metres = heightCm / 100;
  return weightKg / (metres * metres);
}

/**
 * Deurenberg P, Weststrate JA, Seidell JC. Body mass index as a measure of
 * body fatness: age- and sex-specific prediction formulas. Br J Nutr
 * 1991;65:105-14. The adults' formula: 1.20 × BMI + 0.23 × age − 10.8 × sex
 * − 5.4, where sex is 1 for a man and 0 for a woman, and age in whole years.
 * (The paper's separate formula for children is not used: the method is
 * offered to adults only.)
 */
export function deurenberg(input: { sex: Sex; bmi: number; age: number }): number {
  return 1.2 * input.bmi + 0.23 * input.age - 10.8 * (input.sex === "male" ? 1 : 0) - 5.4;
}

/** What an estimate needs that the member has not given. */
export type BodyFatMissing = "sex" | "birthDate" | "height" | "weight" | "neck" | "waist" | "hips";

/** Everything the two methods might use, each possibly missing. */
export type BodyFatInput = {
  sex: Sex | null;
  /** Age in whole years on the day, or null with no birth date. */
  age: number | null;
  heightCm: number | null;
  weightKg: number | null;
  neckCm: number | null;
  waistCm: number | null;
  hipsCm: number | null;
};

export type BodyFatEstimate =
  | { ok: true; method: BodyFatMethod; percent: number }
  /** What is missing, in the order a screen names it. */
  | { ok: false; method: BodyFatMethod; reason: "missing"; missing: BodyFatMissing[] }
  /** Under 18: the methods are offered to adults only. */
  | { ok: false; method: BodyFatMethod; reason: "under18" }
  /**
   * The figures give no answer, or one outside what a body fat reading
   * accepts: a neck wider than the waist, most likely a typo.
   */
  | { ok: false; method: BodyFatMethod; reason: "noAnswer" };

/** What each method needs, in the order a screen names it. */
export function bodyFatNeeds(method: BodyFatMethod, sex: Sex | null): BodyFatMissing[] {
  if (method === "deurenberg") return ["sex", "birthDate", "height", "weight"];
  // Age is not in the circumference method, but under 18 it is not offered, so it needs the birth date.
  const needs: BodyFatMissing[] = ["sex", "birthDate", "height", "neck", "waist"];
  if (sex !== "male") needs.push("hips");
  return needs;
}

const FIELD: Record<BodyFatMissing, keyof BodyFatInput> = {
  sex: "sex",
  birthDate: "age",
  height: "heightCm",
  weight: "weightKg",
  neck: "neckCm",
  waist: "waistCm",
  hips: "hipsCm",
};

/**
 * A body fat estimate by one method, or why there is none: what is missing,
 * under 18, or no answer within the body fat kind's range. An estimate is
 * saved as a body fat reading with its method.
 */
export function estimateBodyFat(method: BodyFatMethod, input: BodyFatInput): BodyFatEstimate {
  const missing = bodyFatNeeds(method, input.sex).filter((need) => input[FIELD[need]] === null);
  if (missing.length > 0) return { ok: false, method, reason: "missing", missing };
  const age = input.age as number;
  if (age < 18) return { ok: false, method, reason: "under18" };
  const sex = input.sex as Sex;
  const heightCm = input.heightCm as number;
  const percent =
    method === "deurenberg"
      ? deurenberg({ sex, age, bmi: bodyMassIndex(input.weightKg as number, heightCm) })
      : hodgdonBeckett({
          sex,
          heightCm,
          neckCm: input.neckCm as number,
          waistCm: input.waistCm as number,
          hipsCm: input.hipsCm,
        });
  const [min, max] = measurementKind("bodyFat").range;
  if (percent === null || !Number.isFinite(percent) || percent < min || percent > max) {
    return { ok: false, method, reason: "noAnswer" };
  }
  return { ok: true, method, percent };
}
