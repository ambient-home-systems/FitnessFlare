import { z } from "zod";
import { type Sport, wearsShoes } from "./activities";
import { ageOn, type LocalDate } from "./dates";
import { LIMITS } from "./primitives";
import { distanceAtElapsed, movingTimeAtDistance, type Track } from "./track";

/*
 * Fitness tests (Phase 3 plan §9.6, feature spec §69; T3.16): a short list
 * of this project's own choosing, each a number the member types or works
 * out from an activity. No result is graded and no table of norms is kept.
 *
 * The one estimate made is Cooper's (1968, JAMA 203:201–4) for the
 * 12-minute run: maximal oxygen uptake, in millilitres a kilogram a minute,
 * as the distance in metres less 504.9, divided by 44.73. It was worked out
 * from adults, so it is given only for a day on which the member is 18 or
 * over (feature spec §60.5).
 */

export const TEST_KINDS = [
  "twelve_minute_run",
  "five_km",
  "push_ups",
  "one_rep_max",
  "max_heart_rate",
] as const;
export const TestKind = z.enum(TEST_KINDS);
export type TestKind = z.infer<typeof TestKind>;

/** What a result is in: metres, seconds, a count, kilograms, or beats a minute. */
export const TEST_UNITS = {
  twelve_minute_run: "m",
  five_km: "s",
  push_ups: "count",
  one_rep_max: "kg",
  max_heart_rate: "bpm",
} as const satisfies Record<TestKind, string>;

/** The 12-minute run's length, and the 5 km test's distance. */
export const TWELVE_MINUTES_S = 12 * 60;
export const FIVE_KM_M = 5000;

/**
 * How near to 5 km a typed activity's distance must be to give its time as
 * a 5 km result (Default): within 1%, so 3.1 mi (4,989 m) and 3.11 mi both do.
 */
export const FIVE_KM_TOLERANCE = 0.01;

/** Whether a result is in range for its test (feature spec §60.7). */
export function testValueOk(kind: TestKind, value: number): boolean {
  if (!Number.isFinite(value)) return false;
  switch (kind) {
    case "twelve_minute_run":
      return value >= LIMITS.twelveMinuteMetres.min && value <= LIMITS.twelveMinuteMetres.max;
    case "five_km":
      return value >= LIMITS.fiveKmSeconds.min && value <= LIMITS.fiveKmSeconds.max;
    case "push_ups":
      return Number.isInteger(value) && value >= 0 && value <= LIMITS.pushUps;
    case "one_rep_max":
      return value > 0 && value <= LIMITS.liftedKg;
    case "max_heart_rate":
      return (
        Number.isInteger(value) &&
        value >= LIMITS.maxHeartRate.min &&
        value <= LIMITS.maxHeartRate.max
      );
  }
}

/** Cooper (1968): maximal oxygen uptake estimated from a 12-minute run's metres. 2,400 m gives 42.37 (42.4 to one decimal). */
export function cooperVo2Max(metres: number): number {
  return (metres - 504.9) / 44.73;
}

/** Whether the estimate is shown for a day: only when the member is 18 or over on it, with a birth date. */
export function cooperShown(birthDate: LocalDate | null, day: LocalDate): boolean {
  return birthDate !== null && ageOn(birthDate, day) >= 18;
}

/** What an activity gives a test, as the test's screen needs it. */
export type FromActivity = { ok: true; value: number } | { ok: false; why: TestMiss };

/**
 * Why an activity gives no result: not a run, a walk or a hike (the running
 * tests count no other); too short; a typed activity of another distance
 * than 5 km; no track or distance; no heart rate; or a test no activity gives.
 */
export type TestMiss =
  | "sport"
  | "too_short"
  | "not_five_km"
  | "no_distance"
  | "no_heart_rate"
  | "not_from_activity";

/** What the activity offers: its sport, its track where it has one, and its summary. */
export type TestActivity = {
  sport: Sport;
  track: Track | null;
  distanceM: number | null;
  movingS: number | null;
  maxHr: number | null;
};

/**
 * A test's result from an activity (feature spec §69): the distance the
 * track had reached 12 minutes after its start; the moving time at which it
 * reached 5 km, or a typed activity's time when its distance is 5 km; its
 * highest heart rate. Push-ups and a one-rep maximum come from no activity.
 */
export function resultFromActivity(kind: TestKind, activity: TestActivity): FromActivity {
  switch (kind) {
    case "push_ups":
    case "one_rep_max":
      return { ok: false, why: "not_from_activity" };
    case "max_heart_rate":
      return activity.maxHr === null
        ? { ok: false, why: "no_heart_rate" }
        : { ok: true, value: Math.round(activity.maxHr) };
    case "twelve_minute_run": {
      if (!wearsShoes(activity.sport)) return { ok: false, why: "sport" };
      if (activity.track === null || activity.track.dist === null) {
        return { ok: false, why: "no_distance" };
      }
      const metres = distanceAtElapsed(activity.track, TWELVE_MINUTES_S);
      return metres === null ? { ok: false, why: "too_short" } : { ok: true, value: metres };
    }
    case "five_km": {
      if (!wearsShoes(activity.sport)) return { ok: false, why: "sport" };
      if (activity.track !== null && activity.track.dist !== null) {
        const seconds = movingTimeAtDistance(activity.track, FIVE_KM_M);
        return seconds === null ? { ok: false, why: "too_short" } : { ok: true, value: seconds };
      }
      if (activity.distanceM === null || activity.movingS === null) {
        return { ok: false, why: "no_distance" };
      }
      if (Math.abs(activity.distanceM - FIVE_KM_M) > FIVE_KM_M * FIVE_KM_TOLERANCE) {
        return { ok: false, why: activity.distanceM < FIVE_KM_M ? "too_short" : "not_five_km" };
      }
      return { ok: true, value: activity.movingS };
    }
  }
}
