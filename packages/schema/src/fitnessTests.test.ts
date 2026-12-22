import { describe, expect, it } from "vitest";
import {
  cooperShown,
  cooperVo2Max,
  resultFromActivity,
  type TestActivity,
  testValueOk,
} from "./fitnessTests";
import { steadyRun } from "./fixtures/activities";
import { checkPoints, type RawPoint, trackOf } from "./track";

const START = Date.parse("2026-11-02T07:00:00Z");
const run = (points: RawPoint[] = steadyRun()): TestActivity => {
  const track = trackOf(checkPoints(points).points);
  return { sport: "run", track, distanceM: 2500, movingS: 2500, maxHr: 160 };
};
/** 6 km at 3 m/s, a point every 10 s. */
const longer = () =>
  run(Array.from({ length: 201 }, (_, i) => ({ t: START + i * 10_000, dist: i * 30, hr: 150 })));

describe("Cooper's 12-minute run", () => {
  it("estimates maximal oxygen uptake: 2,400 m gives 42.4", () => {
    expect(cooperVo2Max(2400)).toBeCloseTo(1895.1 / 44.73, 12);
    expect(Math.round(cooperVo2Max(2400) * 10) / 10).toBe(42.4);
    expect(cooperVo2Max(504.9)).toBe(0);
  });

  it("is shown only for a day on which the member is 18 or over", () => {
    expect(cooperShown("2008-12-23", "2026-12-22")).toBe(false);
    expect(cooperShown("2008-12-22", "2026-12-22")).toBe(true);
    expect(cooperShown(null, "2026-12-22")).toBe(false);
  });

  it("takes the distance the track had reached 12 minutes after its start", () => {
    expect(resultFromActivity("twelve_minute_run", run())).toEqual({ ok: true, value: 720 });
    expect(resultFromActivity("twelve_minute_run", longer())).toEqual({ ok: true, value: 2160 });
  });

  it("needs a track of 12 minutes or more, with distance, from a run, a walk or a hike", () => {
    const short = run(steadyRun().slice(0, 50));
    expect(resultFromActivity("twelve_minute_run", short)).toEqual({ ok: false, why: "too_short" });
    expect(resultFromActivity("twelve_minute_run", { ...run(), track: null })).toEqual({
      ok: false,
      why: "no_distance",
    });
    expect(resultFromActivity("twelve_minute_run", { ...run(), sport: "ride" })).toEqual({
      ok: false,
      why: "sport",
    });
  });
});

describe("the 5 km time", () => {
  it("is the moving time at which the track reached 5 km", () => {
    expect(resultFromActivity("five_km", longer())).toEqual({ ok: true, value: 5000 / 3 });
    expect(resultFromActivity("five_km", run())).toEqual({ ok: false, why: "too_short" });
  });

  it("is a typed activity's time when its distance is 5 km, within 1%", () => {
    const typed = { sport: "run" as const, track: null, movingS: 1700, maxHr: null };
    expect(resultFromActivity("five_km", { ...typed, distanceM: 4989 })).toEqual({
      ok: true,
      value: 1700,
    });
    expect(resultFromActivity("five_km", { ...typed, distanceM: 4900 })).toEqual({
      ok: false,
      why: "too_short",
    });
    expect(resultFromActivity("five_km", { ...typed, distanceM: 10_000 })).toEqual({
      ok: false,
      why: "not_five_km",
    });
    expect(resultFromActivity("five_km", { ...typed, distanceM: null })).toEqual({
      ok: false,
      why: "no_distance",
    });
  });
});

describe("the other tests", () => {
  it("take a maximum heart rate from the activity's highest", () => {
    expect(resultFromActivity("max_heart_rate", run())).toEqual({ ok: true, value: 160 });
    expect(resultFromActivity("max_heart_rate", { ...run(), maxHr: null })).toEqual({
      ok: false,
      why: "no_heart_rate",
    });
  });

  it("take push-ups and a one-rep maximum from no activity", () => {
    expect(resultFromActivity("push_ups", run()).ok).toBe(false);
    expect(resultFromActivity("one_rep_max", run()).ok).toBe(false);
  });

  it("keep each result inside its range", () => {
    expect(testValueOk("twelve_minute_run", 99)).toBe(false);
    expect(testValueOk("twelve_minute_run", 6000)).toBe(true);
    expect(testValueOk("five_km", 599)).toBe(false);
    expect(testValueOk("five_km", 7200)).toBe(true);
    expect(testValueOk("push_ups", 12.5)).toBe(false);
    expect(testValueOk("push_ups", 0)).toBe(true);
    expect(testValueOk("one_rep_max", 0)).toBe(false);
    expect(testValueOk("one_rep_max", 1000)).toBe(true);
    expect(testValueOk("max_heart_rate", 99)).toBe(false);
    expect(testValueOk("max_heart_rate", 250)).toBe(true);
    expect(testValueOk("max_heart_rate", Number.NaN)).toBe(false);
  });
});
