import { describe, expect, it } from "vitest";
import { tabOf } from "./tab";

describe("the tab bar's second place (T3.12)", () => {
  it("is Training for a member who has not chosen, and Foods for one who chose it", () => {
    expect(tabOf({ tab: "training" }, true)).toBe("training");
    expect(tabOf({ tab: "foods" }, true)).toBe("foods");
    expect(tabOf(undefined, true)).toBe("training");
  });

  it("is Training for a member who does not track food, whatever they chose before", () => {
    expect(tabOf({ tab: "foods", food: false }, true)).toBe("training");
  });

  it("reads an answer kept from before the choice existed as Training", () => {
    expect(tabOf({} as { tab: "training" }, true)).toBe("training");
  });

  it("is Foods for everyone while Training's place is not there to lead to", () => {
    expect(tabOf({ tab: "training" }, false)).toBe("foods");
    expect(tabOf(undefined, false)).toBe("foods");
  });
});
