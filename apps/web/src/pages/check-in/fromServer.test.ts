import {
  type CheckInDayResponse,
  DEFAULT_SETTINGS,
  type MeasurementCategory,
} from "@fitnessflare/schema";
import { FIXTURE_TIME, fixtureId } from "@fitnessflare/schema/fixtures";
import { describe, expect, it } from "vitest";
import {
  checkInDay,
  checkInSettingsOf,
  measurementFields,
  usualSleep,
  withCheckIn,
} from "./fromServer";

const T = FIXTURE_TIME;
const DATE = "2026-11-30";

function category(n: number, fields: Partial<MeasurementCategory> = {}): MeasurementCategory {
  const id = fixtureId(0x90, n);
  return {
    id,
    kind: `custom:${id}`,
    name: `Thing ${n}`,
    unit: "",
    valueType: "number",
    perDay: "one",
    sort: n,
    archived: false,
    version: 1,
    createdAt: T,
    updatedAt: T,
    ...fields,
  };
}

function answer(fields: Partial<CheckInDayResponse> = {}): CheckInDayResponse {
  return {
    date: DATE,
    weight: null,
    lastWeight: null,
    measurements: [],
    last: [],
    categories: [],
    fasts: [],
    openFast: null,
    mood: [],
    mindfulness: [],
    sleep: [],
    photos: [],
    ...fields,
  };
}

describe("the measurements sheet's fields", () => {
  it("list what is on, built in first, then the member's own, and an archived one only with a reading", () => {
    const own = category(1);
    const archived = category(2, { archived: true });
    const fields = measurementFields(answer({ categories: [archived, own] }), [
      own.kind,
      archived.kind,
      "bodyFat",
      "waist",
    ]);
    expect(
      fields.map((f) => (f.kind.kind === "builtIn" ? f.kind.key : f.kind.category.name)),
    ).toEqual(["waist", "bodyFat", "Thing 1"]);
  });
});

describe("the card", () => {
  it("shows what the member turned on, in their order: all eight are connected", () => {
    const settings = {
      ...DEFAULT_SETTINGS,
      checkIn: {
        ...DEFAULT_SETTINGS.checkIn,
        order: [
          "vitals",
          "mood",
          "weight",
          "measurements",
          "fasting",
          "mindfulness",
          "sleep",
          "photos",
        ] as const,
        on: ["weight", "vitals", "mood"] as const,
      },
    };
    const day = checkInDay({
      answer: answer(),
      settings: settings as unknown as typeof DEFAULT_SETTINGS,
      today: DATE,
      now: T,
      timeZone: "UTC",
      under18: false,
    });
    expect(day.shown).toEqual(["vitals", "mood", "weight"]);
  });

  it("carries the day's fasts, mood, mindfulness, sleep and photos for the rows", () => {
    const fast = (n: number, startedAt: string, endedAt: string | null) => ({
      id: fixtureId(0x91, n),
      localDate: DATE,
      startedAt,
      endedAt,
      targetHours: 16,
      note: null,
      version: 1,
      createdAt: T,
      updatedAt: T,
    });
    const mood = (n: number, time: string, level: number | null) => ({
      id: fixtureId(0x92, n),
      localDate: DATE,
      localTime: time,
      mood: level,
      energy: 3,
      tags: [],
      note: null,
      version: 1,
      createdAt: T,
      updatedAt: T,
    });
    const sleep = (n: number, startedAt: string, endedAt: string) => ({
      id: fixtureId(0x93, n),
      localDate: DATE,
      startedAt,
      endedAt,
      asleepMinutes: null,
      awakeMinutes: null,
      lightMinutes: null,
      deepMinutes: null,
      remMinutes: null,
      stages: null,
      note: null,
      version: 1,
      createdAt: T,
      updatedAt: T,
    });
    const day = checkInDay({
      answer: answer({
        fasts: [fast(1, "2026-11-30T01:00:00Z", "2026-11-30T17:40:00Z")],
        openFast: fast(2, "2026-11-30T20:00:00Z", null),
        // The latest entry with a mood gives the word; one with only energy is counted.
        mood: [mood(1, "08:00", 4), mood(2, "13:00", 2), mood(3, "18:00", null)],
        mindfulness: [
          {
            id: fixtureId(0x94, 1),
            localDate: DATE,
            localTime: "07:00",
            minutes: 10,
            kind: "meditation",
            note: null,
            version: 1,
            createdAt: T,
            updatedAt: T,
          },
        ],
        sleep: [
          sleep(1, "2026-11-29T23:10:00Z", "2026-11-30T06:50:00Z"),
          sleep(2, "2026-11-30T13:00:00Z", "2026-11-30T13:30:00Z"),
        ],
        photos: ["front", "back"],
      }),
      settings: DEFAULT_SETTINGS,
      today: DATE,
      now: "2026-11-30T22:00:00Z",
      timeZone: "UTC",
      under18: false,
    });
    expect(day.fasting.started).toHaveLength(1);
    expect(day.fasting.open?.startedAt).toBe("2026-11-30T20:00:00Z");
    expect(day.mood).toEqual({ latest: 2, count: 3 });
    expect(day.mindfulness.minutes).toBe(10);
    expect(day.sleep).toEqual({ minutes: 460 + 30, count: 2 });
    expect(day.photos.count).toBe(2);
  });
});

describe("a new sleep's times", () => {
  it("begin as the member's last session's, or 23:00 and 07:00", () => {
    expect(usualSleep([], "UTC")).toEqual({ bed: "23:00", wake: "07:00" });
    const night = (n: number, bedAt: string, wakeAt: string) => ({
      id: fixtureId(0x95, n),
      version: 1,
      date: wakeAt.slice(0, 10),
      bedAt,
      wakeAt,
      note: null,
      stages: null,
    });
    expect(
      usualSleep(
        [
          night(1, "2026-11-27T22:30:00Z", "2026-11-28T06:15:00Z"),
          night(2, "2026-11-28T23:10:00Z", "2026-11-29T06:50:00Z"),
        ],
        "UTC",
      ),
    ).toEqual({ bed: "23:10", wake: "06:50" });
  });
});

describe("What to show, both ways", () => {
  it("keeps the kind of a category the screen did not list", () => {
    const archived = category(2, { archived: true });
    const settings = {
      ...DEFAULT_SETTINGS,
      checkIn: { ...DEFAULT_SETTINGS.checkIn, measurements: ["waist", archived.kind] },
    };
    const shown = checkInSettingsOf(settings, [archived], false);
    expect(shown.measurements.find((m) => m.key === archived.id)).toBeUndefined();
    const back = withCheckIn(settings, shown);
    expect(back.checkIn.measurements).toEqual(["waist", archived.kind]);
    expect(back.checkIn.fastTargetHours).toBe(16);
  });
});
