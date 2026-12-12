import { describe, expect, it } from "vitest";
import { freshForEditing } from "./checkIn";

// A sheet that edits a day waits for an answer newer than its opening while
// one is on its way. Found when the weight history's correction made a
// second weight: the sheet drew the day as it was before the first Save
// (no weight), and its Save sent a new row instead of changing that one.
describe("a day's Check-in, for editing", () => {
  const opened = 1_000;
  it("waits while a fetch is under way and the answer is older than the sheet", () => {
    expect(freshForEditing({ dataUpdatedAt: 500, fetchStatus: "fetching" }, opened)).toBe(false);
  });
  it("is drawn once an answer has arrived since the sheet opened", () => {
    expect(freshForEditing({ dataUpdatedAt: 1_200, fetchStatus: "fetching" }, opened)).toBe(true);
    expect(freshForEditing({ dataUpdatedAt: 1_200, fetchStatus: "idle" }, opened)).toBe(true);
  });
  it("is drawn from the cache when nothing is on its way: fresh, or no connection", () => {
    expect(freshForEditing({ dataUpdatedAt: 500, fetchStatus: "idle" }, opened)).toBe(true);
    expect(freshForEditing({ dataUpdatedAt: 500, fetchStatus: "paused" }, opened)).toBe(true);
  });
});
