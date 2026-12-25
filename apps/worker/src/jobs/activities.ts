import {
  type ActivityFileProblem,
  type ActivityReview,
  buildTrack,
  LIMITS,
  type LocalDate,
  lapsOf,
  localDateIn,
  newId,
  roundPlace,
  type Track,
  trackFromJson,
  trackJson,
  type WeatherPlace,
  wearsShoes,
  zoneSeconds,
} from "@fitnessflare/schema";
import { type DeviceSummary, gunzipText, gzipText, readActivityFile } from "../activityFiles";
import {
  activityFileContent,
  activityTrackBytes,
  type FileActivity,
  putTrackCopy,
  type Scope,
  usualShoe,
  zoneSecondsWrite,
  zonesFor,
} from "../data";
import { type JobHandler, PermanentJobError, stage } from "./runner";

// Activities from files (T3.17, Phase 3 plan §9.2, feature spec §63), run in
// the member's own scope like every job.
//
// `import_activity` has one stage, `read`: the file as sent is read (FIT or
// GPX), checked and built into a track by the shared package; the track and
// its display copy are stored, compressed, as the member's assets in the
// stage's own batch; and the job waits for review with what the file says.
// Saving the review writes the activity (`POST /activity-files/:id/save`),
// and removing it lets the files go. A file that cannot be read fails with
// one of the shared package's reasons, which the app words.
//
// `activity_zones` works an activity's time in zones out again with today's
// zones (feature spec §67.3), from its stored track, which is what it was
// worked out from when it was added, and replaces that alone.

/** What reading a file is made with. */
export type ActivityFileInput = {
  assetId: string;
  fileName: string;
  /** The file's SHA-256, by which the same file sent twice is found. */
  sha256: string;
  /** The member's time zone when it was sent: the day an activity started is worked out in it. */
  timeZone: string;
};

/** What the `read` stage leaves for the review, in its job's `work`. */
export type ActivityFileData = { worked: FileActivity } | null;

/** What a saved file's job holds, in its `result`. */
export type ActivityFileSaved = { activityId: string };

const PROBLEM_WORDS: Record<ActivityFileProblem, string> = {
  no_activity: "The file has no activity this app can read.",
  route_only: "The file is a planned route, not a recorded activity.",
  not_recorded: "The FIT file is not a recorded activity.",
  in_future: "The file starts in the future.",
  damaged: "The file is damaged and could not be read.",
};

const refuse = (problem: ActivityFileProblem) =>
  new PermanentJobError(problem, PROBLEM_WORDS[problem]);

/** A figure the device gave, when it is one that could be right; otherwise null. */
function trusted(value: number | null, min: number, max: number): number | null {
  return value !== null && Number.isFinite(value) && value >= min && value <= max ? value : null;
}

/**
 * The file's own summary where it gives one that could be right, and what
 * the track gives otherwise (feature spec §78: a FIT file's own summary is
 * used as it is). A GPX file gives none.
 */
function summaryOf(built: ReturnType<typeof builtOk>, device: DeviceSummary) {
  const s = built.summary;
  const week = 7 * 24 * 3_600;
  const hr = LIMITS.heartRate;
  return {
    movingS: trusted(device.movingS, 0, week) ?? s.movingS,
    elapsedS: trusted(device.elapsedS, 0, week) ?? s.elapsedS,
    distanceM: trusted(device.distanceM, 0, LIMITS.activityMetres) ?? s.distanceM,
    ascentM: trusted(device.ascentM, 0, LIMITS.climbMetres) ?? s.ascentM,
    descentM: trusted(device.descentM, 0, LIMITS.climbMetres) ?? s.descentM,
    avgHr: trusted(device.avgHr, hr.min, hr.max) ?? s.avgHr,
    maxHr: trusted(device.maxHr, hr.min, hr.max) ?? s.maxHr,
    avgCadence: trusted(device.avgCadence, 0, LIMITS.cadence) ?? s.avgCadence,
    avgPower: trusted(device.avgPower, 0, LIMITS.powerW) ?? s.avgPower,
    deviceKcal: trusted(device.kcal, 0, LIMITS.activityKcal),
  };
}

function builtOk(built: ReturnType<typeof buildTrack>) {
  if (!built.ok) throw refuse(built.problem);
  return built;
}

const hasPlaces = (track: Track) =>
  track.lat?.some((v, i) => v !== null && track.lon?.[i] != null) ?? false;

/**
 * The track's first place, rounded to about a kilometre before it is kept
 * (T3.27, plan §10.2): what the weather is asked for when the review is
 * saved with weather on. Null for a track with no places.
 */
export function startPlaceOf(track: Track): WeatherPlace | null {
  const i = track.lat?.findIndex((v, j) => v !== null && track.lon?.[j] != null) ?? -1;
  if (i < 0) return null;
  return roundPlace(track.lat?.[i] as number, track.lon?.[i] as number);
}

/** The member's local date now: the day "today's zones" are a member's. */
const today = (timeZone: string): LocalDate => localDateIn(timeZone, new Date());

/** A track's time in zones with the member's zones of a day, or null with none set up or no heart rate. */
async function zonesOfTrack(scope: Scope, track: Track, day: LocalDate) {
  const zones = await zonesFor(scope, day);
  return zones.ok ? zoneSeconds(track, zones.bounds, day) : null;
}

/** `import_activity` (plan §9.2). */
export const importActivity: JobHandler = async (job, { scope, input }) => {
  const file = input as ActivityFileInput;
  if (job.stage !== "read") {
    throw new PermanentJobError("unknown_stage", "The job is at a stage it does not have.");
  }
  const content = await activityFileContent(scope, file.assetId);
  if (content === null) {
    throw new PermanentJobError("file_gone", "The file is no longer kept. Choose it again.");
  }
  const read = await readActivityFile(content.bytes, content.contentType);
  if (!read.ok) throw refuse(read.problem);
  const built = builtOk(buildTrack(read.points, Date.now()));
  const { track, display } = built;

  const start = Date.parse(track.start);
  const end = start + (track.t[track.t.length - 1] ?? 0) * 1000;
  const laps =
    read.lapStarts.length >= 2
      ? lapsOf(
          track,
          read.lapStarts.map((t) => (t - start) / 1000),
        )
      : [];
  const summary = summaryOf(built, read.device);
  const localDate = localDateIn(file.timeZone, new Date(start));
  const shoeId = wearsShoes(read.sport) ? await usualShoe(scope, read.sport) : null;

  const trackAssetId = newId();
  const displayAssetId = newId();
  const writes = [
    await putTrackCopy(scope, trackAssetId, "track", await gzipText(trackJson(track))),
    await putTrackCopy(scope, displayAssetId, "track_display", await gzipText(trackJson(display))),
  ];
  const worked: FileActivity = {
    activityId: newId(),
    trackAssetId,
    displayAssetId,
    hasPlaces: hasPlaces(track),
    startedAt: new Date(start).toISOString(),
    endedAt: new Date(end).toISOString(),
    distanceM: summary.distanceM,
    movingS: summary.movingS,
    elapsedS: summary.elapsedS,
    ascentM: summary.ascentM,
    descentM: summary.descentM,
    avgHr: summary.avgHr,
    maxHr: summary.maxHr,
    avgCadence: summary.avgCadence,
    avgPower: summary.avgPower,
    deviceKcal: summary.deviceKcal,
    laps,
    splits: summary.distanceM === null ? null : built.splits,
    zoneSeconds: await zonesOfTrack(scope, track, today(file.timeZone)),
    start: startPlaceOf(track),
  };
  const review: ActivityReview = {
    sport: read.sport,
    name: read.name,
    localDate,
    startedAt: worked.startedAt,
    endedAt: worked.endedAt,
    distanceM: worked.distanceM,
    movingS: worked.movingS,
    elapsedS: worked.elapsedS,
    ascentM: worked.ascentM,
    descentM: worked.descentM,
    avgHr: worked.avgHr,
    maxHr: worked.maxHr,
    avgCadence: worked.avgCadence,
    avgPower: worked.avgPower,
    deviceKcal: worked.deviceKcal,
    hasPlaces: worked.hasPlaces,
    laps: laps.length,
    dropped: built.dropped,
    cleared: built.cleared,
    thinnedFrom: built.thinnedFrom,
    several: read.several,
    shoeId,
  };
  const data: ActivityFileData = { worked };
  return stage.review(review, data, writes);
};

/** What working zones out again is made with: the activity, and the member's day it is asked on. */
export type ActivityZonesInput = { activityId: string; today: LocalDate };

/** What it did, in its job's `result`. */
export type ActivityZonesResult = { activityId: string; changed: boolean };

/** `activity_zones` (feature spec §67.3): one stage, `zones`. */
export const activityZones: JobHandler = async (job, { scope, input }) => {
  const { activityId, today: day } = input as ActivityZonesInput;
  if (job.stage !== "zones") {
    throw new PermanentJobError("unknown_stage", "The job is at a stage it does not have.");
  }
  const stored = await activityTrackBytes(scope, activityId);
  if (stored === null) {
    const result: ActivityZonesResult = { activityId, changed: false };
    return stage.done(result);
  }
  const track = trackFromJson(await gunzipText(stored.gzip));
  const zones = await zonesOfTrack(scope, track, day);
  const result: ActivityZonesResult = { activityId, changed: zones !== null };
  // With no zones set up now, the activity keeps the ones it had.
  return stage.done(result, zones === null ? [] : [zoneSecondsWrite(scope, stored.row, zones)]);
};
