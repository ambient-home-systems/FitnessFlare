import type { LiftUnit, LocalDate, Muscle, Sport } from "@fitnessflare/schema";
import type { Loadable, Rows } from "./types";

/*
 * What Training's four Trends sections are given (feature spec §72, T3.22):
 * a row a day, or an activity a row for Distance, in stored units. The mock
 * gives them, and since T3.25 the page, from T3.19's routes.
 */

export const TRAINING_SECTIONS = ["trainingDays", "strength", "distance", "zones"] as const;
export type TrainingSectionKey = (typeof TRAINING_SECTIONS)[number];

/** A day's training: here alone a day with nothing is a day not trained, not a gap. */
export type TrainingDay = {
  date: LocalDate;
  workouts: number;
  activities: number;
  minutes: number;
};

/** A day's lifting: done work and drop sets only (§47). */
export type StrengthDay = {
  date: LocalDate;
  workouts: number;
  workSets: number;
  volumeKg: number;
  /** Work sets for each muscle the day's exercises mainly work. */
  muscles: Partial<Record<Muscle, number>>;
  /**
   * The picked exercise's best estimated maximum and heaviest set that day,
   * when it was done: each null where the sets give none (more than 12 reps
   * gives no estimate; weight added gives neither).
   */
  best: { oneRepKg: number | null; heaviestKg: number | null } | null;
};

/** One activity of the sport picked. */
export type DistanceRow = {
  id: string;
  date: LocalDate;
  name: string;
  metres: number;
  seconds: number;
  avgHr: number | null;
};

/** A day's time in each zone, as each activity kept it, and below zone 1. */
export type ZoneDay = {
  date: LocalDate;
  seconds: [number, number, number, number, number];
  below: number;
};

export type TrainingSections = {
  trainingDays: Loadable<Rows<TrainingDay>>;
  strength: Loadable<Rows<StrengthDay>>;
  distance: Loadable<Rows<DistanceRow>>;
  zones: Loadable<Rows<ZoneDay>>;
};

export type TrainingTrendsView = {
  sections: TrainingSections;
  /** The member's tab is Training: the four come first, above Energy (§72, Default). */
  first: boolean;
  /** The sports with anything in the range, and the one picked; null with none. */
  sport: { options: Sport[]; picked: Sport } | null;
  /** The exercises done in the range, and the one picked; null with none. */
  exercise: { options: { ref: string; name: string }[]; picked: string } | null;
  distanceUnit: "mi" | "km";
  liftUnit: LiftUnit;
};
