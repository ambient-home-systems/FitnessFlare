import { describe, expect, it } from "vitest";
import { steadyRun } from "./fixtures/activities";
import { DEFAULT_SETTINGS, Settings } from "./profile";
import { checkPoints, trackOf } from "./track";
import { defaultTrainingSettings, TrainingSettings } from "./training";
import {
  boundsFromMax,
  boundsFromReserve,
  DEFAULT_ZONE_SETTINGS,
  tanakaMaxHeartRate,
  ZoneBounds,
  ZoneSettings,
  zoneOf,
  zoneRanges,
  zoneSeconds,
  zonesOn,
} from "./zones";

const DAY = "2026-12-22";

describe("the methods, against the feature spec's worked cases", () => {
  it("a share of a maximum of 180 starts zones 1 to 5 at 90, 108, 126, 144 and 162", () => {
    expect(boundsFromMax(180)).toEqual([90, 108, 126, 144, 162]);
  });

  it("Karvonen's reserve with 180 and 60 starts them at 120, 132, 144, 156 and 168", () => {
    expect(boundsFromReserve(180, 60)).toEqual([120, 132, 144, 156, 168]);
  });

  it("rounds a bound half up", () => {
    // 92.5, 111, 129.5, 148, 166.5.
    expect(boundsFromMax(185)).toEqual([93, 111, 130, 148, 167]);
    // 60 + 0.5 × 125 = 122.5; 60 + 0.7 × 125 = 147.5.
    expect(boundsFromReserve(185, 60)).toEqual([123, 135, 148, 160, 173]);
  });

  it("estimates the maximum by Tanaka, Monahan and Seals: 208 less 0.7 times the age", () => {
    expect(tanakaMaxHeartRate(40)).toBe(180);
    expect(tanakaMaxHeartRate(20)).toBe(194);
    expect(tanakaMaxHeartRate(35)).toBeCloseTo(183.5, 9);
  });
});

describe("a member's zones on a day", () => {
  const have = { birthDate: "1986-06-15", testedMax: 192, restingFromCheckIn: 58 };

  it("start on the estimate from age, worked out on the day", () => {
    expect(zonesOn(DEFAULT_ZONE_SETTINGS, DAY, have)).toEqual({
      ok: true,
      bounds: [90, 108, 126, 144, 162],
      max: { beats: 180, from: "age" },
      resting: null,
    });
    // Turning 41 the next June: 179.3, rounded to 179.
    const later = zonesOn(DEFAULT_ZONE_SETTINGS, "2027-06-15", have);
    expect(later.ok && later.max?.beats).toBe(179);
  });

  it("are not set up with no birth date and no other maximum", () => {
    expect(zonesOn(DEFAULT_ZONE_SETTINGS, DAY, { ...have, birthDate: null })).toEqual({
      ok: false,
      missing: "max",
    });
  });

  it("use a typed maximum, or the latest tested one", () => {
    const typed = zonesOn({ ...DEFAULT_ZONE_SETTINGS, maxFrom: "typed", maxTyped: 200 }, DAY, have);
    expect(typed.ok && typed.bounds).toEqual([100, 120, 140, 160, 180]);
    const tested = zonesOn({ ...DEFAULT_ZONE_SETTINGS, maxFrom: "tested" }, DAY, have);
    expect(tested.ok && tested.max).toEqual({ beats: 192, from: "tested" });
    expect(
      zonesOn({ ...DEFAULT_ZONE_SETTINGS, maxFrom: "tested" }, DAY, { ...have, testedMax: null }),
    ).toEqual({ ok: false, missing: "max" });
  });

  it("by the reserve use Check-in's resting rate or a typed one, and need one", () => {
    const reserve = { ...DEFAULT_ZONE_SETTINGS, method: "reserve" as const };
    const fromCheckIn = zonesOn(reserve, DAY, { ...have, restingFromCheckIn: 60 });
    expect(fromCheckIn).toEqual({
      ok: true,
      bounds: [120, 132, 144, 156, 168],
      max: { beats: 180, from: "age" },
      resting: { beats: 60, from: "check_in" },
    });
    const typed = zonesOn({ ...reserve, restingFrom: "typed", restingTyped: 50 }, DAY, have);
    expect(typed.ok && typed.resting).toEqual({ beats: 50, from: "typed" });
    expect(zonesOn(reserve, DAY, { ...have, restingFromCheckIn: null })).toEqual({
      ok: false,
      missing: "resting",
    });
  });

  it("can be the member's own, each above the one before", () => {
    const own = { ...DEFAULT_ZONE_SETTINGS, method: "own" as const, own: [95, 115, 135, 150, 165] };
    expect(zonesOn(own, DAY, have)).toMatchObject({ ok: true, bounds: own.own, max: null });
    expect(zonesOn({ ...own, own: null }, DAY, have)).toEqual({ ok: false, missing: "own" });
    expect(ZoneBounds.safeParse([95, 115, 115, 150, 165]).success).toBe(false);
    expect(ZoneBounds.safeParse([19, 115, 135, 150, 165]).success).toBe(false);
    expect(ZoneBounds.safeParse([95, 115, 135, 150, 251]).success).toBe(false);
  });

  it("keep their typed figures inside their ranges", () => {
    expect(ZoneSettings.safeParse({ ...DEFAULT_ZONE_SETTINGS, maxTyped: 99 }).success).toBe(false);
    expect(ZoneSettings.safeParse({ ...DEFAULT_ZONE_SETTINGS, maxTyped: 250 }).success).toBe(true);
    expect(ZoneSettings.safeParse({ ...DEFAULT_ZONE_SETTINGS, restingTyped: 121 }).success).toBe(
      false,
    );
  });
});

describe("a heart rate's zone", () => {
  const bounds = [90, 108, 126, 144, 162];

  it("is the higher zone on a bound, zone 5 above the maximum, and none below zone 1", () => {
    expect(zoneOf(89, bounds)).toBe(0);
    expect(zoneOf(90, bounds)).toBe(1);
    expect(zoneOf(107, bounds)).toBe(1);
    expect(zoneOf(108, bounds)).toBe(2);
    expect(zoneOf(162, bounds)).toBe(5);
    expect(zoneOf(230, bounds)).toBe(5);
  });

  it("reads as each zone's beats for a screen", () => {
    expect(zoneRanges(bounds, 180)).toEqual([
      { zone: 1, from: 90, to: 107 },
      { zone: 2, from: 108, to: 125 },
      { zone: 3, from: 126, to: 143 },
      { zone: 4, from: 144, to: 161 },
      { zone: 5, from: 162, to: 180 },
    ]);
  });
});

describe("an activity's time in zones", () => {
  it("gives each point's time to its heart rate's zone, and keeps the bounds and their day", () => {
    const track = trackOf(checkPoints(steadyRun()).points);
    // 1,000 s at 100 (zone 1), 1,000 at 150 and 500 at 160 (zone 4).
    expect(zoneSeconds(track, [90, 108, 126, 144, 162], DAY)).toEqual({
      zones: [1000, 0, 0, 1500, 0],
      below: 0,
      bounds: [90, 108, 126, 144, 162],
      day: DAY,
    });
    expect(zoneSeconds(track, [120, 132, 144, 156, 168], DAY)).toMatchObject({
      zones: [0, 0, 1000, 500, 0],
      below: 1000,
    });
  });

  it("counts time with no heart rate nowhere, and is nothing for a track with none", () => {
    const start = Date.parse("2026-11-02T07:00:00Z");
    const track = trackOf([100, null, 170, 170].map((hr, i) => ({ t: start + i * 10_000, hr })));
    expect(zoneSeconds(track, [90, 108, 126, 144, 162], DAY)).toMatchObject({
      zones: [10, 0, 0, 0, 10],
      below: 0,
    });
    const none = trackOf([{ t: start }, { t: start + 1000 }]);
    expect(zoneSeconds(none, [90, 108, 126, 144, 162], DAY)).toBeNull();
  });
});

describe("zones in the training settings", () => {
  it("are a new member's default, and are read so from settings saved before them", () => {
    const fresh = defaultTrainingSettings("kg");
    expect(fresh.zones).toEqual(DEFAULT_ZONE_SETTINGS);
    const { zones: _, ...saved } = fresh;
    expect(TrainingSettings.parse(saved).zones).toEqual(DEFAULT_ZONE_SETTINGS);
    const settings = Settings.parse({ ...DEFAULT_SETTINGS, training: saved });
    expect(settings.training?.zones).toEqual(DEFAULT_ZONE_SETTINGS);
  });
});
