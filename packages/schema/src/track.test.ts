import { describe, expect, it } from "vitest";
import { RUN_START, steadyRun, walkWithPause } from "./fixtures/activities";
import { LIMITS } from "./primitives";
import {
  buildTrack,
  CLIMB_THRESHOLD_M,
  checkPoints,
  climbAt,
  decodeTrack,
  displayCopy,
  distanceAtElapsed,
  distanceBetween,
  EARTH_RADIUS_M,
  encodeTrack,
  lapsOf,
  movingTimeAtDistance,
  type RawPoint,
  splitsOf,
  summarize,
  type Track,
  thinTrack,
  trackFromJson,
  trackJson,
  trackOf,
} from "./track";

const start = Date.parse(RUN_START);
const run = () => trackOf(checkPoints(steadyRun()).points);

describe("checking a file's points", () => {
  it("drops a point outside the world or going back in time, and counts it", () => {
    const points: RawPoint[] = [
      { t: start, lat: 51, lon: 0 },
      { t: start + 1000, lat: 91, lon: 0 },
      { t: start + 2000, lat: 51, lon: 181 },
      { t: start + 3000, lat: 51, lon: 0.0001 },
      { t: start + 2500, lat: 51, lon: 0.0002 },
      { t: Number.NaN, lat: 51, lon: 0.0003 },
      { t: start + 4000, lat: 51, lon: 0.0004 },
    ];
    const checked = checkPoints(points);
    expect(checked.points.map((p) => p.t - start)).toEqual([0, 3000, 4000]);
    expect(checked.dropped).toBe(4);
    expect(checked.cleared).toBe(0);
  });

  it("clears a heart rate, cadence, power or elevation out of its range, keeps the point, and counts it", () => {
    const checked = checkPoints([
      { t: start, hr: 255, cad: 80 },
      { t: start + 1000, hr: 140, cad: 301 },
      { t: start + 2000, hr: 141, pow: 3001 },
      { t: start + 3000, hr: 142, ele: 9001 },
      { t: start + 4000, hr: 19, ele: -10 },
      { t: start + 5000, hr: 143, ele: 20 },
    ]);
    expect(checked.points.map((p) => p.hr)).toEqual([null, 140, 141, 142, null, 143]);
    expect(checked.points.map((p) => p.cad)).toEqual([80, null, null, null, null, null]);
    expect(checked.points[2]?.pow).toBeNull();
    expect(checked.points[3]?.ele).toBeNull();
    expect(checked.points[4]?.ele).toBe(-10);
    expect(checked.dropped).toBe(0);
    expect(checked.cleared).toBe(5);
  });

  it("clears a device's distance that goes backwards", () => {
    const checked = checkPoints([
      { t: start, dist: 0 },
      { t: start + 1000, dist: 10 },
      { t: start + 2000, dist: 5 },
      { t: start + 3000, dist: 20 },
    ]);
    expect(checked.points.map((p) => p.dist)).toEqual([0, 10, null, 20]);
    const track = trackOf(checked.points);
    // A point the device missed takes the distance before it.
    expect(track.dist).toEqual([0, 10, 10, 20]);
  });

  it("keeps at most a point a second, by the second from the first, without counting it as left out", () => {
    const checked = checkPoints([
      { t: start, hr: 100 },
      { t: start + 400, hr: 101 },
      { t: start + 600, hr: 102 },
      { t: start + 1300, hr: 103 },
      { t: start + 2000, hr: 104 },
    ]);
    expect(checked.points.map((p) => p.hr)).toEqual([100, 102, 104]);
    expect(trackOf(checked.points).t).toEqual([0, 1, 2]);
    expect(checked.dropped).toBe(0);
  });

  it("carries a new part from a point let go to the next one kept", () => {
    const checked = checkPoints([
      { t: start },
      { t: start + 1000 },
      { t: start + 1200, newSegment: true },
      { t: start + 2000 },
    ]);
    expect(checked.points.map((p) => p.newSegment)).toEqual([false, false, true]);
    expect(trackOf(checked.points).segments).toEqual([2]);
  });
});

describe("a track worked by hand", () => {
  it("has its time, distance and moving time", () => {
    const summary = summarize(run());
    expect(summary.elapsedS).toBe(2500);
    expect(summary.movingS).toBe(2500);
    expect(summary.distanceM).toBe(2500);
  });

  it("means heart rate, cadence and power over moving time, each point's value holding to the next", () => {
    const summary = summarize(run());
    // 1,000 s at 100, 1,000 at 150, 500 at 160 (the last point's value holds no time).
    expect(summary.avgHr).toBeCloseTo((100 * 1000 + 150 * 1000 + 160 * 500) / 2500, 9);
    expect(summary.maxHr).toBe(160);
    expect(summary.avgCadence).toBe(170);
    expect(summary.avgPower).toBeNull();
  });

  it("climbs and descends 50 m, the threshold crossed once each way", () => {
    const summary = summarize(run());
    expect(summary.ascentM).toBe(50);
    expect(summary.descentM).toBe(50);
  });

  it("adds no climb for noise smaller than the threshold", () => {
    const below = CLIMB_THRESHOLD_M - 0.5;
    const track = trackOf(
      Array.from({ length: 40 }, (_, i) => ({ t: start + i * 1000, ele: i % 2 === 0 ? 0 : below })),
    );
    expect(climbAt(track)?.up.at(-1)).toBe(0);
    expect(climbAt(track)?.down.at(-1)).toBe(0);
  });

  it("splits a kilometre at a time, with each split's time, climb and heart rate", () => {
    expect(splitsOf(run(), 1000)).toEqual([
      { metres: 1000, seconds: 1000, ascentM: 50, descentM: 0, avgHr: 100 },
      { metres: 1000, seconds: 1000, ascentM: 0, descentM: 50, avgHr: 150 },
      { metres: 500, seconds: 500, ascentM: 0, descentM: 0, avgHr: 160 },
    ]);
  });

  it("splits a mile at a time, a split ending between two points worked out along the line", () => {
    const mile = 1609.344;
    const [first, last, more] = splitsOf(run(), mile);
    expect(more).toBeUndefined();
    expect(first?.metres).toBeCloseTo(mile, 9);
    expect(first?.seconds).toBeCloseTo(mile, 9);
    expect(first?.avgHr).toBeCloseTo((100 * 1000 + 150 * (mile - 1000)) / mile, 9);
    expect(last?.metres).toBeCloseTo(2500 - mile, 9);
    expect(last?.avgHr).toBeCloseTo((150 * (2000 - mile) + 160 * 500) / (2500 - mile), 9);
  });

  it("leaves out a last split shorter than 10 m", () => {
    const track = trackOf(
      Array.from({ length: 101 }, (_, i) => ({ t: start + i * 10_000, dist: i * 10.05 })),
    );
    expect(splitsOf(track, 1000).map((s) => s.metres)).toEqual([1000]);
  });

  it("makes laps from the moments the device marked", () => {
    const laps = lapsOf(run(), [600, 1800]);
    expect(laps.map((l) => [l.startS, l.elapsedS, l.seconds, l.metres])).toEqual([
      [0, 600, 600, 600],
      [600, 1200, 1200, 1200],
      [1800, 700, 700, 700],
    ]);
    expect(laps[1]?.avgHr).toBeCloseTo((100 * 400 + 150 * 800) / 1200, 9);
  });

  it("gives the distance at a moment, and the moving time at a distance", () => {
    expect(distanceAtElapsed(run(), 720)).toBe(720);
    expect(distanceAtElapsed(run(), 725)).toBe(725);
    expect(distanceAtElapsed(run(), 2501)).toBeNull();
    expect(movingTimeAtDistance(run(), 2000)).toBe(2000);
    expect(movingTimeAtDistance(run(), 2005)).toBe(2005);
    expect(movingTimeAtDistance(run(), 5000)).toBeNull();
  });
});

describe("a pause", () => {
  const walk = () => trackOf(checkPoints(walkWithPause()).points);

  it("is a gap of more than 30 seconds: its time is not moving time", () => {
    const track = walk();
    expect(track.segments).toEqual([11]);
    const summary = summarize(track);
    expect(summary.elapsedS).toBe(300);
    expect(summary.movingS).toBe(200);
  });

  it("works distance out from the places, at about 100 m a step", () => {
    const summary = summarize(walk());
    const step = distanceBetween(51, 0, 51.0009, 0);
    expect(step).toBeCloseTo(100.08, 1);
    expect(summary.distanceM).toBeCloseTo(21 * step, -1);
    expect(summary.ascentM).toBe(0);
  });

  it("works distance out from the places as given, not as rounded for keeping", () => {
    // A point a second, 2.78 m apart, heading north-east: 5,000 m in 30 minutes.
    // Summed after rounding to five decimals it read 5,052 m (the gate's run).
    const metresPerDegree = (EARTH_RADIUS_M * Math.PI) / 180;
    const points = Array.from({ length: 1801 }, (_, i) => {
      const along = (5000 / 1800) * i;
      return {
        t: start + i * 1000,
        lat: 40.768 + (along * Math.cos(Math.PI / 6)) / metresPerDegree,
        lon:
          -73.9819 +
          (along * Math.sin(Math.PI / 6)) / (metresPerDegree * Math.cos((40.768 * Math.PI) / 180)),
      };
    });
    const summary = summarize(trackOf(checkPoints(points).points));
    expect(Math.abs((summary.distanceM ?? 0) - 5000)).toBeLessThan(5);
  });

  it("holds no heart rate across it", () => {
    const points = walkWithPause().map((p, i) => ({ ...p, hr: i < 11 ? 100 : 200 }));
    const track = trackOf(checkPoints(points).points);
    // 100 s at 100, then 100 s at 200; the 100-second gap counts nowhere.
    expect(summarize(track).avgHr).toBe(150);
  });
});

describe("thinning", () => {
  it("keeps the first and last points and spreads the rest evenly", () => {
    const thinned = thinTrack(run(), 26);
    expect(thinned.t).toHaveLength(26);
    expect(thinned.t[0]).toBe(0);
    expect(thinned.t.at(-1)).toBe(2500);
    expect(thinned.t).toEqual(Array.from({ length: 26 }, (_, i) => i * 100));
  });

  it("carries a pause to the next point kept", () => {
    const walk = trackOf(checkPoints(walkWithPause()).points);
    const thinned = thinTrack(walk, 4);
    // Points 0, 7, 14 and 21 are kept; the pause at 11 goes to 14, the third kept.
    expect(thinned.segments).toEqual([2]);
  });

  it("leaves a short track as it is, and makes the display copy of at most 2,000 points", () => {
    const short = run();
    expect(thinTrack(short, 1000)).toBe(short);
    const long = trackOf(
      Array.from({ length: 5000 }, (_, i) => ({ t: start + i * 1000, dist: i })),
    );
    expect(displayCopy(long).t).toHaveLength(LIMITS.displayPoints);
  });

  it("thins a recording past 100,000 points and says from how many", () => {
    const points = Array.from({ length: LIMITS.trackPoints + 500 }, (_, i) => ({
      t: start + i * 1000,
      dist: i,
    }));
    const built = buildTrack(points, start + 1e10);
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.track.t).toHaveLength(LIMITS.trackPoints);
    expect(built.thinnedFrom).toBe(LIMITS.trackPoints + 500);
    // The summary is the whole recording's.
    expect(built.summary.distanceM).toBe(LIMITS.trackPoints + 499);
  });
});

describe("building from a file's points", () => {
  it("refuses a recording of fewer than two usable points", () => {
    expect(buildTrack([], start)).toEqual({ ok: false, problem: "no_activity" });
    expect(buildTrack([{ t: start }, { t: start, lat: 99, lon: 0 }], start)).toEqual({
      ok: false,
      problem: "no_activity",
    });
  });

  it("refuses a recording that starts after now", () => {
    expect(buildTrack(steadyRun(), start - 1)).toEqual({ ok: false, problem: "in_future" });
    expect(buildTrack(steadyRun(), start).ok).toBe(true);
  });

  it("gives the track, its display copy, the summary, both splits and what was left out", () => {
    const built = buildTrack([...steadyRun(), { t: start + 9e6, lat: 100, lon: 0 }], start + 1e7);
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.summary.distanceM).toBe(2500);
    expect(built.splits.km).toHaveLength(3);
    expect(built.splits.mi).toHaveLength(2);
    expect(built.dropped).toBe(1);
    expect(built.thinnedFrom).toBeNull();
    expect(built.display).toEqual(built.track);
  });
});

describe("the stored format", () => {
  const withPlaces = (): Track =>
    trackOf(
      checkPoints(
        walkWithPause().map((p, i) => ({
          ...p,
          lat: (p.lat ?? 0) + 0.000001234,
          lon: -0.1234567,
          ele: i % 3 === 0 ? null : 10.26 + i,
          hr: i === 4 ? null : 120 + i,
          pow: 200.4,
        })),
      ).points,
    );

  it("rounds a place to 1e-5°, elevation to 0.1 m and the rest to whole numbers, when the track is made", () => {
    const track = withPlaces();
    expect(track.lat?.[1]).toBe(51.0009);
    expect(track.lon?.[0]).toBe(-0.12346);
    expect(track.ele?.[1]).toBe(11.3);
    expect(track.pow?.[0]).toBe(200);
  });

  it("is versioned in its first field and delta-coded", () => {
    const stored = encodeTrack(withPlaces());
    expect(Object.keys(stored)[0]).toBe("v");
    expect(stored.v).toBe(1);
    expect(stored.t.slice(0, 3)).toEqual([0, 10, 10]);
    expect(stored.lat?.slice(1, 3)).toEqual([90, 90]);
    expect(stored.cad).toBeUndefined();
  });

  it("round-trips: a track read back is equal to the one written", () => {
    for (const track of [run(), withPlaces(), trackOf([{ t: start }, { t: start + 1000 }])]) {
      expect(decodeTrack(JSON.parse(JSON.stringify(encodeTrack(track))))).toEqual(track);
      expect(trackFromJson(trackJson(track))).toEqual(track);
    }
  });

  it("refuses what is not a stored track", () => {
    const stored = encodeTrack(run());
    expect(() => decodeTrack({ ...stored, v: 2 })).toThrow();
    expect(() => decodeTrack({ ...stored, hr: [1, 2] })).toThrow();
    expect(() => decodeTrack({ ...stored, seg: [9999] })).toThrow();
    expect(() => decodeTrack({ ...stored, extra: 1 })).toThrow();
  });
});
