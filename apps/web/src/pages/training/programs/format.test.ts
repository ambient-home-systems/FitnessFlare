import { programOf } from "@fitnessflare/schema";
import { describe, expect, it } from "vitest";
import { weekAsks, weeksAtDays } from "./format";

describe("what a week asks (feature spec §70.6)", () => {
  it("is its longest run, its longest walk in a week of walks, or its distance", () => {
    expect(weekAsks(programOf("first_5k").weeks[0] ?? [], "mi")).toBe("Runs of up to 1 min");
    expect(weekAsks(programOf("first_5k").weeks[8] ?? [], "mi")).toBe("Runs of up to 20 min");
    expect(weekAsks(programOf("5k_to_10k").weeks[6] ?? [], "mi")).toBe("Runs of up to 60 min");
    expect(weekAsks(programOf("walking_start").weeks[3] ?? [], "mi")).toBe("Walks of up to 30 min");
    expect(weekAsks(programOf("5k_to_10k").weeks[7] ?? [], "km")).toBe("Up to 10 km");
  });
});

describe("how long a program takes at two or three days a week", () => {
  it("counts the sessions from the week begun at, rounded up", () => {
    expect(weeksAtDays("first_5k", 1, 3)).toBe(10);
    expect(weeksAtDays("first_5k", 1, 2)).toBe(15);
    expect(weeksAtDays("first_5k", 3, 2)).toBe(12);
    expect(weeksAtDays("walking_start", 1, 2)).toBe(6);
  });
});
