import { describe, expect, it } from "vitest";
import { readCsv } from "../csv";
import { addDays, daysBetween } from "../dates";
import { matchHeader, readRow, TRANSFER_ROWS, transferLines } from "../transfer";
import { SAMPLE_FILES, sampleHistory, sampleMoment } from ".";

const options = { end: "2026-12-15", days: 42, timeZone: "America/New_York" } as const;
const history = sampleHistory(options);

describe("sample history", () => {
  it("has rows in every file, each valid in this app's format", () => {
    for (const file of SAMPLE_FILES) {
      expect(history[file].length, file).toBeGreaterThan(0);
      for (const row of history[file]) {
        const parsed = TRANSFER_ROWS[file].safeParse(row);
        expect(parsed.success, `${file}: ${JSON.stringify(parsed.error?.issues)}`).toBe(true);
      }
    }
  });

  it("reads back from its own CSV as the same rows", () => {
    for (const file of SAMPLE_FILES) {
      const [header = [], ...records] = readCsv([...transferLines(file, history[file])].join(""));
      const match = matchHeader(file, header);
      expect(match.ok).toBe(true);
      const rows = records.map((cells) => {
        const result = readRow({ ...match, file }, cells);
        if (!result.ok) throw new Error(`${file}: ${JSON.stringify(result.issues)}`);
        return result.row;
      });
      expect(rows).toEqual(history[file]);
    }
  });

  it("keeps every day within the range and every moment before the day after it", () => {
    const first = addDays(options.end, 1 - options.days);
    const after = sampleMoment(options.timeZone, addDays(options.end, 1), 0);
    for (const file of SAMPLE_FILES) {
      for (const row of history[file] as { date: string }[]) {
        expect(daysBetween(first, row.date)).toBeGreaterThanOrEqual(0);
        expect(daysBetween(row.date, options.end)).toBeGreaterThanOrEqual(0);
      }
    }
    for (const fast of history.fasts) expect((fast.endedAt ?? "") < after).toBe(true);
    for (const night of history.sleep) expect(night.endedAt < after).toBe(true);
  });

  it("logs a day's food, a weight on most days and one night a day", () => {
    const fed = new Set(history.diary.map((row) => row.date));
    expect(fed.size).toBe(options.days);
    expect(history.weight.length).toBeGreaterThan(options.days * 0.7);
    expect(new Set(history.sleep.map((row) => row.date)).size).toBe(options.days);
  });

  it("is the same each time for the same options", () => {
    expect(sampleHistory(options)).toEqual(history);
  });

  it("turns a local time into the right UTC moment, across daylight saving", () => {
    expect(sampleMoment("America/New_York", "2026-07-01", 8 * 60)).toBe("2026-07-01T12:00:00.000Z");
    expect(sampleMoment("America/New_York", "2026-12-01", 8 * 60)).toBe("2026-12-01T13:00:00.000Z");
    expect(sampleMoment("America/New_York", "2026-12-02", -60)).toBe("2026-12-02T04:00:00.000Z");
    expect(sampleMoment("UTC", "2026-12-01", 25 * 60)).toBe("2026-12-02T01:00:00.000Z");
  });
});
