import { describe, expect, it } from "vitest";
import { RUN_START, SAMPLE_GPX, steadyRun, walkWithPause } from "./fixtures/activities";
import { readGpx, writeGpx } from "./gpx";
import { LIMITS } from "./primitives";
import { buildTrack, checkPoints, summarize, trackOf } from "./track";

const NOW = Date.parse("2026-12-01T00:00:00Z");

const gpx = (body: string) =>
  `<?xml version="1.0"?><gpx version="1.1" xmlns="http://www.topografix.com/GPX/1/1">${body}</gpx>`;
const point = (lat: number, seconds: number, extra = "") =>
  `<trkpt lat="${lat}" lon="0"><time>${new Date(Date.parse(RUN_START) + seconds * 1000).toISOString()}</time>${extra}</trkpt>`;
const twoPoints = `<trk><trkseg>${point(51, 0)}${point(51.0001, 5)}</trkseg></trk>`;

describe("reading a GPX file", () => {
  it("takes each track's points with their place, elevation, time and extensions", () => {
    const read = readGpx(SAMPLE_GPX);
    expect(read.ok).toBe(true);
    if (!read.ok) return;
    expect(read.points).toHaveLength(7);
    const run = read.points[2];
    expect(run).toMatchObject({ lat: 51.5, lon: -0.12, ele: 10, hr: 140, cad: 85, pow: 210 });
    expect(run?.t).toBe(Date.parse("2026-11-02T07:02:00Z"));
    expect(read.points[3]).toMatchObject({ hr: 142, cad: 86 });
    expect(read.points[3]?.pow).toBeUndefined();
  });

  it("reads several tracks as one, in the order they started, each a new part", () => {
    const read = readGpx(SAMPLE_GPX);
    if (!read.ok) throw new Error("not read");
    expect(read.points.map((p) => p.newSegment)).toEqual([
      true,
      false,
      true,
      false,
      false,
      true,
      false,
    ]);
    const built = buildTrack(read.points, NOW);
    if (!built.ok) throw new Error("not built");
    // The walk, a gap to the run, the run's first segment, its second.
    expect(built.track.segments).toEqual([2, 5]);
  });

  it("names the activity and its sport from its longest track, by time", () => {
    const read = readGpx(SAMPLE_GPX);
    if (!read.ok) throw new Error("not read");
    expect(read.name).toBe("Park & back");
    expect(read.sport).toBe("run");
    expect(read.tracks).toBe(2);
  });

  it("falls back on the file's name, and on other with no type", () => {
    const read = readGpx(gpx(`<metadata><name>Lunch &#x2014; loop</name></metadata>${twoPoints}`));
    expect(read).toMatchObject({ ok: true, name: "Lunch — loop", sport: "other" });
  });

  it("says a file of routes or points with no times is a planned route", () => {
    expect(readGpx(gpx('<rte><rtept lat="51" lon="0"/><rtept lat="52" lon="0"/></rte>'))).toEqual({
      ok: false,
      problem: "route_only",
    });
    expect(
      readGpx(
        gpx('<trk><trkseg><trkpt lat="51" lon="0"/><trkpt lat="52" lon="0"/></trkseg></trk>'),
      ),
    ).toEqual({ ok: false, problem: "route_only" });
  });

  it("says a file with nothing in it has no activity", () => {
    expect(readGpx(gpx(""))).toEqual({ ok: false, problem: "no_activity" });
    expect(readGpx(gpx("<trk><name>Empty</name></trk>"))).toEqual({
      ok: false,
      problem: "no_activity",
    });
  });

  it("leaves a bad number for checking to count, never as a number", () => {
    const read = readGpx(
      gpx(`<trk><trkseg>${point(51, 0, "<ele>high</ele>")}${point(51.0001, 5)}</trkseg></trk>`),
    );
    if (!read.ok) throw new Error("not read");
    expect(read.points[0]?.ele).toBeNaN();
    expect(checkPoints(read.points).cleared).toBe(1);
  });
});

describe("a hostile or damaged file", () => {
  const damaged = { ok: false, problem: "damaged" };

  it("refuses a document type, and so every entity it could declare", () => {
    const laughs = `<?xml version="1.0"?><!DOCTYPE gpx [<!ENTITY a "aaaaaaaaaa"><!ENTITY b "&a;&a;&a;&a;&a;&a;&a;&a;&a;&a;">]><gpx>${twoPoints.replace("<trk>", "<trk><name>&b;</name>")}</gpx>`;
    expect(readGpx(laughs)).toEqual(damaged);
    const outside = `<?xml version="1.0"?><!DOCTYPE gpx [<!ENTITY x SYSTEM "file:///etc/passwd">]><gpx><metadata><name>&x;</name></metadata>${twoPoints}</gpx>`;
    expect(readGpx(outside)).toEqual(damaged);
  });

  it("refuses an entity XML does not define, and a bare ampersand", () => {
    expect(readGpx(gpx(`<metadata><name>&nbsp;</name></metadata>${twoPoints}`))).toEqual(damaged);
    expect(readGpx(gpx(`<metadata><name>Fish & chips</name></metadata>${twoPoints}`))).toEqual(
      damaged,
    );
    expect(readGpx(gpx(`<metadata><name>&#0;</name></metadata>${twoPoints}`))).toEqual(damaged);
  });

  it("refuses elements nested too deep", () => {
    const deep = "<extensions>".repeat(LIMITS.xmlDepth) + "</extensions>".repeat(LIMITS.xmlDepth);
    expect(readGpx(gpx(`${twoPoints}${deep}`))).toEqual(damaged);
    const fine = "<extensions>".repeat(10) + "</extensions>".repeat(10);
    expect(readGpx(gpx(`${twoPoints}${fine}`)).ok).toBe(true);
  });

  it("refuses too many attributes on one element, and an attribute twice", () => {
    const many = Array.from({ length: LIMITS.xmlAttributes + 1 }, (_, i) => `a${i}="1"`).join(" ");
    expect(readGpx(gpx(`<metadata ${many}/>${twoPoints}`))).toEqual(damaged);
    expect(readGpx(gpx(`<metadata a="1" a="2"/>${twoPoints}`))).toEqual(damaged);
  });

  it("refuses text longer than an activity file may be", () => {
    const padding = `<!--${"x".repeat(LIMITS.activityFileBytes)}-->`;
    expect(readGpx(gpx(`${padding}${twoPoints}`))).toEqual(damaged);
  });

  it("refuses a document that is not well formed or not GPX", () => {
    expect(readGpx(gpx(twoPoints).slice(0, -10))).toEqual(damaged);
    expect(readGpx(gpx("<trk></trkseg>"))).toEqual(damaged);
    expect(readGpx(`<kml>${twoPoints}</kml>`)).toEqual(damaged);
    expect(readGpx(`${gpx(twoPoints)}<gpx></gpx>`)).toEqual(damaged);
    expect(readGpx(`text ${gpx(twoPoints)}`)).toEqual(damaged);
    expect(readGpx("")).toEqual(damaged);
    expect(readGpx(gpx('<metadata name="<"/>'))).toEqual(damaged);
  });

  it("reads a byte order mark, comments and instructions as nothing", () => {
    expect(readGpx(`\ufeff<!-- a --><?pi x?>${gpx(twoPoints)}\n`).ok).toBe(true);
  });
});

describe("writing GPX", () => {
  it("reads back equal: the same track from the same points", () => {
    const points = walkWithPause().map((p, i) => ({
      ...p,
      lon: -0.1234567,
      hr: i === 3 ? null : 100 + i,
      cad: 80,
      pow: i % 2 === 0 ? 250 : null,
      ele: i === 5 ? null : 10.26 + i,
    }));
    const first = buildTrack(points, NOW);
    if (!first.ok) throw new Error("not built");
    const text = writeGpx(first.track, { name: 'A "walk" & <talk>', sport: "walk" });
    const read = readGpx(text);
    if (!read.ok) throw new Error(`not read: ${read.problem}`);
    expect(read.name).toBe('A "walk" & <talk>');
    expect(read.sport).toBe("walk");
    const again = buildTrack(read.points, NOW);
    if (!again.ok) throw new Error("not built again");
    expect(again.track).toEqual(first.track);
    expect(again.summary).toEqual(first.summary);
  });

  it("reads back what a file gave", () => {
    const read = readGpx(SAMPLE_GPX);
    if (!read.ok) throw new Error("not read");
    const built = buildTrack(read.points, NOW);
    if (!built.ok) throw new Error("not built");
    const back = readGpx(writeGpx(built.track, { name: "Park", sport: "run" }));
    if (!back.ok) throw new Error("not read back");
    const again = buildTrack(back.points, NOW);
    expect(again.ok && again.track).toEqual(built.track);
  });

  it("writes no point for a track with no places", () => {
    const track = trackOf(checkPoints(steadyRun()).points);
    const text = writeGpx(track, { name: "Treadmill", sport: "run" });
    expect(text).not.toContain("<trkpt");
    expect(readGpx(text)).toEqual({ ok: false, problem: "no_activity" });
    expect(summarize(track).distanceM).toBe(2500);
  });
});
