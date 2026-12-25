import {
  type Activity,
  type ActivityEnergyView,
  ActivityWeather,
  activityEnergy,
  type CreateTypedActivityRequest,
  EnergySource,
  type Job,
  type Lap,
  LIMITS,
  type LocalDate,
  type ResolvedZones,
  type SaveActivityFileRequest,
  type ShoeActivity,
  type Splits,
  Sport,
  trainingSettingsOf,
  type UpdateActivityRequest,
  type WeatherPlace,
  type ZoneSeconds,
  zonesOn,
} from "@fitnessflare/schema";
import { type AnyColumn, and, asc, desc, eq, gte, inArray, lt, lte, or, sql } from "drizzle-orm";
import { RowMoved } from "../core/errors";
import {
  activities,
  assets,
  fitnessTests,
  jobs,
  measurements,
  shoes,
  weightEntries,
} from "../core/schema";
import type { Scope, Write } from "../core/scope";
import { getAssetContent, STALE_PENDING_MS, TEMPORARY_ASSET_MS } from "./assets";
import { aheadRefusal, birthDateOn } from "./checkin";
import { testedMaxOn } from "./fitnessTests";
import { closeReview } from "./jobs";
import { getSettings } from "./profile";
import { sessionsOfActivity } from "./programs";
import type { CreateResult, UpdateResult } from "./water";

// Activities (T3.17, Phase 3 plan §9, feature spec sections 62 to 67): a
// run, walk, hike, ride, swim or other on a day, from a file or typed, the
// member's alone. D1 holds the summary; the track, its display copy and the
// file as sent are assets of the member's, under the scope's key rule, and
// go with the activity. An activity from a file is worked out by the
// `import_activity` job (src/jobs/activities.ts) and written here when its
// review is saved; a typed one is written by one request.

type Row = typeof activities.$inferSelect;

/** The moment a typed start may be ahead of the server's clock: a phone's clock is not exact. */
export const CLOCK_SLACK_MS = 5 * 60 * 1000;

const parse = <T>(text: string | null): T | null =>
  text === null ? null : (JSON.parse(text) as T);

function toActivity(row: Row, energy: ActivityEnergyView | null): Activity {
  return {
    id: row.id,
    localDate: row.localDate,
    startedAt: row.startedAt,
    endedAt: row.endedAt,
    sport: Sport.parse(row.sport),
    name: row.name,
    source: row.source === "file" ? "file" : "typed",
    hasTrack: row.trackAssetId !== null,
    hasPlaces: row.hasPlaces,
    distanceM: row.distanceM,
    movingS: row.movingS,
    elapsedS: row.elapsedS,
    ascentM: row.ascentM,
    descentM: row.descentM,
    avgHr: row.avgHr,
    maxHr: row.maxHr,
    avgCadence: row.avgCadence,
    avgPower: row.avgPower,
    energyKcal: row.energyKcal,
    energySource: EnergySource.parse(row.energySource),
    deviceKcal: row.deviceKcal,
    energy,
    laps: JSON.parse(row.laps) as Lap[],
    splits: parse<Splits>(row.splits),
    zoneSeconds: parse<ZoneSeconds>(row.zoneSeconds),
    weather: weatherOf(row.weather),
    shoeId: row.shoeId,
    note: row.note,
    version: row.version,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/** The weather kept with an activity, or null: one that no longer reads is left out, never guessed. */
function weatherOf(text: string | null): ActivityWeather | null {
  const read = ActivityWeather.safeParse(parse<unknown>(text));
  return read.success ? read.data : null;
}

/**
 * A finder of the member's weight on a day, for the estimate (feature spec
 * §73.1): the latest on or before it. Two reads, whatever the days.
 */
export async function weightsFor(scope: Scope, days: readonly string[]) {
  if (days.length === 0) return () => null;
  const sorted = [...days].sort();
  const first = sorted[0] as string;
  const last = sorted[sorted.length - 1] as string;
  const [before, within] = await scope.read([
    scope
      .rows(weightEntries, lt(weightEntries.localDate, first))
      .orderBy(desc(weightEntries.localDate))
      .limit(1),
    scope
      .rows(
        weightEntries,
        and(gte(weightEntries.localDate, first), lte(weightEntries.localDate, last)),
      )
      .orderBy(desc(weightEntries.localDate)),
  ]);
  const rows = [...within, ...before];
  return (day: string): number | null => rows.find((w) => w.localDate <= day)?.weightKg ?? null;
}

/** Rows as the member reads them, each with its energy worked out on its day. */
async function withEnergy(scope: Scope, rows: readonly Row[]): Promise<Activity[]> {
  const weightOn = await weightsFor(
    scope,
    rows.map((r) => r.localDate),
  );
  return rows.map((row) =>
    toActivity(
      row,
      activityEnergy(
        {
          sport: Sport.parse(row.sport),
          movingS: row.movingS,
          energyKcal: row.energyKcal,
          energySource: EnergySource.parse(row.energySource),
        },
        weightOn(row.localDate),
      ),
    ),
  );
}

/** The activities of a range of days, both included, the latest started first. */
export async function listActivities(scope: Scope, from: string, to: string): Promise<Activity[]> {
  const rows = await scope
    .rows(activities, gte(activities.localDate, from), lte(activities.localDate, to))
    .orderBy(desc(activities.startedAt), desc(activities.id));
  return await withEnergy(scope, rows);
}

export async function getActivity(scope: Scope, id: string): Promise<Activity | null> {
  const row = await scope.rows(activities, eq(activities.id, id)).get();
  return row ? ((await withEnergy(scope, [row]))[0] ?? null) : null;
}

/** The member's activity read from a file with this SHA-256, if any: the same file twice is one activity. */
export async function activityOfFile(scope: Scope, sha256: string): Promise<string | null> {
  const row = await scope.rows(activities, eq(activities.fileSha256, sha256)).get();
  return row?.id ?? null;
}

/** Why an activity could not be written. */
export type ActivityRefusal =
  | { refused: "day_ahead" }
  /** A start after now. */
  | { refused: "in_future" }
  /** A pair that is not the member's, or retired, which the activity did not already name. */
  | { refused: "no_shoe" }
  /** Typed numbers sent for an activity from a file, whose numbers are the file's. */
  | { refused: "from_file" };

/**
 * Checks a pair named on an activity: the member's own and in use, unless
 * the activity already named it (a pair retired since stays on its runs).
 */
async function shoeRefusal(
  scope: Scope,
  shoeId: string | null,
  kept: string | null,
): Promise<ActivityRefusal | null> {
  if (shoeId === null || shoeId === kept) return null;
  const pair = await scope.rows(shoes, eq(shoes.id, shoeId)).get();
  return pair && pair.retiredOn === null ? null : { refused: "no_shoe" };
}

function timeRefusal(localDate: LocalDate, startedAt: string): ActivityRefusal | null {
  if (aheadRefusal(localDate)) return { refused: "day_ahead" };
  if (Date.parse(startedAt) > Date.now() + CLOCK_SLACK_MS) return { refused: "in_future" };
  return null;
}

const plusSeconds = (moment: string, seconds: number) =>
  new Date(Date.parse(moment) + seconds * 1000).toISOString();

/** A typed activity (feature spec §65), with the client's ID. Its one time is both of its times. */
export async function createTypedActivity(
  scope: Scope,
  input: CreateTypedActivityRequest,
): Promise<CreateResult<Activity> | ActivityRefusal> {
  scope.mustWrite(activities);
  const same = await getActivity(scope, input.id);
  if (same) return { existing: same };
  const refusal =
    timeRefusal(input.localDate, input.startedAt) ?? (await shoeRefusal(scope, input.shoeId, null));
  if (refusal) return refusal;
  const [inserted] = await scope.write([
    scope.insert(activities, {
      id: input.id,
      localDate: input.localDate,
      startedAt: input.startedAt,
      endedAt: plusSeconds(input.startedAt, input.movingS),
      sport: input.sport,
      name: input.name,
      source: "typed",
      fileAssetId: null,
      trackAssetId: null,
      displayAssetId: null,
      fileSha256: null,
      hasPlaces: false,
      distanceM: input.distanceM,
      movingS: input.movingS,
      elapsedS: input.movingS,
      ascentM: input.ascentM,
      descentM: null,
      avgHr: input.avgHr,
      maxHr: null,
      avgCadence: null,
      avgPower: null,
      energyKcal: input.energyKcal,
      energySource: input.energyKcal === null ? "estimate" : "typed",
      deviceKcal: null,
      laps: "[]",
      splits: null,
      zoneSeconds: null,
      weather: null,
      shoeId: input.shoeId,
      testKind: null,
      note: input.note,
      importJobId: null,
    }),
  ]);
  const made = inserted[0];
  if (!made) return { idTaken: true };
  return { created: (await withEnergy(scope, [made]))[0] as Activity };
}

/**
 * Changes an activity at the version read (feature spec §64, "Edit"). What a
 * file said is the file's: a start moved moves its end with it, and its
 * numbers are not edited. Energy left empty goes back to the device's figure,
 * or to the estimate.
 */
export async function updateActivity(
  scope: Scope,
  id: string,
  input: UpdateActivityRequest,
): Promise<UpdateResult<Activity> | ActivityRefusal> {
  scope.mustWrite(activities);
  const row = await scope.rows(activities, eq(activities.id, id)).get();
  if (!row) return null;
  const typedNumbers =
    input.movingS !== undefined ||
    input.distanceM !== undefined ||
    input.avgHr !== undefined ||
    input.ascentM !== undefined;
  if (row.source === "file" && typedNumbers) return { refused: "from_file" };
  const refusal =
    timeRefusal(input.localDate, input.startedAt) ??
    (await shoeRefusal(scope, input.shoeId, row.shoeId));
  if (refusal) return refusal;

  const energy =
    input.energyKcal !== null
      ? { energyKcal: input.energyKcal, energySource: "typed" }
      : row.deviceKcal !== null
        ? { energyKcal: row.deviceKcal, energySource: "device" }
        : { energyKcal: null, energySource: "estimate" };
  const movingS = row.source === "typed" ? (input.movingS ?? row.movingS) : row.movingS;
  const endedAt =
    row.source === "typed"
      ? plusSeconds(input.startedAt, movingS)
      : plusSeconds(input.startedAt, (Date.parse(row.endedAt) - Date.parse(row.startedAt)) / 1000);
  const [updated] = await scope.write([
    scope.update(activities, id, input.version, {
      sport: input.sport,
      localDate: input.localDate,
      startedAt: input.startedAt,
      endedAt,
      name: input.name,
      shoeId: input.shoeId,
      note: input.note,
      ...energy,
      ...(row.source === "typed"
        ? {
            movingS,
            elapsedS: movingS,
            ...(input.distanceM !== undefined ? { distanceM: input.distanceM } : {}),
            ...(input.avgHr !== undefined ? { avgHr: input.avgHr } : {}),
            ...(input.ascentM !== undefined ? { ascentM: input.ascentM } : {}),
          }
        : {}),
    }),
  ]);
  const changed = updated[0];
  if (changed) return { updated: (await withEnergy(scope, [changed]))[0] as Activity };
  const current = await getActivity(scope, id);
  return current ? { stale: current } : null;
}

/** An activity's own files: the file as sent, its track and the track's display copy. */
const assetIdsOf = (row: Row) =>
  [row.fileAssetId, row.trackAssetId, row.displayAssetId].filter((id): id is string => id !== null);

/** Times a delete is tried again when a program it takes a mark from moved on meanwhile. */
const DELETE_TRIES = 3;

/**
 * Deletes an activity and the rows of its files in one batch, and answers
 * the step that removes their objects, for the route to run after answering.
 * The same batch removes the fitness test results made from it and takes its
 * marks off the member's programs, so a session it did is not done any more
 * (T3.18, feature spec §64). Deleting one already gone, or one the scope
 * cannot see, changes nothing.
 */
export async function deleteActivity(scope: Scope, id: string): Promise<() => Promise<void>> {
  scope.mustWrite(activities);
  scope.mustWrite(assets);
  scope.mustWrite(fitnessTests);
  for (let attempt = 1; ; attempt += 1) {
    const row = await scope.rows(activities, eq(activities.id, id)).get();
    if (!row) return async () => {};
    const files = assetIdsOf(row);
    const [results, sessions] = await Promise.all([
      scope.rows(fitnessTests, eq(fitnessTests.activityId, id)),
      sessionsOfActivity(scope, id),
    ]);
    try {
      await scope.write([
        scope.removeMany(
          fitnessTests,
          results.map((r) => r.id),
        ),
        ...sessions,
        scope.remove(activities, id),
        ...files.map((asset) =>
          scope.remove(assets, asset, inArray(assets.kind, ACTIVITY_ASSET_KINDS)),
        ),
      ]);
    } catch (error) {
      // A program was marked meanwhile: read it again and take the mark off what is there.
      if (error instanceof RowMoved && attempt < DELETE_TRIES) continue;
      throw error;
    }
    return async () => {
      for (const asset of files) await scope.removeObject(assets, asset);
    };
  }
}

/** The kinds of asset an activity keeps. */
export const ACTIVITY_ASSET_KINDS = ["activity_file", "track", "track_display"];

/**
 * A track's copy as stored, compressed, for serving: the display copy, or
 * the whole of it. Null when the scope cannot see the activity or it has no
 * track.
 */
export async function getActivityTrack(
  scope: Scope,
  id: string,
  copy: "display" | "full",
  held: Parameters<typeof getAssetContent>[2],
): Promise<Awaited<ReturnType<typeof getAssetContent>>> {
  const row = await scope.rows(activities, eq(activities.id, id)).get();
  const assetId = copy === "display" ? row?.displayAssetId : row?.trackAssetId;
  if (!assetId) return null;
  return await getAssetContent(scope, assetId, held);
}

/** An activity's whole track as stored, compressed, or null: what zones are worked out from again. */
export async function activityTrackBytes(
  scope: Scope,
  id: string,
): Promise<{ row: { id: string; version: number }; gzip: Uint8Array } | null> {
  const row = await scope.rows(activities, eq(activities.id, id)).get();
  if (!row?.trackAssetId) return null;
  const found = await getAssetContent(scope, row.trackAssetId);
  if (found?.body == null) return null;
  return {
    row: { id: row.id, version: row.version },
    gzip: new Uint8Array(await new Response(found.body).arrayBuffer()),
  };
}

/**
 * The display copy of the member's latest activity with places, compressed,
 * or null with none: where a session's forecast is asked for (T3.27,
 * feature spec §75.2). The latest by its start.
 */
export async function latestPlacedTrack(scope: Scope): Promise<Uint8Array | null> {
  const row = await scope
    .rows(activities, eq(activities.hasPlaces, true))
    .orderBy(desc(activities.startedAt), desc(activities.id))
    .get();
  if (!row?.displayAssetId) return null;
  const found = await getAssetContent(scope, row.displayAssetId);
  if (found?.body == null) return null;
  return new Uint8Array(await new Response(found.body).arrayBuffer());
}

/** Whether the member has weather on for themselves: their own switch, on unless changed. */
export async function weatherOnForMember(scope: Scope): Promise<boolean> {
  const { settings } = await getSettings(scope);
  return trainingSettingsOf(settings).weather;
}

/** The write that replaces an activity's time in zones alone, at the version read (feature spec §67.3). */
export function zoneSecondsWrite(
  scope: Scope,
  activity: { id: string; version: number },
  zones: ZoneSeconds | null,
): Write {
  scope.mustWrite(activities);
  return scope.update(activities, activity.id, activity.version, {
    zoneSeconds: zones === null ? null : JSON.stringify(zones),
  });
}

// ---------------------------------------------------------------------------
// A file, read by the job and saved at its review.

/**
 * Stores one of a track's copies, compressed, as an asset of the member's,
 * and answers the write that records its row, for the stage's own batch. The
 * object is put first: if the batch then fails, the object has no row and
 * the daily sweep removes it, and the stage that runs again stores its own.
 */
export async function putTrackCopy(
  scope: Scope,
  id: string,
  kind: "track" | "track_display",
  gzip: Uint8Array,
): Promise<Write> {
  scope.mustWrite(assets);
  const sha256 = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", gzip)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
  await scope.putObject(assets, id, new Blob([gzip]).stream(), { bytes: gzip.byteLength, sha256 });
  return scope.insert(assets, {
    id,
    kind,
    contentType: "application/gzip",
    bytes: gzip.byteLength,
    sha256,
    status: "stored",
  });
}

/** A stored activity file of the member's: its bytes and what they were found to be, or null. */
export async function activityFileContent(
  scope: Scope,
  assetId: string,
): Promise<{ bytes: Uint8Array; contentType: string | null; sha256: string } | null> {
  const found = await getAssetContent(scope, assetId);
  if (found === null || found.body === null) return null;
  const { asset } = found;
  if (asset.kind !== "activity_file" || asset.bytes > LIMITS.activityFileBytes) {
    await found.body.cancel();
    return null;
  }
  return {
    bytes: new Uint8Array(await new Response(found.body).arrayBuffer()),
    contentType: asset.contentType,
    sha256: asset.sha256,
  };
}

/** What the job worked out from a file, kept with it until its review is saved. */
export type FileActivity = {
  activityId: string;
  trackAssetId: string;
  displayAssetId: string;
  hasPlaces: boolean;
  startedAt: string;
  endedAt: string;
  distanceM: number | null;
  movingS: number;
  elapsedS: number;
  ascentM: number | null;
  descentM: number | null;
  avgHr: number | null;
  maxHr: number | null;
  avgCadence: number | null;
  avgPower: number | null;
  deviceKcal: number | null;
  laps: Lap[];
  splits: Splits | null;
  zoneSeconds: ZoneSeconds | null;
  /**
   * Where the track began, rounded to about a kilometre (T3.27): what the
   * weather is asked for, if anything. Absent from a file read before, and
   * null for a track with no places.
   */
  start?: WeatherPlace | null;
};

/**
 * What asks the weather at a file activity's start (T3.27, feature spec
 * §75.2): given the rounded place and the start as saved, the weather then,
 * or null when it is off, not answered or not offered. Called only once the
 * save has nothing left to refuse it, so the service is not asked for an
 * activity that is not written.
 */
export type WeatherAsk = (
  place: WeatherPlace,
  startedAt: string,
) => Promise<ActivityWeather | null>;

/**
 * Saves a file's activity as its review left it (feature spec §63.3), and
 * ends its job, in one batch: a save sent twice, or racing another, writes
 * once (`RowMoved` for the second). Answers the activity made, or what
 * refused it.
 */
export async function saveFileActivity(
  scope: Scope,
  job: Job,
  file: { assetId: string; sha256: string; worked: FileActivity },
  choices: SaveActivityFileRequest,
  askWeather: WeatherAsk | null = null,
): Promise<{ saved: Activity } | ActivityRefusal | { sameFile: string }> {
  scope.mustWrite(activities);
  const { worked } = file;
  const refusal =
    timeRefusal(choices.localDate, choices.startedAt) ??
    (await shoeRefusal(scope, choices.shoeId, null));
  if (refusal) return refusal;
  const already = await activityOfFile(scope, file.sha256);
  if (already !== null) return { sameFile: already };
  // Asked once, here, and kept: never filled in afterwards (spec §75.2).
  const weather =
    askWeather && worked.start ? await askWeather(worked.start, choices.startedAt) : null;

  // A start moved at review moves the end with it: the times are the file's.
  const shift = Date.parse(choices.startedAt) - Date.parse(worked.startedAt);
  const [inserted] = await scope.write([
    scope.insert(
      activities,
      {
        id: worked.activityId,
        localDate: choices.localDate,
        startedAt: choices.startedAt,
        endedAt: new Date(Date.parse(worked.endedAt) + shift).toISOString(),
        sport: choices.sport,
        name: choices.name,
        source: "file",
        fileAssetId: file.assetId,
        trackAssetId: worked.trackAssetId,
        displayAssetId: worked.displayAssetId,
        fileSha256: file.sha256,
        hasPlaces: worked.hasPlaces,
        distanceM: worked.distanceM,
        movingS: worked.movingS,
        elapsedS: worked.elapsedS,
        ascentM: worked.ascentM,
        descentM: worked.descentM,
        avgHr: worked.avgHr,
        maxHr: worked.maxHr,
        avgCadence: worked.avgCadence,
        avgPower: worked.avgPower,
        energyKcal: worked.deviceKcal,
        energySource: worked.deviceKcal === null ? "estimate" : "device",
        deviceKcal: worked.deviceKcal,
        laps: JSON.stringify(worked.laps),
        splits: worked.splits === null ? null : JSON.stringify(worked.splits),
        zoneSeconds: worked.zoneSeconds === null ? null : JSON.stringify(worked.zoneSeconds),
        weather: weather === null ? null : JSON.stringify(ActivityWeather.parse(weather)),
        shoeId: choices.shoeId,
        testKind: null,
        note: choices.note,
        importJobId: null,
      },
      // The same file saved by another review meanwhile: nothing is written.
      { onConflict: "any" },
    ),
    closeReview(scope, job, { activityId: worked.activityId }),
  ]);
  const made = inserted[0];
  if (!made) {
    const other = await activityOfFile(scope, file.sha256);
    return { sameFile: other ?? worked.activityId };
  }
  return { saved: (await withEnergy(scope, [made]))[0] as Activity };
}

// ---------------------------------------------------------------------------
// Zones, as they are on a day (feature spec §67.1).

/**
 * A member's zones on a day, from their settings, their birth date on that
 * day, their latest tested maximum on or before it (a fitness test, T3.18)
 * and their latest resting heart rate from Check-in.
 */
export async function zonesFor(scope: Scope, day: LocalDate): Promise<ResolvedZones> {
  const settings = await getSettings(scope);
  const zones = trainingSettingsOf(settings.settings).zones;
  const [birthDate, testedMax, resting] = await Promise.all([
    birthDateOn(scope, day),
    testedMaxOn(scope, day),
    scope
      .rows(
        measurements,
        eq(measurements.kind, "restingHeartRate"),
        lte(measurements.localDate, day),
      )
      .orderBy(desc(measurements.localDate), desc(measurements.localTime))
      .limit(1),
  ]);
  return zonesOn(zones, day, {
    birthDate,
    testedMax,
    restingFromCheckIn: resting[0]?.value ?? null,
  });
}

/** The usual pair for a sport, in use, or null (feature spec §68). */
export async function usualShoe(scope: Scope, sport: string): Promise<string | null> {
  const pair = await scope.rows(shoes, eq(shoes.usual, sport)).get();
  return pair && pair.retiredOn === null ? pair.id : null;
}

/** A pair's activities, the newest first, a page at a time (feature spec §68). */
export async function shoeActivities(
  scope: Scope,
  shoeId: string,
  before: string | undefined,
): Promise<{ activities: ShoeActivity[]; next: string | null }> {
  const rows = await scope
    .rows(
      activities,
      eq(activities.shoeId, shoeId),
      before === undefined ? undefined : lt(activities.startedAt, before),
    )
    .orderBy(desc(activities.startedAt), asc(activities.id))
    .limit(LIMITS.shoeActivitiesPage + 1);
  const page = rows.slice(0, LIMITS.shoeActivitiesPage);
  return {
    activities: page.map((row) => ({
      id: row.id,
      localDate: row.localDate,
      startedAt: row.startedAt,
      sport: Sport.parse(row.sport),
      name: row.name,
      distanceM: row.distanceM,
      movingS: row.movingS,
    })),
    next:
      rows.length > LIMITS.shoeActivitiesPage ? (page[page.length - 1]?.startedAt ?? null) : null,
  };
}

/**
 * Removes the rows and objects of activity files and track copies that no
 * activity holds: a review given up, or a file that failed. An asset of
 * another kind, or one an activity holds, is left alone.
 */
export async function removeActivityFiles(scope: Scope, ids: readonly string[]): Promise<void> {
  scope.mustWrite(assets);
  for (const id of ids) {
    const [asset, holder] = await scope.read([
      scope.rows(assets, eq(assets.id, id), inArray(assets.kind, ACTIVITY_ASSET_KINDS)).limit(1),
      scope
        .rows(
          activities,
          or(
            eq(activities.fileAssetId, id),
            eq(activities.trackAssetId, id),
            eq(activities.displayAssetId, id),
          ),
        )
        .limit(1),
    ]);
    if (asset.length === 0 || holder.length > 0) continue;
    await scope.write([scope.remove(assets, id, inArray(assets.kind, ACTIVITY_ASSET_KINDS))]);
    await scope.removeObject(assets, id);
  }
}

/** IDs as one bound parameter, expanded with json_each: a list may be long. */
const idsIn = (column: AnyColumn, ids: readonly string[]) =>
  sql`${column} IN (SELECT value FROM json_each(${JSON.stringify(ids)}))`;

/** The files a file's job was given or made: the file as sent, and the track's two copies. */
function filesOfJob(row: { input: string; work: string }): string[] {
  const input = JSON.parse(row.input) as { assetId?: unknown } | null;
  const work = JSON.parse(row.work) as {
    data?: { worked?: { trackAssetId?: unknown; displayAssetId?: unknown } } | null;
  } | null;
  const worked = work?.data?.worked;
  return [input?.assetId, worked?.trackAssetId, worked?.displayAssetId].filter(
    (id): id is string => typeof id === "string",
  );
}

/**
 * The daily sweep of one member's activity files (T3.28, feature spec
 * §63.3), entirely through their own scope: an activity file, track or
 * display copy older than a day that no activity holds and no file still
 * at work holds is removed, row and object. A file is still at work while
 * it is being read or waits for review, and for seven days after it
 * failed, so that "Try again" has it. A review left seven days is cancelled
 * first by `cancelStaleReviews()`, which lets its files go here. The day's
 * grace covers a file sent and not yet given to `POST /activity-files`.
 * Answers how many files went.
 */
export async function sweepActivityFiles(scope: Scope, now: Date): Promise<number> {
  scope.mustWrite(assets);
  const sentBefore = new Date(now.getTime() - STALE_PENDING_MS).toISOString();
  const failedSince = new Date(now.getTime() - TEMPORARY_ASSET_MS).toISOString();
  const [candidates, working] = await scope.read([
    scope
      .rows(assets, inArray(assets.kind, ACTIVITY_ASSET_KINDS), lte(assets.createdAt, sentBefore))
      .orderBy(asc(assets.id)),
    scope.rows(
      jobs,
      eq(jobs.kind, "import_activity"),
      or(
        inArray(jobs.status, ["queued", "running", "review"]),
        and(eq(jobs.status, "failed"), gte(jobs.updatedAt, failedSince)),
      ),
    ),
  ]);
  if (candidates.length === 0) return 0;
  const held = new Set(working.flatMap(filesOfJob));
  const loose = candidates.map((row) => row.id).filter((id) => !held.has(id));

  let removed = 0;
  // A page at a time, so the activities read stay few.
  for (let at = 0; at < loose.length; at += SWEEP_PAGE) {
    const page = loose.slice(at, at + SWEEP_PAGE);
    const holders = await scope.rows(
      activities,
      or(
        idsIn(activities.fileAssetId, page),
        idsIn(activities.trackAssetId, page),
        idsIn(activities.displayAssetId, page),
      ),
    );
    const kept = new Set(holders.flatMap(assetIdsOf));
    for (const id of page) {
      if (kept.has(id)) continue;
      await scope.write([scope.remove(assets, id, inArray(assets.kind, ACTIVITY_ASSET_KINDS))]);
      await scope.removeObject(assets, id);
      removed += 1;
    }
  }
  return removed;
}

/** Files looked at in one read of the activities that may hold them. */
const SWEEP_PAGE = 200;
