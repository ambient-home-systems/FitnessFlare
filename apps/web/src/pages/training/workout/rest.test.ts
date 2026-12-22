import { describe, expect, it } from "vitest";
import {
  countedDown,
  countedSeconds,
  keepClock,
  moveRest,
  readClock,
  restFrom,
} from "./rest";

const T = Date.parse("2026-12-22T17:00:00.000Z");

describe("the rest and a timed set, from the clock (§43.3, §44)", () => {
  it("keeps a member's clock for its workout, and another member's is not theirs", () => {
    localStorage.clear();
    const clock = { ...readClock(localStorage, "alex", "w1"), rest: restFrom("w1", T, 90) };
    keepClock(localStorage, "alex", clock);
    expect(readClock(localStorage, "alex", "w1").rest?.endsAt).toBe("2026-12-22T17:01:30.000Z");
    expect(readClock(localStorage, "robin", "w1").rest).toBeNull();
    // Another workout starts with no rest.
    expect(readClock(localStorage, "alex", "w2").rest).toBeNull();
  });

  it("moves a rest by 30 seconds, never to before now", () => {
    const rest = restFrom("w", T, 60);
    expect(moveRest(rest, 30, T).endsAt).toBe("2026-12-22T17:01:30.000Z");
    expect(moveRest(rest, -90, T + 10_000).endsAt).toBe("2026-12-22T17:00:10.000Z");
  });

  it("counts a timed set up, or down to its planned time, however often it is asked", () => {
    const up = { startedAt: new Date(T).toISOString(), plannedS: null };
    expect(countedSeconds(up, T + 75_000)).toBe(75);
    const down = { startedAt: new Date(T).toISOString(), plannedS: 45 };
    expect(countedSeconds(down, T + 75_000)).toBe(45);
    expect(countedDown(down, T + 44_000)).toBe(false);
    expect(countedDown(down, T + 45_000)).toBe(true);
    expect(countedDown(up, T + 999_000)).toBe(false);
  });
});
