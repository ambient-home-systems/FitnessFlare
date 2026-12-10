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
export const MoodTag = Name.max(LIMITS.moodTagLength);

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

/** A mindfulness session's length in minutes: 1 to a day's (feature spec §18.7). */
export const MindfulMinutes = z
  .number()
  .min(1)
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

/** A fast's target, in hours: 1 to a week (feature spec §18.7). */
export const FAST_TARGET_HOURS = [1, 168] as const;

/** A fast is at most this many hours long: 30 days (feature spec §18.7). */
export const FAST_MAX_HOURS = 24 * 30;

/** Minutes between two timestamps. */
export function minutesBetween(from: Timestamp, to: Timestamp): number {
  return (Date.parse(to) - Date.parse(from)) / 60_000;
}
