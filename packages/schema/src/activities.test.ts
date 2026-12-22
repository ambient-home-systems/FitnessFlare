import { describe, expect, it } from "vitest";
import {
  climbIn,
  clockText,
  dayPartOf,
  distanceIn,
  longestSport,
  metresFrom,
  paceOrSpeed,
  sportFromWord,
  startsInFuture,
  wearsShoes,
} from "./activities";

describe("pace and speed (feature spec §60.3)", () => {
  it("is a run's, a walk's and a hike's pace a mile or a kilometre", () => {
    expect(paceOrSpeed("run", 5000, 1800, "km")).toEqual({ kind: "pace", seconds: 360, per: "km" });
    const mile = paceOrSpeed("walk", 5000, 1800, "mi");
    expect(mile?.kind === "pace" && mile.per).toBe("mi");
    expect(mile?.kind === "pace" && mile.seconds).toBeCloseTo((1800 / 5000) * 1609.344, 9);
  });

  it("is a ride's and other's speed", () => {
    expect(paceOrSpeed("ride", 20_000, 3600, "km")).toEqual({
      kind: "speed",
      value: 20,
      unit: "km/h",
    });
    const mph = paceOrSpeed("other", 20_000, 3600, "mi");
    expect(mph?.kind === "speed" && mph.value).toBeCloseTo(12.4274, 4);
  });

  it("is a swim's pace a hundred metres or yards", () => {
    expect(paceOrSpeed("swim", 1000, 1200, "km")).toEqual({
      kind: "pace",
      seconds: 120,
      per: "100m",
    });
    const yards = paceOrSpeed("swim", 1000, 1200, "mi");
    expect(yards?.kind === "pace" && yards.seconds).toBeCloseTo(109.728, 9);
  });

  it("is nothing with no distance or no time", () => {
    expect(paceOrSpeed("run", null, 1800, "km")).toBeNull();
    expect(paceOrSpeed("run", 5000, 0, "km")).toBeNull();
  });
});

describe("distance and climb in the member's unit", () => {
  it("are miles with feet, or kilometres with metres", () => {
    expect(distanceIn(5000, "mi")).toBeCloseTo(3.10686, 5);
    expect(distanceIn(5000, "km")).toBe(5);
    expect(metresFrom(3.11, "mi")).toBeCloseTo(5005.06, 2);
    expect(climbIn(100, "mi").value).toBeCloseTo(328.084, 3);
    expect(climbIn(100, "km")).toEqual({ value: 100, unit: "m" });
  });

  it("writes a time as a clock, with hours above an hour", () => {
    expect(clockText(1864)).toBe("31:04");
    expect(clockText(3872)).toBe("1:04:32");
    expect(clockText(59.6)).toBe("1:00");
    expect(clockText(0)).toBe("0:00");
  });
});

describe("a file's sport", () => {
  it("is taken from its own word, never guessed", () => {
    expect(sportFromWord("running")).toBe("run");
    expect(sportFromWord("Trail Run")).toBe("run");
    expect(sportFromWord("cycling")).toBe("ride");
    expect(sportFromWord("e_biking")).toBe("ride");
    expect(sportFromWord("Walk")).toBe("walk");
    expect(sportFromWord("hiking")).toBe("hike");
    expect(sportFromWord("open_water")).toBe("swim");
    expect(sportFromWord("lap_swimming")).toBe("swim");
    expect(sportFromWord("rowing")).toBe("other");
    expect(sportFromWord("9")).toBe("other");
    expect(sportFromWord(null)).toBe("other");
  });

  it("of a file of several activities is its longest part's", () => {
    expect(
      longestSport([
        { sport: "walk", seconds: 600 },
        { sport: "run", seconds: 1800 },
        { sport: "walk", seconds: 600 },
      ]),
    ).toBe("run");
    expect(longestSport([])).toBe("other");
  });

  it("wears shoes for a run, a walk and a hike", () => {
    expect(
      ["run", "walk", "hike", "ride", "swim", "other"].map((s) => wearsShoes(s as never)),
    ).toEqual([true, true, true, false, false, false]);
  });
});

describe("a file's start", () => {
  it("is refused after now", () => {
    expect(startsInFuture(1001, 1000)).toBe(true);
    expect(startsInFuture(1000, 1000)).toBe(false);
  });

  it("names the part of the day", () => {
    expect([4, 5, 11, 12, 16, 17, 20, 21, 0].map(dayPartOf)).toEqual([
      "night",
      "morning",
      "morning",
      "afternoon",
      "afternoon",
      "evening",
      "evening",
      "night",
      "night",
    ]);
  });
});
