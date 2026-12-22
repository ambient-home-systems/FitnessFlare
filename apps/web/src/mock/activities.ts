import {
  addDays,
  boundsFromMax,
  buildTrack,
  DEFAULT_ZONE_SETTINGS,
  type Lap,
  type LocalDate,
  lapsOf,
  type RawPoint,
  type Splits,
  type Track,
  type TrackSummary,
  type ZoneSeconds,
  zoneSeconds,
} from "@fitnessflare/schema";
import type {
  ActivitySummary,
  ActivityUnits,
  ActivityView,
  MapFile,
  PendingFile,
  ReviewView,
  ShoeChoice,
  ShoePair,
} from "../pages/training/activities/types";
import type { Target } from "../ui/AppLink";
import { MOCK_NOW, MOCK_TODAY, MOCK_ZONE } from "./workout";

/*
 * T3.21's invented activities for the activity mock screens: Alex's runs,
 * walks, a ride and a swim, in miles. Every place, time and number is made
 * up for these screens. The tracks are drawn from invented shapes around a
 * point in open country chosen for nothing, and run through the shared
 * package's own `buildTrack()`, so the summaries, splits, laps and time in
 * zones are worked out exactly as a file's will be.
 */

export { MOCK_NOW, MOCK_TODAY, MOCK_ZONE };

export const UNITS: ActivityUnits = { distance: "mi", energy: "kcal" };
export const KM_UNITS: ActivityUnits = { distance: "km", energy: "kcal" };

/** Where the invented tracks start: open country, picked for nothing. */
const ORIGIN = { lat: 45.0, lon: -100.0 };
const M_PER_DEG = 111_320;

/** A shape in metres east and north of the origin, for u from 0 to 1. */
type Shape = (u: number) => [number, number];

/** A loop of uneven roundness, closing on its start. */
const loop: Shape = (u) => {
  const a = u * 2 * Math.PI;
  const r = 1 + 0.22 * Math.sin(2 * a) + 0.08 * Math.cos(3 * a);
  return [r * Math.sin(a) * 1.25, r * (1 - Math.cos(a))];
};

/** Out along a bending path, and back on itself. */
const outAndBack: Shape = (u) => {
  const v = u <= 0.5 ? u * 2 : (1 - u) * 2;
  return [v * 1.0 + 0.12 * Math.sin(v * 7), v * 0.55 + 0.08 * Math.sin(v * 11)];
};

/** A wandering line, for a short walk. */
const wander: Shape = (u) => [u + 0.15 * Math.sin(u * 9), 0.4 * Math.sin(u * 3.2)];

/** Each point of a shape scaled so its length is `metres`. */
function walker(shape: Shape, metres: number): (d: number) => [number, number] {
  const n = 2000;
  const raw: [number, number][] = Array.from({ length: n + 1 }, (_, i) => shape(i / n));
  const at: number[] = [0];
  for (let i = 1; i <= n; i += 1) {
    const [a, b] = [raw[i - 1] as [number, number], raw[i] as [number, number]];
    at.push((at[i - 1] ?? 0) + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const scale = metres / (at[n] ?? 1);
  return (d) => {
    const target = d / scale;
    let i = 1;
    while (i < n && (at[i] ?? 0) < target) i += 1;
    const [a, b] = [raw[i - 1] as [number, number], raw[i] as [number, number]];
    const span = (at[i] ?? 0) - (at[i - 1] ?? 0) || 1;
    const f = Math.min(Math.max((target - (at[i - 1] ?? 0)) / span, 0), 1);
    return [(a[0] + (b[0] - a[0]) * f) * scale, (a[1] + (b[1] - a[1]) * f) * scale];
  };
}

type Recording = {
  start: string;
  shape: Shape;
  metres: number;
  seconds: number;
  /** Seconds a point. */
  every?: number;
  ele?: (d: number) => number;
  hr?: (s: number, d: number) => number;
  cad?: number;
  pow?: (s: number) => number;
  /** A pause: from this second, for this long, with no points. */
  pause?: { at: number; for: number };
  places?: boolean;
};

/** A recording's points, as a file's reader would give them. */
function record(r: Recording): RawPoint[] {
  const at = walker(r.shape, r.metres);
  const startMs = Date.parse(r.start);
  const every = r.every ?? 1;
  const points: RawPoint[] = [];
  for (let s = 0; s <= r.seconds; s += every) {
    // A little uneven pace, so splits differ.
    const d = Math.min(r.metres, (r.metres * (s + 18 * Math.sin(s / 140))) / r.seconds);
    const [x, y] = at(Math.max(d, 0));
    const paused = r.pause && s > r.pause.at;
    const moment = startMs + (s + (paused ? (r.pause?.for ?? 0) : 0)) * 1000;
    points.push({
      t: moment,
      ...(r.places === false
        ? {}
        : {
            lat: ORIGIN.lat + y / M_PER_DEG,
            lon: ORIGIN.lon + x / (M_PER_DEG * Math.cos((ORIGIN.lat * Math.PI) / 180)),
          }),
      dist: d,
      ele: r.ele ? r.ele(d) : null,
      hr: r.hr ? r.hr(s, d) : null,
      cad: r.cad ?? null,
      pow: r.pow ? r.pow(s) : null,
      newSegment: r.pause ? s > r.pause.at && s - every <= r.pause.at : false,
    });
  }
  return points;
}

type Built = { track: Track; display: Track; summary: TrackSummary; splits: Splits; laps: Lap[] };

function built(points: RawPoint[], lapsEveryM: number | null = null): Built {
  const result = buildTrack(points, Date.parse(MOCK_NOW));
  if (!result.ok) throw new Error(`An invented track did not build: ${result.problem}`);
  const { track } = result;
  let laps: Lap[] = [];
  if (lapsEveryM !== null && track.dist) {
    const starts: number[] = [];
    let next = lapsEveryM;
    track.dist.forEach((d, i) => {
      const end = track.dist?.at(-1) ?? 0;
      if (d !== null && d >= next && i > 0 && end - d > 100) {
        starts.push(i);
        next += lapsEveryM;
      }
    });
    laps = lapsOf(track, starts);
  }
  return { ...result, laps };
}

/** Two hills along the way: about 142 feet of climb over the run. */
const hills = (d: number) =>
  280 + 11 * Math.sin((d / 5005) * 2 * Math.PI * 2 - 1) + 4 * Math.sin(d / 180);

/** A warm-up, a steady middle, and a harder last mile. */
const runHeart = (s: number) =>
  Math.round(
    118 + Math.min(s / 360, 1) * 30 + (s > 1500 ? (s - 1500) / 30 : 0) + 4 * Math.sin(s / 95),
  );

/** This morning's run: 3.11 miles in 31:04, from 07:02 in New York. */
export const MORNING_RUN = built(
  record({
    start: "2026-11-30T12:02:00Z",
    shape: loop,
    metres: 5005,
    seconds: 1864,
    ele: hills,
    hr: runHeart,
    cad: 168,
  }),
  1000,
);

/** A flat run of the same loop, for the profile with nothing to climb. */
export const FLAT_RUN = built(
  record({
    start: "2026-11-27T12:10:00Z",
    shape: loop,
    metres: 5005,
    seconds: 1890,
    ele: (d) => 281 + 0.6 * Math.sin(d / 90),
    hr: runHeart,
  }),
);

/** A run with a two-minute stop at a crossing, after 1.2 miles. */
export const PAUSED_RUN = built(
  record({
    start: "2026-11-25T22:30:00Z",
    shape: loop,
    metres: 5005,
    seconds: 1900,
    ele: hills,
    hr: runHeart,
    pause: { at: 760, for: 120 },
  }),
);

/** A walk out and back, with no heart rate: 2.40 miles in 48 minutes. */
export const WALK = built(
  record({
    start: "2026-11-28T15:20:00Z",
    shape: outAndBack,
    metres: 3862,
    seconds: 2880,
    every: 2,
    ele: (d) => 290 + 6 * Math.sin(Math.min(d, 3862 - d) / 300),
  }),
);

/** A short walk: 0.62 miles, too short for a mile mark. */
export const SHORT_WALK = built(
  record({
    start: "2026-11-29T21:05:00Z",
    shape: wander,
    metres: 1000,
    seconds: 720,
    every: 2,
    ele: (d) => 284 + d / 200,
  }),
);

/** A ride: 15.53 miles in 58:20, with power. */
export const RIDE = built(
  record({
    start: "2026-11-21T14:00:00Z",
    shape: loop,
    metres: 25_000,
    seconds: 3500,
    every: 2,
    ele: (d) => 300 + 22 * Math.sin(d / 2600) + 6 * Math.sin(d / 400),
    hr: (s) => Math.round(122 + Math.min(s / 600, 1) * 18 + 6 * Math.sin(s / 200)),
    cad: 86,
    pow: (s) => Math.round(165 + 25 * Math.sin(s / 170)),
  }),
);

/** A treadmill run: heart rate and distance, no places. */
export const TREADMILL = built(
  record({
    start: "2026-11-24T23:00:00Z",
    shape: loop,
    metres: 4828,
    seconds: 1980,
    hr: runHeart,
    places: false,
  }),
);

/** The member's zones on 3 November: a share of a maximum of 180. */
export const BOUNDS = boundsFromMax(180);
export const ZONES_DAY: LocalDate = "2026-11-03";

const zonesOf = (b: Built): ZoneSeconds => {
  const zones = zoneSeconds(b.track, BOUNDS, ZONES_DAY);
  if (!zones) throw new Error("An invented track has no heart rate");
  return zones;
};

export const RUN_ZONES = zonesOf(MORNING_RUN);

const ACTIVITY_LINK: Target = { to: "/mock/training/activities/activity" };
const at = (scene: string): Target => ({
  to: "/mock/training/activities/activity",
  search: { scene },
});
const PAIR_LINK: Target = { to: "/mock/training/shoes/pair" };

/** An activity whole, from what its track worked out. */
function fromTrack(
  b: Built,
  fields: Pick<ActivityView, "id" | "name" | "sport" | "date"> & Partial<ActivityView>,
): ActivityView {
  return {
    source: "file",
    startedAt: b.track.start,
    distanceM: b.summary.distanceM,
    movingS: b.summary.movingS,
    elapsedS: b.summary.elapsedS,
    ascentM: b.summary.ascentM,
    descentM: b.summary.descentM,
    avgHr: b.summary.avgHr,
    maxHr: b.summary.maxHr,
    avgCadence: b.summary.avgCadence,
    avgPower: b.summary.avgPower,
    energy: null,
    track: b.track.lat ? { kind: "shown", track: b.display } : null,
    splits: b.splits,
    laps: b.laps,
    zones:
      b.summary.avgHr === null
        ? null
        : { kind: "kept", seconds: zonesOf(b), changed: false, working: false },
    shoes: null,
    weather: null,
    session: null,
    test: null,
    offers: { test: false, session: false },
    note: null,
    ...fields,
  };
}

export const RUN_VIEW = fromTrack(MORNING_RUN, {
  id: "a-run",
  name: "Morning run",
  sport: "run",
  date: MOCK_TODAY,
  energy: { kcal: 412, source: "device" },
  shoes: { name: "Blue trail pair", link: PAIR_LINK },
  note: "Easy first mile, then steady. Cold hands.",
});

export const RIDE_VIEW = fromTrack(RIDE, {
  id: "a-ride",
  name: "Saturday ride",
  sport: "ride",
  date: "2026-11-21",
  energy: { kcal: 655, source: "estimate" },
});

export const WALK_VIEW = fromTrack(WALK, {
  id: "a-walk",
  name: "Afternoon walk",
  sport: "walk",
  date: "2026-11-28",
  energy: { kcal: 168, source: "estimate" },
  shoes: { name: "Grey everyday pair", link: PAIR_LINK },
});

export const TREADMILL_VIEW = fromTrack(TREADMILL, {
  id: "a-treadmill",
  name: "Evening run",
  sport: "run",
  date: "2026-11-24",
  energy: { kcal: 371, source: "device" },
});

/** A pool swim from a file with no places: 1,640 yards in 34:10. */
export const SWIM_VIEW: ActivityView = {
  id: "a-swim",
  name: "Morning swim",
  sport: "swim",
  source: "file",
  date: "2026-11-26",
  startedAt: "2026-11-26T11:30:00Z",
  distanceM: 1500,
  movingS: 2050,
  elapsedS: 2290,
  ascentM: null,
  descentM: null,
  avgHr: null,
  maxHr: null,
  avgCadence: null,
  avgPower: null,
  energy: { kcal: 342, source: "estimate" },
  track: null,
  splits: null,
  laps: [],
  zones: null,
  shoes: null,
  weather: null,
  session: null,
  test: null,
  offers: { test: false, session: false },
  note: null,
};

/** A walk typed by hand: 2.10 miles in 42 minutes, no file. */
export const TYPED_VIEW: ActivityView = {
  ...SWIM_VIEW,
  id: "a-typed",
  name: "Walk with Sam",
  sport: "walk",
  source: "typed",
  date: "2026-11-29",
  startedAt: "2026-11-29T17:15:00Z",
  distanceM: 3380,
  movingS: 2520,
  elapsedS: 2520,
  avgHr: 104,
  energy: { kcal: 151, source: "estimate" },
  shoes: { name: "Grey everyday pair", link: PAIR_LINK },
};

/** A typed walk with no distance: a time alone. */
export const TYPED_NO_DISTANCE: ActivityView = {
  ...TYPED_VIEW,
  id: "a-typed-2",
  name: "Evening walk",
  distanceM: null,
  avgHr: null,
};

// Lists.

const summary = (view: ActivityView, link: Target = ACTIVITY_LINK): ActivitySummary => ({
  id: view.id,
  name: view.name,
  sport: view.sport,
  date: view.date,
  startedAt: view.startedAt,
  distanceM: view.distanceM,
  movingS: view.movingS,
  link,
});

export const SUMMARIES = {
  run: summary(RUN_VIEW),
  walk: summary(WALK_VIEW, at("walk-no-hr")),
  typed: summary(TYPED_VIEW, at("typed")),
  typedNoDistance: summary(TYPED_NO_DISTANCE, at("typed")),
  swim: summary(SWIM_VIEW, at("swim")),
  treadmill: summary(TREADMILL_VIEW, at("no-places")),
  ride: summary(RIDE_VIEW, at("ride")),
};

export const HISTORY_ACTIVITIES: ActivitySummary[] = [
  SUMMARIES.run,
  SUMMARIES.typed,
  SUMMARIES.walk,
  SUMMARIES.swim,
  SUMMARIES.treadmill,
  SUMMARIES.ride,
];

// Files on their way.

const REVIEW_LINK: Target = { to: "/mock/training/activities/review" };

export const FILES: Record<string, PendingFile> = {
  sending: { id: "f-1", name: "2026-11-30-070212.fit", state: "sending", percent: 64 },
  reading: { id: "f-2", name: "Morning_Run.gpx", state: "reading" },
  reading2: { id: "f-3", name: "2026-11-29-171004.fit", state: "reading" },
  ready: { id: "f-4", name: "2026-11-28-152011.fit", state: "ready", link: REVIEW_LINK },
  ready2: { id: "f-5", name: "Lunch_Walk.gpx", state: "ready", link: REVIEW_LINK },
  duplicate: { id: "f-6", name: "2026-11-30-070212.fit", state: "duplicate", link: ACTIVITY_LINK },
  type: { id: "f-7", name: "Morning_Run.tcx", state: "refused", reason: "type" },
  empty: { id: "f-8", name: "export.gpx", state: "refused", reason: "empty" },
  big: { id: "f-9", name: "Long_Ride.fit", state: "refused", reason: "big" },
  room: {
    id: "f-10",
    name: "2026-11-27-061500.fit",
    state: "refused",
    reason: "room",
    roomLeft: 1,
  },
  noActivity: { id: "f-11", name: "Settings.fit", state: "failed", reason: "no_activity" },
  route: { id: "f-12", name: "Lake_loop_route.gpx", state: "failed", reason: "route_only" },
  notRecorded: { id: "f-13", name: "Course.fit", state: "failed", reason: "not_recorded" },
  future: { id: "f-14", name: "2027-01-04-080000.fit", state: "failed", reason: "in_future" },
  damaged: { id: "f-15", name: "Morning_Run (1).fit", state: "failed", reason: "damaged" },
  server: { id: "f-16", name: "2026-11-26-063000.fit", state: "failed", reason: "server" },
};

// Review.

export const REVIEW: ReviewView = {
  fileName: "2026-11-30-070212.fit",
  track: MORNING_RUN.display,
  sport: "run",
  sportUnknown: false,
  distanceM: MORNING_RUN.summary.distanceM,
  movingS: MORNING_RUN.summary.movingS,
  elapsedS: MORNING_RUN.summary.elapsedS,
  ascentM: MORNING_RUN.summary.ascentM,
  avgHr: MORNING_RUN.summary.avgHr,
  maxHr: MORNING_RUN.summary.maxHr,
  deviceKcal: 412,
  name: "Morning run",
  date: MOCK_TODAY,
  startTime: "07:02",
  shoesId: "s-blue",
  note: "",
  leftOut: 0,
  thinnedKeep: null,
  several: false,
  session: null,
};

// Shoes.

const mi = (n: number) => n * 1609.344;

const pair = (fields: Partial<ShoePair> & Pick<ShoePair, "id" | "name">): ShoePair => ({
  distanceM: 0,
  startM: 0,
  targetM: null,
  firstUsed: "2026-06-01",
  usualFor: null,
  retired: null,
  activities: 0,
  link: PAIR_LINK,
  ...fields,
});

export const PAIRS = {
  blue: pair({
    id: "s-blue",
    name: "Blue trail pair",
    distanceM: mi(312.4),
    targetM: mi(500),
    usualFor: "run",
    activities: 41,
    firstUsed: "2026-05-09",
  }),
  grey: pair({
    id: "s-grey",
    name: "Grey everyday pair",
    distanceM: mi(512.3),
    startM: mi(120),
    targetM: mi(500),
    usualFor: "walk",
    activities: 66,
    firstUsed: "2026-02-14",
  }),
  boots: pair({
    id: "s-boots",
    name: "Hiking boots",
    distanceM: mi(48.6),
    usualFor: "hike",
    activities: 7,
    firstUsed: "2026-08-02",
  }),
  old: pair({
    id: "s-old",
    name: "Old road pair",
    distanceM: mi(488.1),
    targetM: mi(450),
    activities: 58,
    firstUsed: "2025-09-20",
    retired: "2026-05-08",
  }),
  older: pair({
    id: "s-older",
    name: "Red racing flats",
    distanceM: mi(205.9),
    activities: 22,
    firstUsed: "2025-04-11",
    retired: "2026-01-03",
  }),
};

export const SHOE_CHOICES: ShoeChoice[] = [
  { id: "s-blue", name: "Blue trail pair", past: null },
  { id: "s-grey", name: "Grey everyday pair", past: "Past its 500.00 mi target by 12.30 mi." },
  { id: "s-boots", name: "Hiking boots", past: null },
];

/** Fifty pairs, at the cap. */
export const FIFTY_PAIRS: ShoePair[] = [
  PAIRS.blue,
  PAIRS.grey,
  PAIRS.boots,
  ...Array.from({ length: 47 }, (_, i) =>
    pair({
      id: `s-${i}`,
      name: `Pair ${i + 1}`,
      distanceM: mi(100 + i * 7),
      activities: 10 + i,
      retired: addDays("2026-01-01", i) as LocalDate,
    }),
  ),
];

// Zones and the map.

export const ZONE_SETTINGS = DEFAULT_ZONE_SETTINGS;

export const MAP_FILE: MapFile = {
  sizeBytes: 1_480_000_000,
  area: "About 380 by 230 miles of open country, with every road",
  bounds: [-104.1, 42.5, -96.4, 45.9],
  credit: "Map data from OpenStreetMap contributors",
};
