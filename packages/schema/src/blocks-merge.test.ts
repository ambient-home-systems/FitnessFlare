import { describe, expect, it } from "vitest";

// Deliberately failing, to show that a red check blocks merge (T0.2).
// Reverted in the next commit.
describe("CI", () => {
  it("blocks merge when a test fails", () => {
    expect(1 + 1).toBe(3);
  });
});
