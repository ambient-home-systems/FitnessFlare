import {
  type CheckInDayResponse,
  DEFAULT_SETTINGS,
  type MeasurementCategory,
} from "@fitnessflare/schema";
import { FIXTURE_TIME, fixtureId } from "@fitnessflare/schema/fixtures";
import { describe, expect, it } from "vitest";
import { checkInDay, checkInSettingsOf, measurementFields, withCheckIn } from "./fromServer";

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
  it("shows only what this release connects, in the member's order", () => {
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
    expect(day.shown).toEqual(["vitals", "weight"]);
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
