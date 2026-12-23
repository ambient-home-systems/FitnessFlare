import { env } from "cloudflare:workers";
import { buildTrack, newId, type RawPoint, trackJson, writeGpx } from "@fitnessflare/schema";
import { FitBaseType as B, FitEncoder } from "fit-file-parser";

// Invented activities for the tests of T3.17: a run as a reader's points,
// written as a GPX file by the shared package's writer and as a FIT file by
// the parser's own encoder, so both readers are given the same run. No real
// recording, and no real place: a line north from an invented start.

export const RUN_START = "2026-11-03T07:00:00.000Z";

/** Points a second, at 3 m a second north, climbing a metre every 20 seconds, the heart rate rising. */
export function inventedRun(seconds = 600, start = RUN_START): RawPoint[] {
  const t0 = Date.parse(start);
  const points: RawPoint[] = [];
  for (let s = 0; s <= seconds; s += 1) {
    points.push({
      t: t0 + s * 1000,
      // 3 m is 0.000027 of a degree of latitude, to the hundred-thousandth a track keeps.
      lat: Math.round((51 + s * 0.000027) * 1e5) / 1e5,
      lon: 0.5,
      ele: 20 + Math.floor(s / 20),
      hr: 120 + Math.min(60, Math.floor(s / 10)),
    });
  }
  return points;
}

/** A run as a GPX file. */
export function gpxOf(points: RawPoint[], name = "Invented run", sport = "run" as const): string {
  const built = buildTrack(points, Date.now());
  if (!built.ok) throw new Error("Not a run");
  return writeGpx(built.track, { name, sport });
}

const semicircles = (degrees: number) => Math.round((degrees * 2 ** 31) / 180);
const fitTime = (ms: number) => FitEncoder.toFitTimestamp(new Date(ms));

export type FitOptions = {
  /** FIT's file type: 4 is an activity, 6 a course. */
  fileType?: number;
  /** FIT's sport: 1 is running, 2 cycling. */
  sport?: number;
  /** What the session says of itself, as FIT stores it (seconds, metres, kcal). */
  session?: { timerS?: number; elapsedS?: number; distanceM?: number; kcal?: number };
  /** Seconds from the start at which the device marked a lap. */
  laps?: number[];
  /** Seconds from the start at which the timer was stopped, and started again. */
  pause?: { stop: number; start: number };
};

/** A run as a FIT activity file, written by the parser's own encoder. */
export function fitOf(points: RawPoint[], options: FitOptions = {}): Uint8Array {
  const e = new FitEncoder();
  const first = points[0]?.t ?? Date.parse(RUN_START);
  const last = points[points.length - 1]?.t ?? first;
  e.writeMessage(0, [
    { number: 0, size: 1, baseType: B.Enum, value: options.fileType ?? 4 },
    { number: 4, size: 4, baseType: B.Uint32, value: fitTime(first) },
  ]);
  const event = (ms: number, type: number) =>
    e.writeMessage(
      21,
      [
        { number: 253, size: 4, baseType: B.Uint32, value: fitTime(ms) },
        { number: 0, size: 1, baseType: B.Enum, value: 0 },
        { number: 1, size: 1, baseType: B.Enum, value: type },
      ],
      4,
    );
  event(first, 0);
  for (const point of points) {
    if (options.pause && point.t === first + options.pause.start * 1000) event(point.t, 0);
    e.writeMessage(
      20,
      [
        { number: 253, size: 4, baseType: B.Uint32, value: fitTime(point.t) },
        { number: 0, size: 4, baseType: B.Sint32, value: semicircles(point.lat ?? 0) },
        { number: 1, size: 4, baseType: B.Sint32, value: semicircles(point.lon ?? 0) },
        { number: 2, size: 2, baseType: B.Uint16, value: Math.round(((point.ele ?? 0) + 500) * 5) },
        { number: 3, size: 1, baseType: B.Uint8, value: point.hr ?? 0xff },
      ],
      1,
    );
    if (options.pause && point.t === first + options.pause.stop * 1000) event(point.t, 4);
  }
  for (const at of options.laps ?? []) {
    e.writeMessage(
      19,
      [
        { number: 253, size: 4, baseType: B.Uint32, value: fitTime(last) },
        { number: 2, size: 4, baseType: B.Uint32, value: fitTime(first + at * 1000) },
      ],
      2,
    );
  }
  const session = options.session ?? {};
  e.writeMessage(
    18,
    [
      { number: 253, size: 4, baseType: B.Uint32, value: fitTime(last) },
      { number: 2, size: 4, baseType: B.Uint32, value: fitTime(first) },
      { number: 5, size: 1, baseType: B.Enum, value: options.sport ?? 1 },
      ...(session.elapsedS === undefined
        ? []
        : [{ number: 7, size: 4, baseType: B.Uint32, value: session.elapsedS * 1000 }]),
      ...(session.timerS === undefined
        ? []
        : [{ number: 8, size: 4, baseType: B.Uint32, value: session.timerS * 1000 }]),
      ...(session.distanceM === undefined
        ? []
        : [{ number: 9, size: 4, baseType: B.Uint32, value: session.distanceM * 100 }]),
      ...(session.kcal === undefined
        ? []
        : [{ number: 11, size: 2, baseType: B.Uint16, value: session.kcal }]),
    ],
    3,
  );
  return e.close();
}

export async function sha256Of(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

async function gzip(text: string): Promise<Uint8Array> {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream("gzip"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

const now = () => new Date().toISOString();

/** A stored asset of the profile's with its object, straight into the database and the bucket. */
async function insertAsset(profileId: string, kind: string, bytes: Uint8Array, type: string) {
  const id = newId();
  await env.DB.prepare(
    `INSERT INTO assets (id, member_id, kind, content_type, bytes, sha256, status, version, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 'stored', 1, ?, ?)`,
  )
    .bind(id, profileId, kind, type, bytes.byteLength, await sha256Of(bytes), now(), now())
    .run();
  await env.BLOBS.put(`assets/${profileId}/${id}`, bytes);
  return id;
}

/** A run's track and its display copy, stored compressed as the job stores them. */
export async function insertTrackAssets(profileId: string, seconds = 120) {
  const built = buildTrack(inventedRun(seconds), Date.now());
  if (!built.ok) throw new Error("Not a run");
  return {
    track: await insertAsset(
      profileId,
      "track",
      await gzip(trackJson(built.track)),
      "application/gzip",
    ),
    display: await insertAsset(
      profileId,
      "track_display",
      await gzip(trackJson(built.display)),
      "application/gzip",
    ),
    built,
  };
}

/** An activity from a file, with its track, straight into the database: as a saved review leaves one. */
export async function insertFileActivity(profileId: string, localDate: string): Promise<string> {
  const { track, display } = await insertTrackAssets(profileId);
  const id = newId();
  await env.DB.prepare(
    `INSERT INTO activities (id, member_id, local_date, started_at, ended_at, sport, name, source,
       file_asset_id, track_asset_id, display_asset_id, file_sha256, has_places, distance_m, moving_s,
       elapsed_s, energy_source, laps, version, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'run', 'Seeded run', 'file', NULL, ?, ?, ?, 1, 360, 120, 120, 'estimate',
       '[]', 1, ?, ?)`,
  )
    .bind(
      id,
      profileId,
      localDate,
      `${localDate}T07:00:00.000Z`,
      `${localDate}T07:02:00.000Z`,
      track,
      display,
      await sha256Of(new TextEncoder().encode(id)),
      now(),
      now(),
    )
    .run();
  return id;
}

/** A file read and waiting for review, with its track's copies: as the job leaves one. */
export async function insertFileReview(profileId: string, localDate: string): Promise<string> {
  const { track, display } = await insertTrackAssets(profileId);
  const file = await insertAsset(
    profileId,
    "activity_file",
    new TextEncoder().encode(gpxOf(inventedRun(120))),
    "application/octet-stream",
  );
  const id = newId();
  const worked = {
    activityId: newId(),
    trackAssetId: track,
    displayAssetId: display,
    hasPlaces: true,
    startedAt: `${localDate}T07:00:00.000Z`,
    endedAt: `${localDate}T07:02:00.000Z`,
    distanceM: 360,
    movingS: 120,
    elapsedS: 120,
    ascentM: null,
    descentM: null,
    avgHr: null,
    maxHr: null,
    avgCadence: null,
    avgPower: null,
    deviceKcal: null,
    laps: [],
    splits: null,
    zoneSeconds: null,
  };
  const review = {
    sport: "run",
    name: "Seeded run",
    localDate,
    startedAt: worked.startedAt,
    endedAt: worked.endedAt,
    distanceM: 360,
    movingS: 120,
    elapsedS: 120,
    ascentM: null,
    descentM: null,
    avgHr: null,
    maxHr: null,
    avgCadence: null,
    avgPower: null,
    deviceKcal: null,
    hasPlaces: true,
    laps: 0,
    dropped: 0,
    cleared: 0,
    thinnedFrom: null,
    several: false,
    shoeId: null,
  };
  await env.DB.prepare(
    `INSERT INTO jobs (id, member_id, kind, status, stage, input, work, result, attempts, version, created_at, updated_at)
     VALUES (?, ?, 'import_activity', 'review', 'read', ?, ?, ?, 1, 1, ?, ?)`,
  )
    .bind(
      id,
      profileId,
      JSON.stringify({
        assetId: file,
        fileName: "seeded.gpx",
        sha256: await sha256Of(new TextEncoder().encode(id)),
        timeZone: "UTC",
      }),
      JSON.stringify({ cursor: null, steps: 1, data: { worked } }),
      JSON.stringify(review),
      now(),
      now(),
    )
    .run();
  return id;
}
