import {
  type ActivityFileProblem,
  longestSport,
  type RawPoint,
  readGpx,
  type Sport,
  sportFromWord,
} from "@fitnessflare/schema";
import FitParser from "fit-file-parser";

// Reading an activity file (Phase 3 plan §9.2, feature spec §63; T3.17): a
// FIT file with `fit-file-parser` (MIT; Garmin's own SDK is not open source,
// plan §2), a GPX file with the shared package's own guarded reader. Each
// gives a reader's points, for the shared `buildTrack()` to check, and what
// else the file says. Nothing here touches the bucket or the database.
//
// The parser holds the whole file, about 13.5 times its size (T3.3), so a
// file is at most `LIMITS.activityFileBytes`, and what it parsed is let go
// before this answers: only the points and a few numbers leave.

/** What a FIT session says of itself, used as it is (feature spec §78). Each is null where it says nothing. */
export type DeviceSummary = {
  movingS: number | null;
  elapsedS: number | null;
  distanceM: number | null;
  ascentM: number | null;
  descentM: number | null;
  avgHr: number | null;
  maxHr: number | null;
  avgCadence: number | null;
  avgPower: number | null;
  kcal: number | null;
};

export const NO_DEVICE_SUMMARY: DeviceSummary = {
  movingS: null,
  elapsedS: null,
  distanceM: null,
  ascentM: null,
  descentM: null,
  avgHr: null,
  maxHr: null,
  avgCadence: null,
  avgPower: null,
  kcal: null,
};

export type FileRead =
  | {
      ok: true;
      format: "fit" | "gpx";
      /** The file's own name for the activity, or null. */
      name: string | null;
      sport: Sport;
      /** Whether the file held several activities, read as one. */
      several: boolean;
      points: RawPoint[];
      /** The moments the device marked a lap's start, in milliseconds since 1970. */
      lapStarts: number[];
      device: DeviceSummary;
    }
  | { ok: false; problem: ActivityFileProblem };

/** The FIT file types that are a recorded activity (FIT's `file` type). Any other is `not_recorded`. */
const RECORDED_FIT_TYPES = new Set(["activity"]);

const FIT_TYPE = "application/vnd.ant.fit";

/** Reads a file as sent: FIT by its first bytes (`sniffContentType()`), otherwise GPX. */
export async function readActivityFile(
  bytes: Uint8Array,
  contentType: string | null,
): Promise<FileRead> {
  if (contentType === FIT_TYPE) return await readFit(bytes);
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: false }).decode(bytes);
  } catch {
    return { ok: false, problem: "damaged" };
  }
  const read = readGpx(text);
  if (!read.ok) return read;
  return {
    ok: true,
    format: "gpx",
    name: read.name,
    sport: read.sport,
    several: read.tracks > 1,
    points: read.points,
    lapStarts: [],
    device: NO_DEVICE_SUMMARY,
  };
}

// ---------------------------------------------------------------------------
// FIT.

type Fields = Record<string, unknown>;

const num = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;

const moment = (value: unknown): number | null => {
  if (value instanceof Date) {
    const t = value.getTime();
    return Number.isFinite(t) ? t : null;
  }
  return null;
};

const text = (value: unknown): string | null =>
  typeof value === "string" && value.trim() !== "" ? value.trim() : null;

async function readFit(bytes: Uint8Array): Promise<FileRead> {
  let parsed: Awaited<ReturnType<FitParser["parseAsync"]>>;
  try {
    // A copy of its own: the parser reads an ArrayBuffer whole.
    const buffer = bytes.slice().buffer;
    // `force` is the library's default: a file whose checksum is wrong is
    // still read as far as it goes. Anything that is not FIT throws.
    parsed = await new FitParser({ force: true, mode: "list" }).parseAsync(buffer);
  } catch {
    return { ok: false, problem: "damaged" };
  }
  return fromParsed(parsed as unknown as ParsedFit);
}

/** The parts of the parser's answer this reads. */
type ParsedFit = {
  file_ids?: Fields[];
  records?: Fields[];
  sessions?: Fields[];
  laps?: Fields[];
  events?: Fields[];
  sports?: Fields[];
};

/** The parsed file's points and summary. Its own function, so the parse is let go when it returns. */
function fromParsed(parsed: ParsedFit): FileRead {
  const type = text(parsed.file_ids?.[0]?.type);
  if (type !== null && !RECORDED_FIT_TYPES.has(type)) return { ok: false, problem: "not_recorded" };

  // A timer started again after it was stopped begins a new part of the recording.
  const restarts: number[] = [];
  let stopped = false;
  for (const event of parsed.events ?? []) {
    if (event.event !== "timer") continue;
    const at = moment(event.timestamp);
    if (event.event_type === "stop" || event.event_type === "stop_all") stopped = true;
    if (event.event_type === "start" && stopped && at !== null) {
      restarts.push(at);
      stopped = false;
    }
  }

  const points: RawPoint[] = [];
  let restart = 0;
  for (const record of parsed.records ?? []) {
    const t = moment(record.timestamp);
    if (t === null) continue;
    let newSegment = false;
    while (restart < restarts.length && (restarts[restart] as number) <= t) {
      newSegment = points.length > 0;
      restart += 1;
    }
    points.push({
      t,
      lat: num(record.position_lat),
      lon: num(record.position_long),
      ele: num(record.enhanced_altitude) ?? num(record.altitude),
      dist: num(record.distance),
      hr: num(record.heart_rate),
      cad: num(record.cadence),
      pow: num(record.power),
      ...(newSegment ? { newSegment: true } : {}),
    });
  }
  if (points.length === 0) return { ok: false, problem: "no_activity" };

  const sessions = parsed.sessions ?? [];
  const sportOf = (session: Fields) =>
    sportFromWord(text(session.sport) ?? text(session.sub_sport));
  const sport =
    sessions.length > 0
      ? longestSport(
          sessions.map((s) => ({
            sport: sportOf(s),
            seconds: num(s.total_timer_time) ?? num(s.total_elapsed_time) ?? 0,
          })),
        )
      : sportFromWord(text(parsed.sports?.[0]?.sport));

  return {
    ok: true,
    format: "fit",
    name: text(parsed.sports?.[0]?.name),
    sport,
    several: sessions.length > 1,
    points,
    lapStarts: (parsed.laps ?? [])
      .map((lap) => moment(lap.start_time))
      .filter((t): t is number => t !== null),
    device: deviceSummary(sessions),
  };
}

/**
 * The file's own summary across its sessions: times, distance, climb and
 * energy added up, heart rate, cadence and power averaged by each session's
 * moving time, the highest heart rate the highest. A figure is taken only
 * when every session gives it, so one session's figure never stands for the
 * whole.
 */
export function deviceSummary(sessions: readonly Fields[]): DeviceSummary {
  if (sessions.length === 0) return NO_DEVICE_SUMMARY;
  const all = (field: string): number[] | null => {
    const values = sessions.map((s) => num(s[field]));
    return values.every((v): v is number => v !== null) ? values : null;
  };
  const sum = (field: string) => all(field)?.reduce((a, b) => a + b, 0) ?? null;
  const weights = all("total_timer_time") ?? all("total_elapsed_time");
  const weighted = (field: string): number | null => {
    const values = all(field);
    if (values === null) return null;
    if (values.length === 1) return values[0] as number;
    if (weights === null) return null;
    const total = weights.reduce((a, b) => a + b, 0);
    if (!(total > 0)) return null;
    return values.reduce((acc, v, i) => acc + v * (weights[i] as number), 0) / total;
  };
  const highest = all("max_heart_rate");
  return {
    movingS: sum("total_timer_time"),
    elapsedS: sum("total_elapsed_time"),
    distanceM: sum("total_distance"),
    ascentM: sum("total_ascent"),
    descentM: sum("total_descent"),
    avgHr: weighted("avg_heart_rate"),
    maxHr: highest === null ? null : Math.max(...highest),
    avgCadence: weighted("avg_cadence"),
    avgPower: weighted("avg_power"),
    kcal: sum("total_calories"),
  };
}

// ---------------------------------------------------------------------------
// A track as stored (plan §9.3): the shared package's JSON, gzip-compressed
// here, since the shared package is typed without the compression streams.

/** Text compressed with gzip. */
export async function gzipText(text: string): Promise<Uint8Array> {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream("gzip"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Bytes compressed with gzip, read back as text. */
export async function gunzipText(bytes: Uint8Array): Promise<string> {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
  return await new Response(stream).text();
}
