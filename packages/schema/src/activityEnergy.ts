import type { EnergySource, Sport } from "./activities";
import type { WorkoutKind } from "./training";

/*
 * Energy used in exercise (Phase 3 plan §11.2, feature spec §73.1; T3.16).
 * This project's own design, each number a named constant and a Default.
 *
 * An activity's energy is its device's figure where its file gives one, the
 * member's own figure where they typed one, and otherwise an estimate; a
 * strength or timed workout's is always an estimate, worked out when read
 * and never stored. The estimate is the time in hours, times the member's
 * weight in kilograms, times the metabolic equivalent less one: a metabolic
 * equivalent stands for one kilocalorie a kilogram an hour at rest, and
 * taking that one away leaves what the exercise added, so the energy target,
 * which already counts the day's rest, does not count it twice. A 70 kg
 * member's 30-minute run: (7.5 − 1) × 70 × 0.5 = 227.5 kcal.
 *
 * The equivalents are from the 2024 Adult Compendium of Physical Activities
 * (Herrmann SD and others, J Sport Health Sci 2024;13(1):6–12), one a sport,
 * each with its entry, as the Compendium's own list gives them
 * (pacompendium.com, checked on 24 Dec 2026). The owner chose the 2024
 * edition over the 2011 one (Ainsworth BE and others) at the design gate,
 * T3.23, on 24 Dec 2026. Against 2011, running went from 7.0 to 7.5, walking
 * from 3.5 to 3.8 (its entry now 2.8 to 3.4 mph), cycling from 01015 at 7.5
 * to 01014 at 7.0 (01015 is now an easy pace, at 4.3), and circuit training
 * from 8.0 to 7.5; hiking, swimming and resistance training are unchanged.
 * "Other" has no estimate: the member types a figure, or it counts nothing.
 */

export type MetEntry = { met: number; code: string; entry: string };

/** What an estimate can be of: a sport, or a kind of workout. */
export type EnergyOf = Sport | WorkoutKind;

export const METS: Record<EnergyOf, MetEntry | null> = {
  run: { met: 7.5, code: "12020", entry: "jogging, general, self-selected pace" },
  walk: {
    met: 3.8,
    code: "17190",
    entry: "walking, 2.8 to 3.4 mph, level, moderate pace, firm surface",
  },
  hike: { met: 6.0, code: "17080", entry: "hiking, cross country" },
  ride: { met: 7.0, code: "01014", entry: "bicycling, general" },
  swim: { met: 6.0, code: "18310", entry: "swimming, leisurely, not lap swimming, general" },
  strength: {
    met: 3.5,
    code: "02054",
    entry: "resistance training, multiple exercises, 8 to 15 repetitions at varied resistance",
  },
  timed: {
    met: 7.5,
    code: "02040",
    entry:
      "circuit training, including kettlebells, some aerobic movement with minimal rest, general, vigorous intensity",
  },
  other: null,
};

/** Kilocalories a kilogram an hour that one metabolic equivalent stands for. */
export const KCAL_PER_KG_HOUR_PER_MET = 1;

/**
 * The energy an exercise added to rest, in kilocalories: hours times
 * kilograms times the equivalent less one. Never below nothing.
 */
export function exerciseKcal(met: number, seconds: number, weightKg: number): number {
  return Math.max(0, (met - 1) * KCAL_PER_KG_HOUR_PER_MET * weightKg * (seconds / 3600));
}

/** An estimate for a sport or kind of workout, or null where there is none ("other", no weight, no time). */
export function estimateKcal(
  of: EnergyOf,
  seconds: number | null,
  weightKg: number | null,
): number | null {
  const met = METS[of];
  if (met === null || weightKg === null || seconds === null || !(seconds > 0)) return null;
  return exerciseKcal(met.met, seconds, weightKg);
}

/** What an activity's energy comes to, and which kind it is; null when there is none. */
export type ActivityEnergy = { kcal: number; source: EnergySource } | null;

/**
 * An activity's energy as a screen and the target read it: the stored
 * figure when it is the device's or typed, otherwise the estimate from its
 * moving time and the member's weight on its day (worked out when read, so
 * changing the sport or the weight changes it).
 */
export function activityEnergy(
  activity: {
    sport: Sport;
    movingS: number | null;
    energyKcal: number | null;
    energySource: EnergySource | null;
  },
  weightKg: number | null,
): ActivityEnergy {
  if (activity.energySource !== null && activity.energySource !== "estimate") {
    return activity.energyKcal === null
      ? null
      : { kcal: activity.energyKcal, source: activity.energySource };
  }
  const kcal = estimateKcal(activity.sport, activity.movingS, weightKg);
  return kcal === null ? null : { kcal, source: "estimate" };
}

/** A finished workout's estimate from its length (feature spec §73.1); null with no weight or length. */
export function workoutEnergy(
  workout: { kind: WorkoutKind; durationS: number | null },
  weightKg: number | null,
): number | null {
  return estimateKcal(workout.kind, workout.durationS, weightKg);
}
