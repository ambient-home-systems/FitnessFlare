import { z } from "zod";
import { ageOn, LocalDate } from "./dates";
import { LIMITS } from "./primitives";
import { movingIntervals, type Track } from "./track";

/*
 * Heart-rate zones (Phase 3 plan §9.5, feature spec §67; T3.16): five zones,
 * numbered and never named, by one of three methods:
 *
 * - a share of the maximum heart rate;
 * - a share of the reserve between the resting and the maximum rate, the
 *   method of Karvonen, Kentala and Mustala (1957): a bound is the resting
 *   rate plus a share of the difference;
 * - bounds the member types.
 *
 * The maximum is typed, the latest tested one (a fitness test, §69), or
 * estimated from age by Tanaka, Monahan and Seals (2001): 208 less 0.7 times
 * the age in years. The shares are the widely published tenths, 50% to 90%
 * for the lowest beat of zones 1 to 5.
 *
 * A bound is rounded to a whole beat, half up. A heart rate on a bound is in
 * the higher zone; one above the maximum is in zone 5; one below zone 1 is
 * in none (Defaults).
 */

/** The lowest share of the rate (or the reserve) of zones 1 to 5. */
export const ZONE_SHARES = [0.5, 0.6, 0.7, 0.8, 0.9] as const;

export const ZONE_METHODS = ["max", "reserve", "own"] as const;
export const ZoneMethod = z.enum(ZONE_METHODS);
export type ZoneMethod = z.infer<typeof ZoneMethod>;

/** Where the maximum comes from: estimated from age, typed, or the latest tested. */
export const MAX_SOURCES = ["age", "typed", "tested"] as const;
export const MaxSource = z.enum(MAX_SOURCES);
export type MaxSource = z.infer<typeof MaxSource>;

/** Where the resting rate comes from: the latest in Check-in, or typed. */
export const RESTING_SOURCES = ["check_in", "typed"] as const;
export const RestingSource = z.enum(RESTING_SOURCES);
export type RestingSource = z.infer<typeof RestingSource>;

const Beats = (range: { min: number; max: number }) =>
  z.number().int().min(range.min).max(range.max);

/** Five lowest beats, each above the one before, inside the heart rate's range. */
export const ZoneBounds = z
  .array(Beats(LIMITS.heartRate))
  .length(5)
  .refine((bounds) => bounds.every((b, i) => i === 0 || b > (bounds[i - 1] ?? 0)), {
    message: "Each zone starts above the one before",
  });
export type ZoneBounds = z.infer<typeof ZoneBounds>;

/**
 * A member's zones, in `settings.training.zones` (feature spec §67.1). A
 * typed figure is kept when another source is chosen, so choosing it again
 * finds it.
 */
export const ZoneSettings = z
  .object({
    method: ZoneMethod,
    maxFrom: MaxSource,
    maxTyped: Beats(LIMITS.maxHeartRate).nullable(),
    restingFrom: RestingSource,
    restingTyped: Beats(LIMITS.restingHeartRate).nullable(),
    own: ZoneBounds.nullable(),
  })
  .strict();
export type ZoneSettings = z.infer<typeof ZoneSettings>;

/** A new member's zones: a share of the maximum, estimated from age (Default). */
export const DEFAULT_ZONE_SETTINGS: ZoneSettings = {
  method: "max",
  maxFrom: "age",
  maxTyped: null,
  restingFrom: "check_in",
  restingTyped: null,
  own: null,
};

/** Rounds half up to a whole beat. */
export const wholeBeat = (value: number) => Math.floor(value + 0.5);

/** Tanaka, Monahan and Seals (2001): the maximum heart rate estimated from age in years. */
export function tanakaMaxHeartRate(age: number): number {
  return 208 - 0.7 * age;
}

/** Zones 1 to 5's lowest beats as a share of the maximum. 180 gives 90, 108, 126, 144 and 162. */
export function boundsFromMax(max: number): ZoneBounds {
  return ZONE_SHARES.map((share) => wholeBeat(share * max));
}

/**
 * Karvonen's method: the resting rate plus a share of the reserve. A
 * maximum of 180 and a resting rate of 60 give 120, 132, 144, 156 and 168.
 */
export function boundsFromReserve(max: number, resting: number): ZoneBounds {
  return ZONE_SHARES.map((share) => wholeBeat(resting + share * (max - resting)));
}

/** What a member's zones need that is not there. */
export type ZonesMissing = "max" | "resting" | "own";

export type ResolvedZones =
  | {
      ok: true;
      bounds: ZoneBounds;
      /** The maximum used and where it came from; null for own zones. */
      max: { beats: number; from: MaxSource } | null;
      /** The resting rate used and where it came from, for the reserve method. */
      resting: { beats: number; from: RestingSource } | null;
    }
  | { ok: false; missing: ZonesMissing };

/**
 * A member's zones on a day, from their settings and what else they have:
 * their birth date (for the estimate), their latest tested maximum, and
 * their latest resting heart rate from Check-in. Zones that need something
 * missing are not set up, and say what they need.
 */
export function zonesOn(
  settings: ZoneSettings,
  day: LocalDate,
  have: {
    birthDate: LocalDate | null;
    testedMax: number | null;
    restingFromCheckIn: number | null;
  },
): ResolvedZones {
  if (settings.method === "own") {
    const own = settings.own === null ? null : ZoneBounds.safeParse(settings.own);
    return own?.success
      ? { ok: true, bounds: own.data, max: null, resting: null }
      : { ok: false, missing: "own" };
  }
  let max: number | null = null;
  if (settings.maxFrom === "typed") max = settings.maxTyped;
  else if (settings.maxFrom === "tested") max = have.testedMax;
  else if (have.birthDate !== null) {
    max = wholeBeat(tanakaMaxHeartRate(ageOn(have.birthDate, day)));
  }
  if (max === null) return { ok: false, missing: "max" };
  const maxUsed = { beats: max, from: settings.maxFrom };
  if (settings.method === "max") {
    return { ok: true, bounds: boundsFromMax(max), max: maxUsed, resting: null };
  }
  const resting =
    settings.restingFrom === "typed" ? settings.restingTyped : have.restingFromCheckIn;
  if (resting === null || resting >= max) return { ok: false, missing: "resting" };
  return {
    ok: true,
    bounds: boundsFromReserve(max, resting),
    max: maxUsed,
    resting: { beats: resting, from: settings.restingFrom },
  };
}

/**
 * The zone a heart rate is in: 1 to 5, or 0 below zone 1. On a bound is the
 * higher zone; above the maximum is still zone 5.
 */
export function zoneOf(heartRate: number, bounds: readonly number[]): number {
  let zone = 0;
  bounds.forEach((bound, i) => {
    if (heartRate >= bound) zone = i + 1;
  });
  return zone;
}

/** Each zone's beats, for a screen: from its lowest to one below the next's; zone 5 to the maximum, when known. */
export function zoneRanges(
  bounds: readonly number[],
  max: number | null,
): { zone: number; from: number; to: number | null }[] {
  return bounds.map((from, i) => {
    const next = bounds[i + 1];
    return { zone: i + 1, from, to: next !== undefined ? next - 1 : max };
  });
}

/**
 * An activity's time in zones, kept with it (feature spec §67.3, plan §5
 * `activities.zone_seconds`): the seconds in zones 1 to 5, the seconds below
 * zone 1, and the bounds used with the day they were the member's, so an old
 * activity still says what its zones were.
 */
export const ZoneSeconds = z
  .object({
    zones: z.array(z.number().nonnegative()).length(5),
    below: z.number().nonnegative(),
    bounds: ZoneBounds,
    day: LocalDate,
  })
  .strict();
export type ZoneSeconds = z.infer<typeof ZoneSeconds>;

/**
 * A track's time in zones: the time after each point goes to the zone of
 * that point's heart rate, up to the next point or a pause; time with no
 * heart rate is counted nowhere. Null for a track with no heart rate.
 */
export function zoneSeconds(track: Track, bounds: ZoneBounds, day: LocalDate): ZoneSeconds | null {
  const hr = track.hr;
  if (hr === null) return null;
  const zones = [0, 0, 0, 0, 0];
  let below = 0;
  for (const { from, seconds } of movingIntervals(track)) {
    const rate = hr[from] ?? null;
    if (rate === null || seconds <= 0) continue;
    const zone = zoneOf(rate, bounds);
    if (zone === 0) below += seconds;
    else zones[zone - 1] = (zones[zone - 1] ?? 0) + seconds;
  }
  return { zones, below, bounds: [...bounds], day };
}
