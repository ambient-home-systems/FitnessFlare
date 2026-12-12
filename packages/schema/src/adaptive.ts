import { addDays, daysBetween, type LocalDate } from "./dates";

// The adaptive target (T2.16, Phase 2 plan §9, feature spec §33): the energy
// a member uses, worked out from what they logged and how their weight moved.
// This project's own design: only the idea, that expenditure can be worked
// out from food and weight, is shared with any other product. Every number
// below is a Default of this project's own, named as a constant, and was
// tried on invented histories before the setting was offered (the plan's §9).
//
// Pure: it reads nothing but its input, and rounds nothing.

/** The days before the day in question that the estimate reads. */
export const ADAPTIVE_WINDOW_DAYS = 28;
/** Days that count needed for an estimate. */
export const ADAPTIVE_MIN_DAYS = 20;
/** Weights needed for an estimate. */
export const ADAPTIVE_MIN_WEIGHTS = 6;
/** Days the weights must span, first to last. */
export const ADAPTIVE_MIN_SPAN_DAYS = 14;
/** A day counts when its logged energy is at least this share of resting energy. */
export const ADAPTIVE_LOGGED_SHARE = 0.5;
/** The figure used is held within this share of the formula's figure, either way. */
export const ADAPTIVE_HOLD = 0.25;
/** A measured resting energy is used for this many days after it is taken (§33.3). */
export const MEASURED_RESTING_DAYS = 90;

/** Energy per kilogram of body weight, as the goal modes use it (energy.ts). */
const KCAL_PER_KG = 7700;

/** What the estimate reads: the 28 days before the day, as the member logged them. */
export type AdaptiveWindow = {
  /** Energy logged on each day that has any, in kilocalories. */
  days: readonly { date: LocalDate; kcal: number }[];
  /** Weights, at most one a day, in kilograms. */
  weights: readonly { date: LocalDate; kg: number }[];
};

/** What the window holds, as the screen counts it (§33.1). */
export type AdaptiveHave = { days: number; weights: number; spanDays: number };

/** The estimate, step by step (§33.2), or what it lacks. */
export type AdaptiveEstimate =
  | { kind: "notEnough"; have: AdaptiveHave }
  | {
      kind: "estimate";
      have: AdaptiveHave;
      /** The mean energy logged on the days that count. */
      meanKcal: number;
      /** The weight trend: the slope of a straight line through the weights, a week. */
      kgPerWeek: number;
      /** The trend turned into energy a day: positive when weight is lost. */
      trendKcal: number;
      /** What the food and weight say: the mean logged, plus the trend's energy. */
      estimateKcal: number;
      /** How much of the figure used is the estimate, 0 to 1: days that count over the window. */
      share: number;
      /** The blend, before it is held. */
      blendKcal: number;
      /** The figure used: the blend, held within 25% of the formula's figure. */
      usedKcal: number;
      /** Whether the hold moved the blend. */
      held: boolean;
    };

/** The window the estimate reads for a day: the 28 days before it, the day itself left out. */
export function adaptiveWindowRange(day: LocalDate): { from: LocalDate; to: LocalDate } {
  return { from: addDays(day, -ADAPTIVE_WINDOW_DAYS), to: addDays(day, -1) };
}

/** The slope of the least-squares line through the points, in y a unit of x. */
function slope(points: readonly { x: number; y: number }[]): number {
  const n = points.length;
  const meanX = points.reduce((sum, p) => sum + p.x, 0) / n;
  const meanY = points.reduce((sum, p) => sum + p.y, 0) / n;
  let top = 0;
  let bottom = 0;
  for (const p of points) {
    top += (p.x - meanX) * (p.y - meanY);
    bottom += (p.x - meanX) ** 2;
  }
  return bottom === 0 ? 0 : top / bottom;
}

/**
 * The energy the member uses on `day`, from the 28 days before it (§9).
 * `formulaKcal` is the formula's expenditure (resting energy times
 * activity), which the estimate is blended with and held near; `restingKcal`
 * is the resting energy a logged day is measured against. Days and weights
 * outside the window are ignored, so a past day's figure does not move when
 * later days are logged.
 */
export function adaptiveEstimate(
  day: LocalDate,
  window: AdaptiveWindow,
  formulaKcal: number,
  restingKcal: number,
): AdaptiveEstimate {
  const { from, to } = adaptiveWindowRange(day);
  const inside = (date: LocalDate) => date >= from && date <= to;
  const counted = window.days.filter(
    (d) => inside(d.date) && d.kcal >= ADAPTIVE_LOGGED_SHARE * restingKcal,
  );
  const weights = window.weights.filter((w) => inside(w.date));
  const dates = weights.map((w) => w.date).sort();
  const spanDays =
    dates.length < 2 ? 0 : daysBetween(dates[0] as LocalDate, dates[dates.length - 1] as LocalDate);
  const have: AdaptiveHave = { days: counted.length, weights: weights.length, spanDays };
  if (
    have.days < ADAPTIVE_MIN_DAYS ||
    have.weights < ADAPTIVE_MIN_WEIGHTS ||
    have.spanDays < ADAPTIVE_MIN_SPAN_DAYS
  ) {
    return { kind: "notEnough", have };
  }

  const meanKcal = counted.reduce((sum, d) => sum + d.kcal, 0) / counted.length;
  const kgPerDay = slope(weights.map((w) => ({ x: daysBetween(from, w.date), y: w.kg })));
  const trendKcal = -kgPerDay * KCAL_PER_KG;
  const estimateKcal = meanKcal + trendKcal;
  const share = Math.min(1, counted.length / ADAPTIVE_WINDOW_DAYS);
  const blendKcal = formulaKcal * (1 - share) + estimateKcal * share;
  const low = formulaKcal * (1 - ADAPTIVE_HOLD);
  const high = formulaKcal * (1 + ADAPTIVE_HOLD);
  const usedKcal = Math.min(high, Math.max(low, blendKcal));
  return {
    kind: "estimate",
    have,
    meanKcal,
    kgPerWeek: kgPerDay * 7,
    trendKcal,
    estimateKcal,
    share,
    blendKcal,
    usedKcal,
    held: usedKcal !== blendKcal,
  };
}
