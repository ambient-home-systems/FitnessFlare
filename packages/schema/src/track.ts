import { z } from "zod";
import { METRES_PER_MILE } from "./activities";
import { LIMITS } from "./primitives";

/*
 * A recorded track (Phase 3 plan §9.3, feature spec §63 and §66; T3.16):
 * the points a reader takes from a file, how they are checked and thinned,
 * this project's own stored format, and what is worked out from it: the
 * summary, splits a kilometre and a mile, laps, and the climb.
 *
 * A reader (`gpx.ts`, or the Worker's FIT reader in T3.17) gives `RawPoint`s;
 * `buildTrack()` checks them, keeps at most a point a second and
 * `LIMITS.trackPoints` in all, and gives the `Track` to store, its display
 * copy and everything the activity's row holds. The same functions run on
 * the server and the phone, so both read a track alike.
 *
 * Times on a track are whole seconds from its first point. A track holds
 * places as hundred-thousandths of a degree (about a metre), elevation to a
 * tenth of a metre, distance to the metre, and heart rate, cadence and power
 * as whole numbers: `buildTrack()` rounds them so, and the stored copy holds
 * exactly that, so a track read back is equal to the one written.
 *
 * Every number below is a named constant and a Default.
 */

/** A gap between two points longer than this is a pause (feature spec §60.2): its time is not moving time. */
export const PAUSE_GAP_SECONDS = 30;

/**
 * Elevation must change this much from where it last turned before it
 * counts as climb or descent, so a device's noise on the flat adds nothing.
 */
export const CLIMB_THRESHOLD_M = 3;

/** A last split shorter than this is not shown: it is what is left of rounding. */
export const LAST_SPLIT_MIN_M = 10;

/** The mean radius of the Earth, in metres (IUGG), for distances between places. */
export const EARTH_RADIUS_M = 6_371_008.8;

/** What a reader gives for one point, before it is checked. A moment is milliseconds since 1970. */
export type RawPoint = {
  t: number;
  lat?: number | null;
  lon?: number | null;
  /** Elevation, in metres. */
  ele?: number | null;
  /** Distance from the start as the device measured it, in metres. */
  dist?: number | null;
  hr?: number | null;
  cad?: number | null;
  pow?: number | null;
  /** The first point of a new part of the recording: a GPX track segment, a FIT timer started again. */
  newSegment?: boolean;
};

/** The columns a track may hold besides time. */
export const TRACK_COLUMNS = ["lat", "lon", "ele", "dist", "hr", "cad", "pow"] as const;
export type TrackColumn = (typeof TRACK_COLUMNS)[number];

/**
 * A track as the app works with it. Every column has a value a point (null
 * where that point has none), or is null when no point has one.
 */
export type Track = {
  /** The moment of the first point, ISO 8601 UTC. */
  start: string;
  /** Whole seconds from the first point, rising. */
  t: number[];
  /** Indexes of points that begin a new part, after a pause or a new segment; never 0. */
  segments: number[];
} & { [C in TrackColumn]: (number | null)[] | null };

/** What `buildTrack()` worked out for an activity's row (plan §5: `activities`). */
export type TrackSummary = {
  elapsedS: number;
  movingS: number;
  distanceM: number | null;
  ascentM: number | null;
  descentM: number | null;
  avgHr: number | null;
  maxHr: number | null;
  avgCadence: number | null;
  avgPower: number | null;
};

/** One split, or one lap. Its time is moving time. */
export const Split = z
  .object({
    metres: z.number().nonnegative(),
    seconds: z.number().nonnegative(),
    ascentM: z.number().nonnegative().nullable(),
    descentM: z.number().nonnegative().nullable(),
    avgHr: z.number().nullable(),
  })
  .strict();
export type Split = z.infer<typeof Split>;

/** Splits a kilometre and a mile, both worked out when the file is read (feature spec §60.3). */
export const Splits = z.object({ km: z.array(Split), mi: z.array(Split) }).strict();
export type Splits = z.infer<typeof Splits>;

/** A lap as the device marked it: when it began, from the start, and what it holds. */
export const Lap = Split.extend({
  startS: z.number().nonnegative(),
  elapsedS: z.number().nonnegative(),
  /** Null for a lap of a track with no distance. */
  metres: z.number().nonnegative().nullable(),
}).strict();
export type Lap = z.infer<typeof Lap>;

// ---------------------------------------------------------------------------
// Checking points.

const inRange = (value: number, range: { min: number; max: number }) =>
  value >= range.min && value <= range.max;

const isNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

/**
 * What checking left out (plan §9.2): `dropped` points whose place or time
 * could not be right (outside the world, or going back in time), and
 * `cleared` points that kept their place and time but lost a heart rate,
 * cadence, power, elevation or distance outside its range. Points within the
 * same second as the one before are let go as thinning, and counted in
 * neither.
 */
export type Checked = { points: RawPoint[]; dropped: number; cleared: number };

/** The points that can be right, in order, at most one a second, each value checked. */
export function checkPoints(points: readonly RawPoint[]): Checked {
  const kept: RawPoint[] = [];
  let dropped = 0;
  let cleared = 0;
  let carrySegment = false;
  let lastDist = 0;
  for (const raw of points) {
    const placeGiven = raw.lat != null || raw.lon != null;
    const placeOk =
      isNumber(raw.lat) && isNumber(raw.lon) && Math.abs(raw.lat) <= 90 && Math.abs(raw.lon) <= 180;
    const previous = kept.at(-1);
    if (!isNumber(raw.t) || (placeGiven && !placeOk) || (previous && raw.t < previous.t)) {
      dropped += 1;
      carrySegment ||= raw.newSegment === true;
      continue;
    }
    const origin = kept[0]?.t ?? raw.t;
    const second = (t: number) => Math.round((t - origin) / 1000);
    if (previous && second(raw.t) === second(previous.t)) {
      carrySegment ||= raw.newSegment === true;
      continue;
    }
    let lost = false;
    const value = (v: number | null | undefined, ok: (n: number) => boolean): number | null => {
      if (v == null) return null;
      if (isNumber(v) && ok(v)) return v;
      lost = true;
      return null;
    };
    const point: RawPoint = {
      t: raw.t,
      lat: placeOk ? (raw.lat as number) : null,
      lon: placeOk ? (raw.lon as number) : null,
      ele: value(raw.ele, (n) => inRange(n, LIMITS.elevationM)),
      dist: value(raw.dist, (n) => n >= 0 && n >= lastDist && n <= LIMITS.activityMetres),
      hr: value(raw.hr, (n) => inRange(n, LIMITS.heartRate)),
      cad: value(raw.cad, (n) => n >= 0 && n <= LIMITS.cadence),
      pow: value(raw.pow, (n) => n >= 0 && n <= LIMITS.powerW),
      newSegment: kept.length > 0 && (raw.newSegment === true || carrySegment),
    };
    if (point.dist != null) lastDist = point.dist;
    if (lost) cleared += 1;
    carrySegment = false;
    kept.push(point);
  }
  return { points: kept, dropped, cleared };
}

// ---------------------------------------------------------------------------
// Building a track.

/** Rounds as the stored format holds: exact multiples, with no float tail (0.1 * 3 is 0.3). */
const quantize = (value: number, decimals: number) => {
  const f = 10 ** decimals;
  return Math.round(value * f) / f;
};

/** The distance between two places on the Earth's mean sphere, in metres (haversine). */
export function distanceBetween(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad;
  const dLon = (lon2 - lon1) * rad;
  const a =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** A column, or null when no point has a value in it. */
function columnOf(values: (number | null)[]): (number | null)[] | null {
  return values.some((v) => v !== null) ? values : null;
}

/**
 * A track from checked points (`checkPoints()`): times in whole seconds from
 * the first, a pause at every new segment and every gap of more than
 * `PAUSE_GAP_SECONDS`, and distance from the device where it gave one (a
 * point it missed takes the one before), otherwise along the places. The
 * points must be at least one.
 */
export function trackOf(points: readonly RawPoint[]): Track {
  const first = points[0];
  if (!first) throw new RangeError("A track needs a point");
  const t = points.map((p) => Math.round((p.t - first.t) / 1000));
  const segments: number[] = [];
  points.forEach((p, i) => {
    const before = t[i - 1];
    const now = t[i] ?? 0;
    if (
      i > 0 &&
      (p.newSegment === true || (before !== undefined && now - before > PAUSE_GAP_SECONDS))
    )
      segments.push(i);
  });
  const lat = points.map((p) => (p.lat == null ? null : quantize(p.lat, 5)));
  const lon = points.map((p) => (p.lon == null ? null : quantize(p.lon, 5)));
  let dist: (number | null)[];
  if (points.some((p) => p.dist != null)) {
    let carry = 0;
    dist = points.map((p) => {
      if (p.dist != null) carry = p.dist;
      return Math.round(carry);
    });
  } else if (lat.some((v) => v !== null)) {
    // Summed along the places as the file gave them: rounded first, a point a
    // second walks a zigzag on the rounding grid and reads about 1% long.
    let total = 0;
    let last: [number, number] | null = null;
    dist = points.map((p) => {
      const la = p.lat ?? null;
      const lo = p.lon ?? null;
      if (la !== null && lo !== null) {
        if (last) total += distanceBetween(last[0], last[1], la, lo);
        last = [la, lo];
      }
      return Math.round(total);
    });
  } else {
    dist = points.map(() => null);
  }
  return {
    start: new Date(first.t).toISOString(),
    t,
    segments,
    lat: columnOf(lat),
    lon: columnOf(lon),
    ele: columnOf(points.map((p) => (p.ele == null ? null : quantize(p.ele, 1)))),
    dist: columnOf(dist),
    hr: columnOf(points.map((p) => (p.hr == null ? null : Math.round(p.hr)))),
    cad: columnOf(points.map((p) => (p.cad == null ? null : Math.round(p.cad)))),
    pow: columnOf(points.map((p) => (p.pow == null ? null : Math.round(p.pow)))),
  };
}

/** How many points a track has. */
export function trackLength(track: Track): number {
  return track.t.length;
}

/**
 * The track kept evenly at no more than `max` points (plan §9.3): the first
 * and the last are always kept, and a point that follows a pause carries it
 * to the next point kept. A track already short enough is the same track.
 */
export function thinTrack(track: Track, max: number): Track {
  const n = track.t.length;
  if (n <= max) return track;
  if (max < 2) throw new RangeError("A thinned track keeps at least two points");
  const keep: number[] = [];
  for (let i = 0; i < max; i += 1) keep.push(Math.round((i * (n - 1)) / (max - 1)));
  const breaks = new Set(track.segments);
  const segments: number[] = [];
  for (let k = 1; k < keep.length; k += 1) {
    const from = (keep[k - 1] ?? 0) + 1;
    const to = keep[k] ?? 0;
    for (let i = from; i <= to; i += 1) {
      if (breaks.has(i)) {
        segments.push(k);
        break;
      }
    }
  }
  const pick = (col: (number | null)[] | null) =>
    col === null ? null : columnOf(keep.map((i) => col[i] ?? null));
  return {
    start: track.start,
    t: keep.map((i) => track.t[i] ?? 0),
    segments,
    lat: pick(track.lat),
    lon: pick(track.lon),
    ele: pick(track.ele),
    dist: pick(track.dist),
    hr: pick(track.hr),
    cad: pick(track.cad),
    pow: pick(track.pow),
  };
}

/** The display copy a phone draws (plan §9.3): the same track, at most `LIMITS.displayPoints`. */
export function displayCopy(track: Track): Track {
  return thinTrack(track, LIMITS.displayPoints);
}

// ---------------------------------------------------------------------------
// What a track comes to.

/**
 * Each moving interval of a track: from a point to the next, unless the next
 * begins a new part. The time after a point is the point's: its heart rate
 * holds until the next point, and a pause holds nothing (feature spec §67.3).
 */
export function* movingIntervals(
  track: Track,
): Generator<{ from: number; to: number; seconds: number }> {
  const breaks = new Set(track.segments);
  for (let i = 0; i + 1 < track.t.length; i += 1) {
    if (breaks.has(i + 1)) continue;
    yield { from: i, to: i + 1, seconds: (track.t[i + 1] ?? 0) - (track.t[i] ?? 0) };
  }
}

/** A column's mean over moving time, each point's value holding until the next; null with none. */
function timeMean(track: Track, col: (number | null)[] | null): number | null {
  if (col === null) return null;
  let sum = 0;
  let weight = 0;
  for (const { from, seconds } of movingIntervals(track)) {
    const v = col[from];
    if (v == null || seconds <= 0) continue;
    sum += v * seconds;
    weight += seconds;
  }
  return weight > 0 ? sum / weight : null;
}

function maxOf(col: (number | null)[] | null): number | null {
  if (col === null) return null;
  let best: number | null = null;
  for (const v of col) if (v !== null && (best === null || v > best)) best = v;
  return best;
}

/**
 * Climb and descent at each point, from the start (`CLIMB_THRESHOLD_M`).
 * Elevation must move the threshold from where it last turned before a new
 * direction counts, so a device's noise on the flat adds nothing; once it
 * counts, the whole move from the turn is credited, and every further step
 * the same way is credited where it happens. Null with no elevation.
 */
export function climbAt(track: Track): { up: number[]; down: number[] } | null {
  const ele = track.ele;
  if (ele === null) return null;
  const up: number[] = [];
  const down: number[] = [];
  let ascent = 0;
  let descent = 0;
  // The last turn (or the first elevation), and which way it is going since: 0 until it is known.
  let extreme: number | null = null;
  let direction = 0;
  for (const v of ele) {
    if (v !== null) {
      if (extreme === null) extreme = v;
      else if (
        direction >= 0 &&
        v > extreme &&
        (direction > 0 || v - extreme >= CLIMB_THRESHOLD_M)
      ) {
        ascent += v - extreme;
        extreme = v;
        direction = 1;
      } else if (
        direction <= 0 &&
        v < extreme &&
        (direction < 0 || extreme - v >= CLIMB_THRESHOLD_M)
      ) {
        descent += extreme - v;
        extreme = v;
        direction = -1;
      } else if (direction > 0 && extreme - v >= CLIMB_THRESHOLD_M) {
        descent += extreme - v;
        extreme = v;
        direction = -1;
      } else if (direction < 0 && v - extreme >= CLIMB_THRESHOLD_M) {
        ascent += v - extreme;
        extreme = v;
        direction = 1;
      }
    }
    up.push(quantize(ascent, 1));
    down.push(quantize(descent, 1));
  }
  return { up, down };
}

/** Moving seconds at each point, from the start. */
export function movingAt(track: Track): number[] {
  const at = track.t.map(() => 0);
  const breaks = new Set(track.segments);
  for (let i = 1; i < track.t.length; i += 1) {
    const step = breaks.has(i) ? 0 : (track.t[i] ?? 0) - (track.t[i - 1] ?? 0);
    at[i] = (at[i - 1] ?? 0) + step;
  }
  return at;
}

/** What an activity's row holds from its track (plan §5, `activities`). */
export function summarize(track: Track): TrackSummary {
  const n = track.t.length;
  const climb = climbAt(track);
  return {
    elapsedS: (track.t[n - 1] ?? 0) - (track.t[0] ?? 0),
    movingS: movingAt(track)[n - 1] ?? 0,
    distanceM: track.dist === null ? null : (track.dist[n - 1] ?? null),
    ascentM: climb ? (climb.up[n - 1] ?? 0) : null,
    descentM: climb ? (climb.down[n - 1] ?? 0) : null,
    avgHr: timeMean(track, track.hr),
    maxHr: maxOf(track.hr),
    avgCadence: timeMean(track, track.cad),
    avgPower: timeMean(track, track.pow),
  };
}

/**
 * Splits of `length` metres along the track's distance (feature spec §64):
 * each with its moving time, climb and descent, and mean heart rate over
 * its moving time. Where a split ends between two points, the moment is
 * worked out along the line between them, and the time and heart rate of
 * that interval are shared by distance. The last split is shorter, and is
 * left out when shorter than `LAST_SPLIT_MIN_M`. A track with no distance
 * has none.
 */
export function splitsOf(track: Track, length: number): Split[] {
  const dist = track.dist;
  if (dist === null || !(length > 0)) return [];
  const moving = movingAt(track);
  const climb = climbAt(track);
  const hr = track.hr;
  const splits: Split[] = [];
  const n = track.t.length;
  const breaks = new Set(track.segments);

  // Running totals at the current split's start.
  let startDist = dist[0] ?? 0;
  let startMoving = 0;
  let startUp = 0;
  let startDown = 0;
  let hrSum = 0;
  let hrWeight = 0;

  const close = (endDist: number, endMoving: number, up: number, down: number) => {
    splits.push({
      metres: endDist - startDist,
      seconds: endMoving - startMoving,
      ascentM: climb ? quantize(up - startUp, 1) : null,
      descentM: climb ? quantize(down - startDown, 1) : null,
      avgHr: hrWeight > 0 ? hrSum / hrWeight : null,
    });
    startDist = endDist;
    startMoving = endMoving;
    startUp = up;
    startDown = down;
    hrSum = 0;
    hrWeight = 0;
  };

  for (let i = 0; i + 1 < n; i += 1) {
    const d0 = dist[i] ?? 0;
    const d1 = dist[i + 1] ?? d0;
    const m0 = moving[i] ?? 0;
    const m1 = moving[i + 1] ?? m0;
    const heart = hr?.[i] ?? null;
    const paused = breaks.has(i + 1);
    let fromMoving = m0;
    // Each split end that falls inside this interval.
    while (d1 > d0 && startDist + length <= d1) {
      const end = startDist + length;
      const share = (end - d0) / (d1 - d0);
      const endMoving = m0 + share * (m1 - m0);
      if (!paused && heart !== null) {
        hrSum += heart * (endMoving - fromMoving);
        hrWeight += endMoving - fromMoving;
      }
      const at = share >= 1 ? i + 1 : i;
      close(end, endMoving, climb?.up[at] ?? 0, climb?.down[at] ?? 0);
      fromMoving = endMoving;
    }
    if (!paused && heart !== null && m1 > fromMoving) {
      hrSum += heart * (m1 - fromMoving);
      hrWeight += m1 - fromMoving;
    }
  }
  const lastDist = dist[n - 1] ?? 0;
  if (lastDist - startDist >= LAST_SPLIT_MIN_M) {
    close(lastDist, moving[n - 1] ?? 0, climb?.up[n - 1] ?? 0, climb?.down[n - 1] ?? 0);
  }
  return splits;
}

/** Both kinds of split. */
export function splitsBoth(track: Track): Splits {
  return { km: splitsOf(track, 1000), mi: splitsOf(track, METRES_PER_MILE) };
}

/** The index of the last point at or before `seconds` from the start. */
function pointAt(track: Track, seconds: number): number {
  let lo = 0;
  let hi = track.t.length - 1;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if ((track.t[mid] ?? 0) <= seconds) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/**
 * Laps from the moments the device marked each one's start, in seconds from
 * the track's start (feature spec §64): each runs to the next lap's start, the
 * last to the end. Kept to `LIMITS.activityLaps`.
 */
export function lapsOf(track: Track, starts: readonly number[]): Lap[] {
  const n = track.t.length;
  const end = track.t[n - 1] ?? 0;
  const sorted = [...new Set(starts.map((s) => Math.max(0, Math.round(s))))]
    .filter((s) => s < end)
    .sort((a, b) => a - b)
    .slice(0, LIMITS.activityLaps);
  if (sorted[0] !== 0) sorted.unshift(0);
  const moving = movingAt(track);
  const climb = climbAt(track);
  const laps: Lap[] = [];
  sorted.slice(0, LIMITS.activityLaps).forEach((startS, k) => {
    const endS = sorted[k + 1] ?? end;
    const a = pointAt(track, startS);
    const b = k + 1 < sorted.length ? pointAt(track, endS) : n - 1;
    let sum = 0;
    let weight = 0;
    for (const { from, seconds } of movingIntervals(track)) {
      if (from < a || from >= b) continue;
      const v = track.hr?.[from] ?? null;
      if (v === null || seconds <= 0) continue;
      sum += v * seconds;
      weight += seconds;
    }
    laps.push({
      startS,
      elapsedS: endS - startS,
      seconds: (moving[b] ?? 0) - (moving[a] ?? 0),
      metres: track.dist ? (track.dist[b] ?? 0) - (track.dist[a] ?? 0) : null,
      ascentM: climb ? quantize((climb.up[b] ?? 0) - (climb.up[a] ?? 0), 1) : null,
      descentM: climb ? quantize((climb.down[b] ?? 0) - (climb.down[a] ?? 0), 1) : null,
      avgHr: weight > 0 ? sum / weight : null,
    });
  });
  return laps;
}

/**
 * The distance the track had reached `seconds` after its start, worked out
 * between the points either side; null when it is shorter than that or has
 * no distance (the 12-minute run, feature spec §69).
 */
export function distanceAtElapsed(track: Track, seconds: number): number | null {
  const dist = track.dist;
  const n = track.t.length;
  if (dist === null || (track.t[n - 1] ?? 0) < seconds) return null;
  const i = pointAt(track, seconds);
  const t0 = track.t[i] ?? 0;
  const d0 = dist[i] ?? 0;
  if (t0 === seconds || i + 1 >= n) return d0;
  const t1 = track.t[i + 1] ?? t0;
  const d1 = dist[i + 1] ?? d0;
  return d0 + ((seconds - t0) / (t1 - t0)) * (d1 - d0);
}

/**
 * The moving time at which the track reached `metres`, worked out between
 * the points either side; null when it never did (the 5 km time, feature
 * spec §69).
 */
export function movingTimeAtDistance(track: Track, metres: number): number | null {
  const dist = track.dist;
  if (dist === null) return null;
  const moving = movingAt(track);
  for (let i = 0; i < dist.length; i += 1) {
    const d1 = dist[i] ?? 0;
    if (d1 < metres) continue;
    if (i === 0) return 0;
    const d0 = dist[i - 1] ?? 0;
    const m0 = moving[i - 1] ?? 0;
    const m1 = moving[i] ?? 0;
    return d1 === d0 ? m1 : m0 + ((metres - d0) / (d1 - d0)) * (m1 - m0);
  }
  return null;
}

// ---------------------------------------------------------------------------
// From a reader's points to what is stored.

export type BuiltTrack = {
  track: Track;
  display: Track;
  summary: TrackSummary;
  splits: Splits;
  /** Points left out, and points that lost a value (`checkPoints()`). */
  dropped: number;
  cleared: number;
  /** How many points the recording had, once checked, when it was thinned to `LIMITS.trackPoints`. */
  thinnedFrom: number | null;
};

/**
 * Everything a file's points give (plan §9.2): checked, at most a point a
 * second, thinned to `LIMITS.trackPoints` when longer (the summary and splits
 * are worked out before thinning, so a long recording loses nothing of them),
 * the display copy, the summary and both kinds of split. Refused when fewer
 * than two points are usable (`no_activity`) or the first starts after now
 * (`in_future`).
 */
export function buildTrack(
  points: readonly RawPoint[],
  nowMs: number,
): ({ ok: true } & BuiltTrack) | { ok: false; problem: "no_activity" | "in_future" } {
  const checked = checkPoints(points);
  const first = checked.points[0];
  if (!first || checked.points.length < 2) return { ok: false, problem: "no_activity" };
  if (first.t > nowMs) return { ok: false, problem: "in_future" };
  const full = trackOf(checked.points);
  const summary = summarize(full);
  const splits = splitsBoth(full);
  const n = full.t.length;
  const track = thinTrack(full, LIMITS.trackPoints);
  return {
    ok: true,
    track,
    display: displayCopy(track),
    summary,
    splits,
    dropped: checked.dropped,
    cleared: checked.cleared,
    thinnedFrom: n > LIMITS.trackPoints ? n : null,
  };
}

// ---------------------------------------------------------------------------
// The stored format (plan §9.3): one JSON object of delta-coded columns,
// versioned in its first field. The Worker stores it gzip-compressed and
// serves it with `Content-Encoding: gzip`; this package, which runs where no
// compression stream is typed, writes and reads the JSON alone.

export const TRACK_FORMAT_VERSION = 1;

/** Each column's step in the stored integers: a place in 1e-5°, elevation in 0.1 m, the rest whole. */
const SCALE: Record<TrackColumn, number> = {
  lat: 1e5,
  lon: 1e5,
  ele: 10,
  dist: 1,
  hr: 1,
  cad: 1,
  pow: 1,
};

/** Integers as their differences: each the change from the last value present; null stays null. */
function deltas(values: readonly (number | null)[], scale: number): (number | null)[] {
  let last = 0;
  return values.map((v) => {
    if (v === null) return null;
    const n = Math.round(v * scale);
    const d = n - last;
    last = n;
    return d;
  });
}

function undeltas(values: readonly (number | null)[], scale: number): (number | null)[] {
  let last = 0;
  return values.map((d) => {
    if (d === null) return null;
    last += d;
    return last / scale;
  });
}

const DeltaColumn = z.array(z.number().int().nullable());

export const StoredTrack = z
  .object({
    v: z.literal(TRACK_FORMAT_VERSION),
    start: z.iso.datetime(),
    t: z.array(z.number().int().nonnegative()).min(1).max(LIMITS.trackPoints),
    seg: z.array(z.number().int().positive()),
    lat: DeltaColumn.optional(),
    lon: DeltaColumn.optional(),
    ele: DeltaColumn.optional(),
    dist: DeltaColumn.optional(),
    hr: DeltaColumn.optional(),
    cad: DeltaColumn.optional(),
    pow: DeltaColumn.optional(),
  })
  .strict()
  .superRefine((stored, ctx) => {
    const n = stored.t.length;
    for (const c of TRACK_COLUMNS) {
      const col = stored[c];
      if (col !== undefined && col.length !== n) {
        ctx.addIssue({ code: "custom", message: "Not as long as the times", path: [c] });
      }
    }
    if (stored.seg.some((i) => i >= n)) {
      ctx.addIssue({ code: "custom", message: "A part past the end", path: ["seg"] });
    }
  });
export type StoredTrack = z.infer<typeof StoredTrack>;

/** A track in its stored form, `v` first. Times are delta-coded too. */
export function encodeTrack(track: Track): StoredTrack {
  const stored: StoredTrack = {
    v: TRACK_FORMAT_VERSION,
    start: track.start,
    t: deltas(track.t, 1) as number[],
    seg: [...track.segments],
  };
  for (const c of TRACK_COLUMNS) {
    const col = track[c];
    if (col !== null) stored[c] = deltas(col, SCALE[c]);
  }
  return stored;
}

/** A stored track read back; throws when it is not one. */
export function decodeTrack(value: unknown): Track {
  const stored = StoredTrack.parse(value);
  let at = 0;
  const t = stored.t.map((d) => {
    at += d;
    return at;
  });
  const track: Track = {
    start: stored.start,
    t,
    segments: [...stored.seg],
    lat: null,
    lon: null,
    ele: null,
    dist: null,
    hr: null,
    cad: null,
    pow: null,
  };
  for (const c of TRACK_COLUMNS) {
    const col = stored[c];
    if (col !== undefined) {
      const decimals = Math.round(Math.log10(SCALE[c]));
      track[c] = undeltas(col, SCALE[c]).map((v) => (v === null ? null : quantize(v, decimals)));
    }
  }
  return track;
}

/** A track as the JSON text stored (before compression). */
export function trackJson(track: Track): string {
  return JSON.stringify(encodeTrack(track));
}

/** Text in `trackJson()`'s form read back. */
export function trackFromJson(text: string): Track {
  return decodeTrack(JSON.parse(text));
}
