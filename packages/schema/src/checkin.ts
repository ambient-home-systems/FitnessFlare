import { z } from "zod";
import { ageOn, LocalDate, LocalTime } from "./dates";
import { Id } from "./id";
import { LIMITS, Name, Note, Timestamp } from "./primitives";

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

// ---------------------------------------------------------------------------
// The rules the server holds (T2.6, feature spec §18.2, §18.5 and §24 to §27).

/**
 * Whether fasting is offered on a day (feature spec §18.5, the owner's
 * decision of 10 Dec 2026: not under 18). As with the energy target's rules,
 * a member with no birth date on the profile in force on the day is not
 * treated as under 18 (the owner's decision of 10 Dec 2026).
 */
export function fastingOffered(birthDate: LocalDate | null, day: LocalDate): boolean {
  return birthDate === null || ageOn(birthDate, day) >= 18;
}

/**
 * How far past the server's clock a moment may be and still count as now:
 * a phone's clock can run a little ahead. A fast or a sleep session never
 * ends later than now (feature spec §18.2).
 */
export const MOMENT_ALLOWANCE_MINUTES = 5;

/** True when a moment is later than now, beyond the allowance for a phone's clock. */
export function isLater(moment: Timestamp, now: Date): boolean {
  return Date.parse(moment) > now.getTime() + MOMENT_ALLOWANCE_MINUTES * 60_000;
}

/**
 * True when a moment falls on this local day in some time zone, from UTC−12
 * to UTC+14. The phone names the day (a fast's start, a night's wake), in
 * its own zone; the server holds it to a day the moment could be on.
 */
export function couldBeDayOf(localDate: LocalDate, moment: Timestamp): boolean {
  const at = Date.parse(moment);
  const earliest = new Date(at - 12 * 3_600_000).toISOString().slice(0, 10);
  const latest = new Date(at + 14 * 3_600_000).toISOString().slice(0, 10);
  return localDate >= earliest && localDate <= latest;
}

/** What can be wrong with a fast's times. */
export type FastProblem = "endsBeforeStart" | "tooLong";

/**
 * What is wrong with a fast's times (feature spec §24.3): it ends after it
 * starts and is at most 30 days long; an open fast that started more than
 * 30 days ago could never be ended, so it is too long already.
 */
export function checkFast(
  fast: { startedAt: Timestamp; endedAt: Timestamp | null },
  now: Date,
): FastProblem[] {
  const end = fast.endedAt ?? now.toISOString();
  const minutes = minutesBetween(fast.startedAt, end);
  if (fast.endedAt !== null && !(minutes > 0)) return ["endsBeforeStart"];
  if (minutes > FAST_MAX_HOURS * 60) return ["tooLong"];
  return [];
}

/** A sleep session's summary minutes, each null where nothing brought one. */
export const SLEEP_SUMMARY_FIELDS = [
  "asleepMinutes",
  "awakeMinutes",
  "lightMinutes",
  "deepMinutes",
  "remMinutes",
] as const;
export type SleepSummaryField = (typeof SLEEP_SUMMARY_FIELDS)[number];

/** What can be wrong with a sleep session, and the field it is about. */
export type SleepProblem =
  | { code: "endsBeforeStart" | "tooLong"; field: "endedAt" }
  | { code: "summaryTooLong"; field: SleepSummaryField }
  | { code: "stagesTooLong"; field: "lightMinutes" | "awakeMinutes" }
  | { code: "stageOutside"; field: "stages" };

/**
 * What is wrong with a sleep session (feature spec §27): it ends after it
 * starts, within 24 hours; no summary is longer than the session, the
 * stages asleep are not longer than time asleep, time asleep and awake
 * together are not longer than the session, and every span lies inside it.
 */
export function checkSleep(session: {
  startedAt: Timestamp;
  endedAt: Timestamp;
  asleepMinutes: number | null;
  awakeMinutes: number | null;
  lightMinutes: number | null;
  deepMinutes: number | null;
  remMinutes: number | null;
  stages: readonly SleepStageSpan[] | null;
}): SleepProblem[] {
  const length = minutesBetween(session.startedAt, session.endedAt);
  if (!(length > 0)) return [{ code: "endsBeforeStart", field: "endedAt" }];
  if (length > SLEEP_SESSION_MAX_HOURS * 60) return [{ code: "tooLong", field: "endedAt" }];
  const out: SleepProblem[] = [];
  for (const field of SLEEP_SUMMARY_FIELDS) {
    const minutes = session[field];
    if (minutes !== null && minutes > length) out.push({ code: "summaryTooLong", field });
  }
  if (out.length > 0) return out;
  const staged =
    (session.lightMinutes ?? 0) + (session.deepMinutes ?? 0) + (session.remMinutes ?? 0);
  if (session.asleepMinutes !== null && staged > session.asleepMinutes) {
    out.push({ code: "stagesTooLong", field: "lightMinutes" });
  }
  const asleep = session.asleepMinutes ?? staged;
  if (asleep + (session.awakeMinutes ?? 0) > length) {
    out.push({ code: "stagesTooLong", field: "awakeMinutes" });
  }
  const from = Date.parse(session.startedAt);
  const to = Date.parse(session.endedAt);
  const outside = (session.stages ?? []).some((span) => {
    const start = Date.parse(span.startedAt);
    return start < from || start + span.minutes * 60_000 > to;
  });
  if (outside) out.push({ code: "stageOutside", field: "stages" });
  return out;
}

// ---------------------------------------------------------------------------
// The API (T2.6): fasts, mood entries, mindfulness sessions, sleep sessions.

/** A list of a member's rows between two days, both included. */
export const CheckInRangeQuery = z.object({ from: LocalDate, to: LocalDate }).strict();
export type CheckInRangeQuery = z.infer<typeof CheckInRangeQuery>;

const TargetHours = z.number().min(FAST_TARGET_HOURS[0]).max(FAST_TARGET_HOURS[1]);

/** A fast, as the API gives it. `localDate` is the day it started; `endedAt` is null while open. */
export const Fast = z.object({
  id: Id,
  localDate: LocalDate,
  startedAt: Timestamp,
  endedAt: Timestamp.nullable(),
  targetHours: z.number().nullable(),
  note: z.string().nullable(),
  version: z.number().int(),
  createdAt: Timestamp,
  updatedAt: Timestamp,
});
export type Fast = z.infer<typeof Fast>;

export const FastResponse = z.object({ fast: Fast });
export type FastResponse = z.infer<typeof FastResponse>;

/** `GET /fasts`: the fasts that started between two days, the newest first. */
export const FastsResponse = z.object({ fasts: z.array(Fast) });
export type FastsResponse = z.infer<typeof FastsResponse>;

/**
 * `POST /fasts` with the client's ID: starting one (no `endedAt`), or a past
 * one. Sending a deleted fast's ID again puts it back (Undo).
 */
export const CreateFastRequest = z
  .object({
    id: Id,
    localDate: LocalDate,
    startedAt: Timestamp,
    endedAt: Timestamp.nullable().default(null),
    targetHours: TargetHours.nullable().default(null),
    note: Note.nullable().default(null),
  })
  .strict();
export type CreateFastRequest = z.infer<typeof CreateFastRequest>;

/** `PATCH /fasts/:id`, naming the version read: ending it, or changing its times, target or note. */
export const UpdateFastRequest = z
  .object({
    version: z.number().int().positive(),
    localDate: LocalDate.optional(),
    startedAt: Timestamp.optional(),
    endedAt: Timestamp.nullable().optional(),
    targetHours: TargetHours.nullable().optional(),
    note: Note.nullable().optional(),
  })
  .strict();
export type UpdateFastRequest = z.infer<typeof UpdateFastRequest>;

/** A mood entry, as the API gives it. */
export const MoodEntry = z.object({
  id: Id,
  localDate: LocalDate,
  localTime: LocalTime,
  mood: MoodLevel.nullable(),
  energy: MoodLevel.nullable(),
  tags: z.array(z.string()),
  note: z.string().nullable(),
  version: z.number().int(),
  createdAt: Timestamp,
  updatedAt: Timestamp,
});
export type MoodEntry = z.infer<typeof MoodEntry>;

export const MoodEntryResponse = z.object({ entry: MoodEntry });
export type MoodEntryResponse = z.infer<typeof MoodEntryResponse>;

/** `GET /mood-entries`: entries between two days, the newest first. */
export const MoodEntriesResponse = z.object({ entries: z.array(MoodEntry) });
export type MoodEntriesResponse = z.infer<typeof MoodEntriesResponse>;

/** True when a mood entry holds nothing: no mood, no energy, no tag and no note (feature spec §25). */
export function isEmptyMood(entry: {
  mood: number | null;
  energy: number | null;
  tags: readonly string[];
  note: string | null;
}): boolean {
  return (
    entry.mood === null && entry.energy === null && entry.tags.length === 0 && !entry.note?.trim()
  );
}

/** `POST /mood-entries` with the client's ID. At least one of mood, energy, tags or note. */
export const CreateMoodEntryRequest = z
  .object({
    id: Id,
    localDate: LocalDate,
    localTime: LocalTime,
    mood: MoodLevel.nullable().default(null),
    energy: MoodLevel.nullable().default(null),
    tags: MoodTags.default([]),
    note: Note.nullable().default(null),
  })
  .strict();
export type CreateMoodEntryRequest = z.infer<typeof CreateMoodEntryRequest>;

/** `PATCH /mood-entries/:id`, naming the version read: what changes. */
export const UpdateMoodEntryRequest = z
  .object({
    version: z.number().int().positive(),
    localDate: LocalDate.optional(),
    localTime: LocalTime.optional(),
    mood: MoodLevel.nullable().optional(),
    energy: MoodLevel.nullable().optional(),
    tags: MoodTags.optional(),
    note: Note.nullable().optional(),
  })
  .strict();
export type UpdateMoodEntryRequest = z.infer<typeof UpdateMoodEntryRequest>;

/** A mindfulness session, as the API gives it. `localTime` is when it started. */
export const MindfulSession = z.object({
  id: Id,
  localDate: LocalDate,
  localTime: LocalTime,
  minutes: z.number(),
  kind: MindfulKind,
  note: z.string().nullable(),
  version: z.number().int(),
  createdAt: Timestamp,
  updatedAt: Timestamp,
});
export type MindfulSession = z.infer<typeof MindfulSession>;

export const MindfulSessionResponse = z.object({ session: MindfulSession });
export type MindfulSessionResponse = z.infer<typeof MindfulSessionResponse>;

/** `GET /mindful-sessions`: sessions between two days, the newest first. */
export const MindfulSessionsResponse = z.object({ sessions: z.array(MindfulSession) });
export type MindfulSessionsResponse = z.infer<typeof MindfulSessionsResponse>;

/** `POST /mindful-sessions` with the client's ID. */
export const CreateMindfulSessionRequest = z
  .object({
    id: Id,
    localDate: LocalDate,
    localTime: LocalTime,
    minutes: MindfulMinutes,
    kind: MindfulKind,
    note: Note.nullable().default(null),
  })
  .strict();
export type CreateMindfulSessionRequest = z.infer<typeof CreateMindfulSessionRequest>;

/** `PATCH /mindful-sessions/:id`, naming the version read. */
export const UpdateMindfulSessionRequest = z
  .object({
    version: z.number().int().positive(),
    localDate: LocalDate.optional(),
    localTime: LocalTime.optional(),
    minutes: MindfulMinutes.optional(),
    kind: MindfulKind.optional(),
    note: Note.nullable().optional(),
  })
  .strict();
export type UpdateMindfulSessionRequest = z.infer<typeof UpdateMindfulSessionRequest>;

const SummaryMinutes = z
  .number()
  .nonnegative()
  .max(SLEEP_SESSION_MAX_HOURS * 60);

/** A sleep session, as the API gives it. `localDate` is the day the member woke. */
export const SleepSession = z.object({
  id: Id,
  localDate: LocalDate,
  startedAt: Timestamp,
  endedAt: Timestamp,
  asleepMinutes: z.number().nullable(),
  awakeMinutes: z.number().nullable(),
  lightMinutes: z.number().nullable(),
  deepMinutes: z.number().nullable(),
  remMinutes: z.number().nullable(),
  stages: z.array(SleepStageSpan).nullable(),
  note: z.string().nullable(),
  version: z.number().int(),
  createdAt: Timestamp,
  updatedAt: Timestamp,
});
export type SleepSession = z.infer<typeof SleepSession>;

export const SleepSessionResponse = z.object({ session: SleepSession });
export type SleepSessionResponse = z.infer<typeof SleepSessionResponse>;

/** `GET /sleep-sessions`: sessions that ended between two days, the newest first. */
export const SleepSessionsResponse = z.object({ sessions: z.array(SleepSession) });
export type SleepSessionsResponse = z.infer<typeof SleepSessionsResponse>;

/**
 * `POST /sleep-sessions` with the client's ID. A member types the bedtime and
 * the wake time; the summaries and stages are what an import brings, taken
 * here so that the importer (T2.14) and the API hold the same rules.
 */
export const CreateSleepSessionRequest = z
  .object({
    id: Id,
    localDate: LocalDate,
    startedAt: Timestamp,
    endedAt: Timestamp,
    asleepMinutes: SummaryMinutes.nullable().default(null),
    awakeMinutes: SummaryMinutes.nullable().default(null),
    lightMinutes: SummaryMinutes.nullable().default(null),
    deepMinutes: SummaryMinutes.nullable().default(null),
    remMinutes: SummaryMinutes.nullable().default(null),
    stages: SleepStages.nullable().default(null),
    note: Note.nullable().default(null),
  })
  .strict();
export type CreateSleepSessionRequest = z.infer<typeof CreateSleepSessionRequest>;

/**
 * `PATCH /sleep-sessions/:id`, naming the version read: the times, the day
 * and the note. Changing either time removes the summaries and the stages,
 * which described the night as it was (feature spec §27).
 */
export const UpdateSleepSessionRequest = z
  .object({
    version: z.number().int().positive(),
    localDate: LocalDate.optional(),
    startedAt: Timestamp.optional(),
    endedAt: Timestamp.optional(),
    note: Note.nullable().optional(),
  })
  .strict();
export type UpdateSleepSessionRequest = z.infer<typeof UpdateSleepSessionRequest>;
