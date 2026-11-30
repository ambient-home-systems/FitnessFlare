import { afterEach, describe, expect, it } from "vitest";
import {
  addDays,
  daysBetween,
  isTimeZone,
  LocalDate,
  LocalTime,
  localDateIn,
  localDateOf,
  startOfWeek,
  TimeZone,
  weekdayOf,
} from "./dates";

describe("LocalDate", () => {
  it.each(["2026-11-30", "2024-02-29", "2026-01-01", "0099-12-31"])("takes %s", (value) => {
    expect(LocalDate.parse(value)).toBe(value);
  });

  it.each([
    "2026-02-29",
    "2026-13-01",
    "2026-11-31",
    "2026-00-10",
    "2026-1-1",
    "2026-11-30T00:00:00Z",
    "30/11/2026",
    "",
  ])("refuses %j", (value) => {
    expect(LocalDate.safeParse(value).success).toBe(false);
  });

  it("orders as a string orders", () => {
    expect("2026-09-30" < "2026-10-01").toBe(true);
    expect("2025-12-31" < "2026-01-01").toBe(true);
  });
});

describe("LocalTime", () => {
  it.each(["00:00", "07:30", "23:59"])("takes %s", (value) => {
    expect(LocalTime.parse(value)).toBe(value);
  });

  it.each(["24:00", "7:30", "12:60", "12:00:00", ""])("refuses %j", (value) => {
    expect(LocalTime.safeParse(value).success).toBe(false);
  });
});

describe("TimeZone", () => {
  it.each(["UTC", "Europe/London", "America/Los_Angeles", "Asia/Kathmandu"])("takes %s", (zone) => {
    expect(TimeZone.parse(zone)).toBe(zone);
  });

  it.each(["", "Not/AZone", "GMT+25"])("refuses %j", (zone) => {
    expect(isTimeZone(zone)).toBe(false);
  });
});

describe("day arithmetic", () => {
  it("steps over month and year ends and leap days", () => {
    expect(addDays("2026-11-30", 1)).toBe("2026-12-01");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(addDays("2026-11-30", 0)).toBe("2026-11-30");
  });

  it("counts days between", () => {
    expect(daysBetween("2026-11-30", "2026-12-01")).toBe(1);
    expect(daysBetween("2026-12-01", "2026-11-30")).toBe(-1);
    expect(daysBetween("2026-01-01", "2027-01-01")).toBe(365);
    expect(daysBetween("2028-01-01", "2029-01-01")).toBe(366);
  });

  it("knows the day of the week, Monday first", () => {
    expect(weekdayOf("2026-11-30")).toBe("monday");
    expect(weekdayOf("2026-12-06")).toBe("sunday");
    expect(weekdayOf("2000-01-01")).toBe("saturday");
  });

  it("finds the start of the week for a member's first day", () => {
    expect(startOfWeek("2026-12-03", "monday")).toBe("2026-11-30");
    expect(startOfWeek("2026-12-03", "sunday")).toBe("2026-11-29");
    expect(startOfWeek("2026-11-29", "monday")).toBe("2026-11-23");
    expect(startOfWeek("2026-11-29", "sunday")).toBe("2026-11-29");
    expect(startOfWeek("2026-11-28", "saturday")).toBe("2026-11-28");
  });

  it("refuses what is not a day, or not a whole number of days", () => {
    expect(() => addDays("2026-02-30", 1)).toThrow(RangeError);
    expect(() => addDays("2026-11-30", 0.5)).toThrow(RangeError);
    expect(() => weekdayOf("today")).toThrow(RangeError);
  });
});

describe("localDateIn", () => {
  // 30 Nov 2026 at 10:30 UTC: already 1 Dec in Kiritimati (UTC+14),
  // still 29 Nov in Pago Pago (UTC-11).
  const instant = new Date("2026-11-30T10:30:00.000Z");

  it.each([
    ["UTC", "2026-11-30"],
    ["Pacific/Kiritimati", "2026-12-01"],
    ["Pacific/Pago_Pago", "2026-11-29"],
    ["Asia/Kathmandu", "2026-11-30"],
    ["America/Los_Angeles", "2026-11-30"],
  ])("is the day in %s", (zone, day) => {
    expect(localDateIn(zone, instant)).toBe(day);
  });

  it("turns at the zone's own midnight, half-hour and quarter-hour zones included", () => {
    // Kathmandu is UTC+5:45, so its midnight is 18:15 UTC the day before.
    expect(localDateIn("Asia/Kathmandu", new Date("2026-11-29T18:14:59.999Z"))).toBe("2026-11-29");
    expect(localDateIn("Asia/Kathmandu", new Date("2026-11-29T18:15:00.000Z"))).toBe("2026-11-30");
    // Adelaide is UTC+10:30 in summer.
    expect(localDateIn("Australia/Adelaide", new Date("2026-11-29T13:29:59.999Z"))).toBe(
      "2026-11-29",
    );
    expect(localDateIn("Australia/Adelaide", new Date("2026-11-29T13:30:00.000Z"))).toBe(
      "2026-11-30",
    );
  });

  it("is UTC's day when the zone is not one", () => {
    expect(localDateIn("Not/AZone", instant)).toBe("2026-11-30");
  });
});

/**
 * Zones chosen to be awkward: the two ends of the clock, a quarter-hour
 * offset, a half-hour summer-time change, and both hemispheres' changes.
 */
const MACHINE_ZONES = [
  "UTC",
  "Pacific/Kiritimati",
  "Pacific/Pago_Pago",
  "Asia/Kathmandu",
  "Australia/Lord_Howe",
  "America/Los_Angeles",
  "America/St_Johns",
  "Europe/London",
];

describe("a local date on a machine in any time zone", () => {
  const original = process.env.TZ;
  afterEach(() => {
    if (original === undefined) delete process.env.TZ;
    else process.env.TZ = original;
  });

  /** Runs `check` with the process's own time zone set to each of the zones in turn. */
  function inEveryZone(check: (zone: string) => void) {
    const offsets = new Set<number>();
    for (const zone of MACHINE_ZONES) {
      process.env.TZ = zone;
      offsets.add(new Date("2026-11-30T12:00:00.000Z").getTimezoneOffset());
      check(zone);
    }
    // The zone really changed: otherwise this test proves nothing.
    expect(offsets.size).toBeGreaterThan(5);
  }

  it("never shifts through arithmetic, summer-time changes included", () => {
    inEveryZone(() => {
      expect(LocalDate.parse("2026-11-30")).toBe("2026-11-30");
      // The days the clocks change in the US, Europe, Lord Howe and Newfoundland.
      expect(addDays("2026-03-07", 1)).toBe("2026-03-08");
      expect(addDays("2026-03-08", 1)).toBe("2026-03-09");
      expect(addDays("2026-03-29", 1)).toBe("2026-03-30");
      expect(addDays("2026-10-25", -1)).toBe("2026-10-24");
      expect(addDays("2026-10-04", 1)).toBe("2026-10-05");
      expect(addDays("2026-04-05", 1)).toBe("2026-04-06");
      expect(daysBetween("2026-03-01", "2026-04-01")).toBe(31);
      expect(daysBetween("2026-10-01", "2026-11-01")).toBe(31);
      expect(weekdayOf("2026-11-30")).toBe("monday");
      expect(startOfWeek("2026-11-30", "sunday")).toBe("2026-11-29");
    });
  });

  it("reads the same day from another zone's clock wherever it runs", () => {
    const instant = new Date("2026-11-30T10:30:00.000Z");
    inEveryZone(() => {
      expect(localDateIn("Pacific/Kiritimati", instant)).toBe("2026-12-01");
      expect(localDateIn("Pacific/Pago_Pago", instant)).toBe("2026-11-29");
      expect(localDateIn("Europe/London", instant)).toBe("2026-11-30");
    });
  });

  it("is the device's own day from its first moment to its last", () => {
    inEveryZone((zone) => {
      // Built from the local clock, as a phone's "now" is.
      const first = new Date(2026, 10, 30, 0, 0, 0, 0);
      const last = new Date(2026, 10, 30, 23, 59, 59, 999);
      expect(localDateOf(first), zone).toBe("2026-11-30");
      expect(localDateOf(last), zone).toBe("2026-11-30");
      // And it agrees with the zone's own reading of the same moment.
      expect(localDateIn(zone, last)).toBe(localDateOf(last));
    });
  });
});
