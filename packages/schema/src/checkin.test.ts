import { describe, expect, it } from "vitest";
import {
  checkFast,
  checkSleep,
  couldBeDayOf,
  fastingOffered,
  isEmptyMood,
  isLater,
} from "./checkin";

// The rules of T2.6 the server holds (feature spec §18.2, §18.5, §24 to §27).

const NOW = new Date("2026-12-10T12:00:00.000Z");

describe("fastingOffered", () => {
  it("is not offered under 18, opens on the 18th birthday, and holds no birth date against anyone", () => {
    expect(fastingOffered("2008-12-11", "2026-12-10")).toBe(false);
    expect(fastingOffered("2008-12-10", "2026-12-10")).toBe(true);
    expect(fastingOffered("2008-02-29", "2026-02-28")).toBe(false);
    expect(fastingOffered("2008-02-29", "2026-03-01")).toBe(true);
    expect(fastingOffered(null, "2026-12-10")).toBe(true);
  });
});

describe("isLater", () => {
  it("allows a phone's clock five minutes ahead", () => {
    expect(isLater("2026-12-10T12:05:00.000Z", NOW)).toBe(false);
    expect(isLater("2026-12-10T12:05:01.000Z", NOW)).toBe(true);
  });
});

describe("couldBeDayOf", () => {
  it("takes the days a moment falls on from UTC−12 to UTC+14", () => {
    const moment = "2026-11-15T06:50:00.000Z";
    expect(couldBeDayOf("2026-11-15", moment)).toBe(true);
    // 18:50 the evening before, at UTC−12.
    expect(couldBeDayOf("2026-11-14", moment)).toBe(true);
    expect(couldBeDayOf("2026-11-13", moment)).toBe(false);
    expect(couldBeDayOf("2026-11-16", moment)).toBe(false);
    // 13:00 UTC is 03:00 the next day at UTC+14.
    expect(couldBeDayOf("2026-11-16", "2026-11-15T13:00:00.000Z")).toBe(true);
  });
});

describe("checkFast", () => {
  it("ends after it starts and lasts at most 30 days, open or ended", () => {
    const startedAt = "2026-12-01T20:00:00.000Z";
    expect(checkFast({ startedAt, endedAt: "2026-12-02T12:00:00.000Z" }, NOW)).toEqual([]);
    expect(checkFast({ startedAt, endedAt: startedAt }, NOW)).toEqual(["endsBeforeStart"]);
    expect(checkFast({ startedAt, endedAt: "2026-12-01T19:00:00.000Z" }, NOW)).toEqual([
      "endsBeforeStart",
    ]);
    expect(checkFast({ startedAt, endedAt: "2026-12-31T20:00:00.000Z" }, NOW)).toEqual([]);
    expect(checkFast({ startedAt, endedAt: "2026-12-31T20:01:00.000Z" }, NOW)).toEqual(["tooLong"]);
    expect(checkFast({ startedAt, endedAt: null }, NOW)).toEqual([]);
    expect(checkFast({ startedAt: "2026-11-01T00:00:00.000Z", endedAt: null }, NOW)).toEqual([
      "tooLong",
    ]);
  });
});

describe("checkSleep", () => {
  const night = {
    startedAt: "2026-11-14T23:00:00.000Z",
    endedAt: "2026-11-15T07:00:00.000Z",
    asleepMinutes: null,
    awakeMinutes: null,
    lightMinutes: null,
    deepMinutes: null,
    remMinutes: null,
    stages: null,
  };

  it("takes a typed night, and refuses one backwards or over 24 hours", () => {
    expect(checkSleep(night)).toEqual([]);
    expect(checkSleep({ ...night, endedAt: night.startedAt })[0]?.code).toBe("endsBeforeStart");
    expect(checkSleep({ ...night, endedAt: "2026-11-15T23:01:00.000Z" })[0]?.code).toBe("tooLong");
  });

  it("holds the summaries to the session and to each other", () => {
    expect(checkSleep({ ...night, remMinutes: 481 })).toEqual([
      { code: "summaryTooLong", field: "remMinutes" },
    ]);
    expect(checkSleep({ ...night, asleepMinutes: 480, awakeMinutes: 0 })).toEqual([]);
    expect(checkSleep({ ...night, asleepMinutes: 460, awakeMinutes: 30 })).toEqual([
      { code: "stagesTooLong", field: "awakeMinutes" },
    ]);
    expect(
      checkSleep({ ...night, asleepMinutes: 400, lightMinutes: 300, deepMinutes: 101 }),
    ).toEqual([{ code: "stagesTooLong", field: "lightMinutes" }]);
    // With no time asleep, the stages stand for it.
    expect(checkSleep({ ...night, lightMinutes: 300, deepMinutes: 100, awakeMinutes: 81 })).toEqual(
      [{ code: "stagesTooLong", field: "awakeMinutes" }],
    );
  });

  it("keeps every span inside the session", () => {
    const span = (startedAt: string, minutes: number) => ({
      stage: "light" as const,
      startedAt,
      minutes,
    });
    expect(checkSleep({ ...night, stages: [span("2026-11-14T23:00:00.000Z", 480)] })).toEqual([]);
    expect(checkSleep({ ...night, stages: [span("2026-11-14T22:59:00.000Z", 10)] })).toEqual([
      { code: "stageOutside", field: "stages" },
    ]);
    expect(checkSleep({ ...night, stages: [span("2026-11-15T06:30:00.000Z", 31)] })).toEqual([
      { code: "stageOutside", field: "stages" },
    ]);
  });
});

describe("isEmptyMood", () => {
  it("needs a mood, an energy level, a tag or a note that is not blank", () => {
    const none = { mood: null, energy: null, tags: [], note: null };
    expect(isEmptyMood(none)).toBe(true);
    expect(isEmptyMood({ ...none, note: "  " })).toBe(true);
    expect(isEmptyMood({ ...none, mood: 1 })).toBe(false);
    expect(isEmptyMood({ ...none, energy: 5 })).toBe(false);
    expect(isEmptyMood({ ...none, tags: ["Rest"] })).toBe(false);
    expect(isEmptyMood({ ...none, note: "Fine" })).toBe(false);
  });
});
