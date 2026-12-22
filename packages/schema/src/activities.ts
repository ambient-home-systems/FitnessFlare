import { z } from "zod";
import type { DistanceUnit } from "./profile";

/*
 * Activities (Phase 3 plan §9, feature spec sections 59 to 66; T3.16): what
 * every part of the app agrees on about a run, a walk, a hike, a ride, a swim
 * or anything else. A file's points, its stored track and what is worked out
 * from them are `track.ts`'s; reading GPX is `gpx.ts`'s; zones are
 * `zones.ts`'s; energy is `activityEnergy.ts`'s.
 *
 * Every number here is a named constant and a Default of the feature spec.
 */

export const SPORTS = ["run", "walk", "hike", "ride", "swim", "other"] as const;
export const Sport = z.enum(SPORTS);
export type Sport = z.infer<typeof Sport>;

/** Sports that wear shoes, and so are offered a pair (feature spec §68, Default). */
export const SHOE_SPORTS = ["run", "walk", "hike"] as const satisfies readonly Sport[];

/** Sports a run program's session or a fitness test can come from (feature spec §69, §70.2). */
export const ON_FOOT_SPORTS = SHOE_SPORTS;

export function wearsShoes(sport: Sport): boolean {
  return (SHOE_SPORTS as readonly Sport[]).includes(sport);
}

/** Where an activity came from. */
export const ACTIVITY_SOURCES = ["file", "typed"] as const;
export const ActivitySource = z.enum(ACTIVITY_SOURCES);
export type ActivitySource = z.infer<typeof ActivitySource>;

/** Which an activity's energy is: the device's, worked out by the app, or typed (feature spec §73.1). */
export const ENERGY_SOURCES = ["device", "estimate", "typed"] as const;
export const EnergySource = z.enum(ENERGY_SOURCES);
export type EnergySource = z.infer<typeof EnergySource>;

/**
 * Why a file could not be read (feature spec §63.2), as the `import_activity`
 * job ends with them: the screen words each. "The server failed" is not one:
 * that is a job's ordinary failure, with "Try again".
 */
export const ACTIVITY_FILE_PROBLEMS = [
  /** Nothing usable in it. */
  "no_activity",
  /** A route or a course with places and no times. */
  "route_only",
  /** A FIT file of another kind: settings, a course, a workout plan. */
  "not_recorded",
  /** It starts after now: the device's clock was wrong. */
  "in_future",
  /** Not well formed, cut short, or not what its first bytes said. */
  "damaged",
] as const;
export const ActivityFileProblem = z.enum(ACTIVITY_FILE_PROBLEMS);
export type ActivityFileProblem = z.infer<typeof ActivityFileProblem>;

/** Whether a job's failure code is one of a file's own reasons (T3.17). */
export function isActivityFileProblem(code: string): code is ActivityFileProblem {
  return (ACTIVITY_FILE_PROBLEMS as readonly string[]).includes(code);
}

/** Whether a file's start is after now, which refuses it (feature spec §60.2). */
export function startsInFuture(startMs: number, nowMs: number): boolean {
  return startMs > nowMs;
}

/**
 * The sport a file's own word for it names (feature spec §63.3): never
 * guessed from the speed, and "other" when the word says nothing this app
 * knows. FIT's sport names (`running`, `cycling`, `e_biking`, `walking`,
 * `hiking`, `swimming`, `open_water`) and the free words GPX files carry
 * ("Running", "trail run", "Bike") are matched by what they hold.
 */
export function sportFromWord(word: string | null | undefined): Sport {
  const w = (word ?? "").toLowerCase();
  if (w === "") return "other";
  if (/swim|open_?water|pool/.test(w)) return "swim";
  if (/hik|trek|mountaineer/.test(w)) return "hike";
  if (/walk/.test(w)) return "walk";
  if (/run|jog/.test(w)) return "run";
  if (/cycl|bik|ride|riding/.test(w)) return "ride";
  return "other";
}

/**
 * The sport of a file that holds several activities, read as one (feature
 * spec §63.2, Default): the sport of its longest part, by time; of two parts
 * equally long, the first.
 */
export function longestSport(parts: readonly { sport: Sport; seconds: number }[]): Sport {
  let best: { sport: Sport; seconds: number } | null = null;
  for (const part of parts) if (best === null || part.seconds > best.seconds) best = part;
  return best?.sport ?? "other";
}

/** Parts of the day, for an activity's name when the file has none ("Morning run", feature spec §63.3). */
export const DAY_PARTS = ["morning", "afternoon", "evening", "night"] as const;
export type DayPart = (typeof DAY_PARTS)[number];

/**
 * The part of the day an hour is in (Default): morning from 5, afternoon
 * from 12, evening from 17, night from 21 until 5.
 */
export function dayPartOf(hour: number): DayPart {
  if (hour >= 5 && hour < 12) return "morning";
  if (hour >= 12 && hour < 17) return "afternoon";
  if (hour >= 17 && hour < 21) return "evening";
  return "night";
}

// ---------------------------------------------------------------------------
// Pace, speed and climb (feature spec §60.3): worked out when read, never stored.

export const METRES_PER_MILE = 1609.344;
export const METRES_PER_YARD = 0.9144;
export const METRES_PER_FOOT = 0.3048;

/** Sports shown by their speed; the rest by their pace (Default). */
export const SPEED_SPORTS = ["ride", "other"] as const satisfies readonly Sport[];

/** What a sport's pace or speed is, in a member's distance unit. */
export type PaceOrSpeed =
  | { kind: "pace" /** Seconds a `per`. */; seconds: number; per: "mi" | "km" | "100yd" | "100m" }
  | { kind: "speed"; value: number; unit: "mph" | "km/h" };

/**
 * An activity's pace or speed from its distance and moving time, or null
 * when either is missing or nothing: a run, a walk and a hike by minutes a
 * mile or kilometre, a swim by a hundred yards or metres, a ride and
 * "other" by speed.
 */
export function paceOrSpeed(
  sport: Sport,
  metres: number | null,
  seconds: number | null,
  unit: DistanceUnit,
): PaceOrSpeed | null {
  if (metres === null || seconds === null || !(metres > 0) || !(seconds > 0)) return null;
  if ((SPEED_SPORTS as readonly Sport[]).includes(sport)) {
    const perHour = (metres / seconds) * 3600;
    return unit === "mi"
      ? { kind: "speed", value: perHour / METRES_PER_MILE, unit: "mph" }
      : { kind: "speed", value: perHour / 1000, unit: "km/h" };
  }
  if (sport === "swim") {
    return unit === "mi"
      ? { kind: "pace", seconds: (seconds / metres) * 100 * METRES_PER_YARD, per: "100yd" }
      : { kind: "pace", seconds: (seconds / metres) * 100, per: "100m" };
  }
  return unit === "mi"
    ? { kind: "pace", seconds: (seconds / metres) * METRES_PER_MILE, per: "mi" }
    : { kind: "pace", seconds: (seconds / metres) * 1000, per: "km" };
}

/** A distance in the member's unit: miles or kilometres. */
export function distanceIn(metres: number, unit: DistanceUnit): number {
  return unit === "mi" ? metres / METRES_PER_MILE : metres / 1000;
}

/** A distance typed in the member's unit, as metres. */
export function metresFrom(value: number, unit: DistanceUnit): number {
  return unit === "mi" ? value * METRES_PER_MILE : value * 1000;
}

/** Climb and elevation follow the distance unit: feet with miles, metres with kilometres (Default). */
export function climbIn(metres: number, unit: DistanceUnit): { value: number; unit: "ft" | "m" } {
  return unit === "mi"
    ? { value: metres / METRES_PER_FOOT, unit: "ft" }
    : { value: metres, unit: "m" };
}

/**
 * A time as a clock (feature spec §60.3): minutes and seconds ("31:04"),
 * and above an hour hours, minutes and seconds ("1:04:32"). Rounded to the
 * whole second.
 */
export function clockText(seconds: number): string {
  const whole = Math.max(0, Math.round(seconds));
  const h = Math.floor(whole / 3600);
  const m = Math.floor((whole % 3600) / 60);
  const s = whole % 60;
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}
