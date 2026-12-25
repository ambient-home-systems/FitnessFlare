import { z } from "zod";
import {
  ACTIVITY_FILE_PROBLEMS,
  ActivitySource,
  EnergySource,
  SHOE_SPORTS,
  Sport,
  wearsShoes,
} from "./activities";
import { daysBetween, LocalDate } from "./dates";
import { Id } from "./id";
import { LIMITS, Name, Note, Timestamp } from "./primitives";
import { Lap, Splits } from "./track";
import { ActivityWeather } from "./weather";
import { ZoneSeconds } from "./zones";

/*
 * Activities and shoes on the server (Phase 3 plan §9, feature spec
 * sections 62 to 68; T3.17): what the routes take and answer. What an
 * activity is, its sports and how its numbers are shown are `activities.ts`'s;
 * its track is `track.ts`'s.
 *
 * An activity is written with a connection, as food and Check-in are
 * (feature spec §60.1): one from a file is read by an `import_activity` job
 * and saved at its review; a typed one is made by one request.
 */

// ---------------------------------------------------------------------------
// An activity.

/**
 * An activity's name: what the file or the member called it, or null, when
 * the app names it by the part of the day and the sport ("Morning run",
 * feature spec §63.3). The words are the app's, so the server keeps none.
 */
export const ActivityName = Name.nullable();

const Whole = (min: number, max: number) => z.number().int().min(min).max(max);

/** A moving time typed, in whole seconds (feature spec §60.7). */
export const TypedSeconds = Whole(LIMITS.activitySeconds.min, LIMITS.activitySeconds.max);

/** A distance typed, in metres: more than nothing, at most 1,000 km. */
export const TypedMetres = z.number().positive().max(LIMITS.activityMetres);

/** A heart rate typed, in beats a minute. */
export const TypedHeartRate = Whole(LIMITS.heartRate.min, LIMITS.heartRate.max);

/** A climb typed, in metres. */
export const TypedClimb = z.number().min(0).max(LIMITS.climbMetres);

/** An activity's energy typed, in kilocalories. */
export const TypedKcal = z.number().min(0).max(LIMITS.activityKcal);

/** What an activity's energy comes to and which kind it is, worked out when read (`activityEnergy()`). */
export const ActivityEnergyView = z.object({ kcal: z.number(), source: EnergySource });
export type ActivityEnergyView = z.infer<typeof ActivityEnergyView>;

/**
 * An activity as the member reads it. Pace and speed are worked out by the
 * phone, never stored (feature spec §60.2). `energy` is worked out when read
 * from what is stored and the member's weight on the activity's day, so an
 * estimate follows a change of sport or of weight; `energySource` and
 * `energyKcal` are what is stored, and `deviceKcal` is the file's own figure,
 * kept for "Back to your device's figure".
 */
export const Activity = z.object({
  id: Id,
  localDate: LocalDate,
  startedAt: Timestamp,
  endedAt: Timestamp,
  sport: Sport,
  name: z.string().nullable(),
  source: ActivitySource,
  /** A stored track: its times, and what else the file recorded. */
  hasTrack: z.boolean(),
  /** Whether the track has places, so there is a line to draw (feature spec §64). */
  hasPlaces: z.boolean(),
  distanceM: z.number().nullable(),
  movingS: z.number(),
  elapsedS: z.number(),
  ascentM: z.number().nullable(),
  descentM: z.number().nullable(),
  avgHr: z.number().nullable(),
  maxHr: z.number().nullable(),
  avgCadence: z.number().nullable(),
  avgPower: z.number().nullable(),
  energyKcal: z.number().nullable(),
  energySource: EnergySource,
  deviceKcal: z.number().nullable(),
  energy: ActivityEnergyView.nullable(),
  laps: z.array(Lap),
  /** Null for a typed activity, or a file with no distance. */
  splits: Splits.nullable(),
  /** Null for a typed activity, one with no heart rate, or zones not set up when it was added. */
  zoneSeconds: ZoneSeconds.nullable(),
  /** The weather at its start, asked once when it was added with weather on (feature spec §75.2, T3.27). */
  weather: ActivityWeather.nullable(),
  shoeId: Id.nullable(),
  note: z.string().nullable(),
  version: z.number().int().positive(),
  createdAt: Timestamp,
  updatedAt: Timestamp,
});
export type Activity = z.infer<typeof Activity>;

/**
 * Refuses shoes on a sport that wears none (feature spec §68: a ride, a swim
 * and "other" offer no shoes).
 */
const shoesFitSport = <T extends { sport: Sport; shoeId: string | null }>(body: T) =>
  body.shoeId === null || wearsShoes(body.sport);
const SHOES_FIT = { message: "Only a run, a walk or a hike has shoes", path: ["shoeId"] };

/**
 * `POST /activities`: a typed activity (feature spec §65), with the client's
 * ID. Its one time is both its moving and its elapsed time; it has no track,
 * splits, laps or time in zones. Energy left empty is the estimate.
 */
export const CreateTypedActivityRequest = z
  .object({
    id: Id,
    sport: Sport,
    localDate: LocalDate,
    startedAt: Timestamp,
    movingS: TypedSeconds,
    distanceM: TypedMetres.nullable(),
    name: ActivityName,
    avgHr: TypedHeartRate.nullable(),
    ascentM: TypedClimb.nullable(),
    energyKcal: TypedKcal.nullable(),
    shoeId: Id.nullable(),
    note: Note.nullable(),
  })
  .strict()
  .refine(shoesFitSport, SHOES_FIT);
export type CreateTypedActivityRequest = z.infer<typeof CreateTypedActivityRequest>;

/**
 * `PUT /activities/:id`, at the version read (feature spec §64, "Edit"):
 * the name, sport, day and start time, shoes, note and energy of any
 * activity (`energyKcal` null goes back to the device's figure, or the
 * estimate). What a file said is not edited, so the typed numbers may be
 * sent only for a typed activity; for one each left out is kept.
 */
export const UpdateActivityRequest = z
  .object({
    version: z.number().int().positive(),
    sport: Sport,
    localDate: LocalDate,
    startedAt: Timestamp,
    name: ActivityName,
    shoeId: Id.nullable(),
    note: Note.nullable(),
    energyKcal: TypedKcal.nullable(),
    movingS: TypedSeconds.optional(),
    distanceM: TypedMetres.nullable().optional(),
    avgHr: TypedHeartRate.nullable().optional(),
    ascentM: TypedClimb.nullable().optional(),
  })
  .strict()
  .refine(shoesFitSport, SHOES_FIT);
export type UpdateActivityRequest = z.infer<typeof UpdateActivityRequest>;

/** `GET /activities?from&to`: both days included, at most `LIMITS.workoutRangeDays` of them, as workouts. */
export const ActivitiesQuery = z
  .object({ from: LocalDate, to: LocalDate })
  .strict()
  .refine((range) => range.from <= range.to, { message: "From comes first", path: ["to"] })
  .refine((range) => daysBetween(range.from, range.to) < LIMITS.workoutRangeDays, {
    message: `At most ${LIMITS.workoutRangeDays} days`,
    path: ["to"],
  });
export type ActivitiesQuery = z.infer<typeof ActivitiesQuery>;

/** The activities of a range of days, whole, the latest started first. */
export const ActivitiesResponse = z.object({ activities: z.array(Activity) });
export type ActivitiesResponse = z.infer<typeof ActivitiesResponse>;

export const ActivityResponse = z.object({ activity: Activity });
export type ActivityResponse = z.infer<typeof ActivityResponse>;

/** The two copies of a track a member can ask for (plan §9.3): the display copy, or the whole of it. */
export const TRACK_COPIES = ["display", "full"] as const;
export const TrackCopyQuery = z.object({ copy: z.enum(TRACK_COPIES).default("display") }).strict();
export type TrackCopyQuery = z.infer<typeof TrackCopyQuery>;

/** `POST /activities/:id/zones`: "Work out again with today's zones", a job with the client's ID. */
export const ZonesAgainRequest = z.object({ id: Id }).strict();
export type ZonesAgainRequest = z.infer<typeof ZonesAgainRequest>;

// ---------------------------------------------------------------------------
// A file, read and waiting for review (feature spec §63).

/** A file's name as the phone gave it: shown, never used to find anything. */
export const ActivityFileName = z.string().trim().min(1).max(LIMITS.nameLength);

/** `POST /activity-files`: read a file already uploaded as an asset of kind `activity_file`. */
export const CreateActivityFileRequest = z
  .object({ id: Id, assetId: Id, fileName: ActivityFileName })
  .strict();
export type CreateActivityFileRequest = z.infer<typeof CreateActivityFileRequest>;

/**
 * Where a file stands: being read, read and waiting for review, saved as an
 * activity, failed with a reason, or removed (by the member, or a review
 * left for seven days).
 */
export const ACTIVITY_FILE_STATUSES = [
  "reading",
  "review",
  "saved",
  "failed",
  "cancelled",
] as const;
export const ActivityFileStatus = z.enum(ACTIVITY_FILE_STATUSES);
export type ActivityFileStatus = z.infer<typeof ActivityFileStatus>;

/** Why a file failed: a reason of the file's (feature spec §63.2), or `server`, which "Try again" may mend. */
export const ActivityFileFailure = z.enum([...ACTIVITY_FILE_PROBLEMS, "server"]);
export type ActivityFileFailure = z.infer<typeof ActivityFileFailure>;

/**
 * What a file holds, for its review (feature spec §63.3): what the file
 * says, which is not changed there, and the guesses the member can change.
 */
export const ActivityReview = z.object({
  /** The sport the file's own word names, "other" when it names none. */
  sport: Sport,
  /** The file's own name for it, or null. */
  name: z.string().nullable(),
  /** The day it started in the member's time zone when the file was read. */
  localDate: LocalDate,
  startedAt: Timestamp,
  endedAt: Timestamp,
  distanceM: z.number().nullable(),
  movingS: z.number(),
  elapsedS: z.number(),
  ascentM: z.number().nullable(),
  descentM: z.number().nullable(),
  avgHr: z.number().nullable(),
  maxHr: z.number().nullable(),
  avgCadence: z.number().nullable(),
  avgPower: z.number().nullable(),
  deviceKcal: z.number().nullable(),
  hasPlaces: z.boolean(),
  laps: z.number().int().nonnegative(),
  /** Points left out, and points that lost a value (`checkPoints()`): review says so when there were any. */
  dropped: z.number().int().nonnegative(),
  cleared: z.number().int().nonnegative(),
  /** How many points a long recording had before it was thinned, or null. */
  thinnedFrom: z.number().int().positive().nullable(),
  /** Whether the file held several activities, read as one. */
  several: z.boolean(),
  /** The usual pair for the sport, filled in; null when there is none or the sport wears none. */
  shoeId: Id.nullable(),
});
export type ActivityReview = z.infer<typeof ActivityReview>;

export const ActivityFile = z.object({
  /** The job's ID: the client's, from `CreateActivityFileRequest`. */
  id: Id,
  fileName: z.string(),
  createdAt: Timestamp,
  status: ActivityFileStatus,
  /** Why it failed, when it did. */
  failure: ActivityFileFailure.nullable(),
  /** A review left for seven days, removed (feature spec §63.3). */
  expired: z.boolean(),
  /** The activity it was saved as. */
  activityId: Id.nullable(),
  review: ActivityReview.nullable(),
});
export type ActivityFile = z.infer<typeof ActivityFile>;

/** The member's files not yet done with: being read, waiting for review, or failed and not removed. */
export const ActivityFilesResponse = z.object({ files: z.array(ActivityFile) });
export type ActivityFilesResponse = z.infer<typeof ActivityFilesResponse>;

export const ActivityFileResponse = z.object({ file: ActivityFile });
export type ActivityFileResponse = z.infer<typeof ActivityFileResponse>;

/**
 * The 409 for a file sent again (feature spec §63.2): the activity it is
 * already, or the file waiting for review that it is.
 */
export const SameFileBody = z.object({
  activityId: Id.nullable(),
  fileId: Id.nullable(),
});
export type SameFileBody = z.infer<typeof SameFileBody>;

/**
 * `POST /activity-files/:id/save`: review accepted (feature spec §63.3).
 * What the member can change; the rest is the file's.
 */
export const SaveActivityFileRequest = z
  .object({
    sport: Sport,
    localDate: LocalDate,
    startedAt: Timestamp,
    name: ActivityName,
    shoeId: Id.nullable(),
    note: Note.nullable(),
  })
  .strict()
  .refine(shoesFitSport, SHOES_FIT);
export type SaveActivityFileRequest = z.infer<typeof SaveActivityFileRequest>;

// ---------------------------------------------------------------------------
// Shoes (feature spec §68).

export const ShoeSport = z.enum(SHOE_SPORTS);
export type ShoeSport = z.infer<typeof ShoeSport>;

const ShoeFields = {
  name: Name,
  startedOn: LocalDate,
  retiredOn: LocalDate.nullable(),
  startDistanceM: z.number().min(0).max(LIMITS.shoeMetres),
  targetDistanceM: z.number().positive().max(LIMITS.shoeMetres).nullable(),
  /** The sport it is the usual pair for, filled in on a new activity of that sport. */
  usual: ShoeSport.nullable(),
};

type ShoeBody = { startedOn: string; retiredOn: string | null; usual: ShoeSport | null };
const shoeRules = <S extends z.ZodType<ShoeBody>>(schema: S) =>
  schema
    .refine((s) => s.retiredOn === null || s.retiredOn >= s.startedOn, {
      message: "Retired on or after it was first used",
      path: ["retiredOn"],
    })
    .refine((s) => s.retiredOn === null || s.usual === null, {
      message: "A retired pair is nobody's usual pair",
      path: ["usual"],
    });

export const CreateShoeRequest = shoeRules(z.object({ id: Id, ...ShoeFields }).strict());
export type CreateShoeRequest = z.infer<typeof CreateShoeRequest>;

export const UpdateShoeRequest = shoeRules(
  z.object({ version: z.number().int().positive(), ...ShoeFields }).strict(),
);
export type UpdateShoeRequest = z.infer<typeof UpdateShoeRequest>;

/**
 * A pair as the member reads it: its distance is its start plus that of
 * every activity naming it, worked out when read; `lastUsed` is the start of
 * its latest activity, by which pairs in use are listed.
 */
export const Shoe = z.object({
  id: Id,
  ...ShoeFields,
  distanceM: z.number(),
  activities: z.number().int().nonnegative(),
  lastUsed: Timestamp.nullable(),
  version: z.number().int().positive(),
  createdAt: Timestamp,
  updatedAt: Timestamp,
});
export type Shoe = z.infer<typeof Shoe>;

/** Pairs in use, the most recently used first, then retired ones, the latest retired first. */
export const ShoesResponse = z.object({ shoes: z.array(Shoe) });
export type ShoesResponse = z.infer<typeof ShoesResponse>;

/**
 * One pair. After a save, `movedFrom` names the pair that was the usual one
 * for its sport until this one took it, so the screen can say so.
 */
export const ShoeResponse = z.object({ shoe: Shoe, movedFrom: Id.nullable().default(null) });
export type ShoeResponse = z.infer<typeof ShoeResponse>;

/** `GET /shoes/:id/activities?before=`: a page of the pair's activities, the newest first. */
export const ShoeActivitiesQuery = z.object({ before: Timestamp.optional() }).strict();
export type ShoeActivitiesQuery = z.infer<typeof ShoeActivitiesQuery>;

export const ShoeActivity = Activity.pick({
  id: true,
  localDate: true,
  startedAt: true,
  sport: true,
  name: true,
  distanceM: true,
  movingS: true,
});
export type ShoeActivity = z.infer<typeof ShoeActivity>;

export const ShoeActivitiesResponse = z.object({
  activities: z.array(ShoeActivity),
  /** The `before` of the next page, or null after the last. */
  next: Timestamp.nullable(),
});
export type ShoeActivitiesResponse = z.infer<typeof ShoeActivitiesResponse>;
