import { z } from "zod";
import { LIMITS, Name, Timestamp } from "./primitives";

/*
 * The small shared vocabularies of Check-in (Phase 2 plan §5 and §6.3 to
 * §6.5; T2.4): what the transfer format and, later, the routes of T2.6 both
 * check against. The scales and kinds are this project's own.
 */

/** A mood or an energy level: a whole number from 1 (lowest) to 5. */
export const MoodLevel = z.number().int().min(1).max(5);
export type MoodLevel = z.infer<typeof MoodLevel>;

/** One tag on a mood entry: a short word or two. */
export const MoodTag = Name.max(50);

/** A mood entry's tags: at most `LIMITS.moodTags`, none twice. */
export const MoodTags = z
  .array(MoodTag)
  .max(LIMITS.moodTags)
  .refine(
    (tags) => new Set(tags.map((tag) => tag.toLowerCase())).size === tags.length,
    "A tag is there twice",
  );

/** What a mindfulness session was. */
export const MindfulKind = z.enum(["meditation", "breathing", "other"]);
export type MindfulKind = z.infer<typeof MindfulKind>;

/** A mindfulness session's length in minutes: more than 0, at most a day. */
export const MindfulMinutes = z
  .number()
  .positive()
  .max(24 * 60);

/** A stage of sleep, where an import brings them (plan §3, conflict 4). */
export const SleepStage = z.enum(["awake", "light", "deep", "rem"]);
export type SleepStage = z.infer<typeof SleepStage>;

/** One span of a sleep stage. */
export const SleepStageSpan = z
  .object({
    stage: SleepStage,
    startedAt: Timestamp,
    minutes: z
      .number()
      .positive()
      .max(24 * 60),
  })
  .strict();
export type SleepStageSpan = z.infer<typeof SleepStageSpan>;

/** A night's stages: at most `LIMITS.sleepStageSpans` spans. */
export const SleepStages = z.array(SleepStageSpan).max(LIMITS.sleepStageSpans);

/** A sleep session is at most this long, in hours: a guard against a typo in a date. */
export const SLEEP_SESSION_MAX_HOURS = 24;

/** A fast's target is at most this many hours: a guard against a typo. */
export const FAST_TARGET_MAX_HOURS = 24 * 30;

/** Minutes between two timestamps. */
export function minutesBetween(from: Timestamp, to: Timestamp): number {
  return (Date.parse(to) - Date.parse(from)) / 60_000;
}
