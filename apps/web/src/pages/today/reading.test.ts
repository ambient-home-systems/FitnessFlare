import { convert } from "@fitnessflare/schema";
import { describe, expect, it } from "vitest";
import { amountLabel } from "./format";
import {
  addAmounts,
  amountsOf,
  dayName,
  measuresFor,
  readGoal,
  ringOf,
  tense,
  waterButtons,
} from "./reading";
import type { FoodSnapshot, WaterContainer } from "./types";

const oats: FoodSnapshot = {
  name: "Oats",
  brand: null,
  basis: { amount: 100, unit: "g" },
  nutrients: { energy: 380, protein: 13 },
  portions: [{ id: "bowl", name: "bowl", plural: "bowls", size: 45 }],
};

const bar: FoodSnapshot = {
  name: "Bar",
  brand: null,
  basis: { amount: 1, unit: "count", label: "bar", plural: "bars" },
  nutrients: { energy: 200 },
  portions: [],
};

describe("an amount as logged", () => {
  it("names a portion or a counted thing in the singular for one or less, the plural for more", () => {
    expect(amountLabel(oats, 1, { kind: "portion", id: "bowl" })).toBe("1 bowl");
    expect(amountLabel(oats, 0.5, { kind: "portion", id: "bowl" })).toBe("0.5 bowl");
    expect(amountLabel(oats, 2, { kind: "portion", id: "bowl" })).toBe("2 bowls");
    expect(amountLabel(bar, 3, { kind: "count" })).toBe("3 bars");
    expect(amountLabel(oats, 60, { kind: "unit", unit: "g" })).toBe("60 g");
  });
});

describe("what an entry comes to", () => {
  it("scales the food's basis by grams, ounces, a portion or a count", () => {
    expect(amountsOf(oats, 50, { kind: "unit", unit: "g" })).toEqual({ energy: 190, protein: 6.5 });
    expect(amountsOf(oats, 2, { kind: "portion", id: "bowl" }).energy).toBeCloseTo(342);
    expect(amountsOf(oats, 1, { kind: "unit", unit: "oz" }).energy).toBeCloseTo(
      (convert(1, "oz", "g") * 380) / 100,
    );
    expect(amountsOf(bar, 3, { kind: "count" })).toEqual({ energy: 600 });
  });

  it("leaves a nutrient the food does not state unknown, not zero", () => {
    expect(amountsOf(oats, 100, { kind: "unit", unit: "g" }).fat).toBeUndefined();
    expect(addAmounts([{ energy: 10 }, { energy: 5, fat: 1 }])).toEqual({ energy: 15, fat: 1 });
    expect(addAmounts([{ energy: 10 }, {}]).fat).toBeUndefined();
  });

  it("never converts a mass to a volume", () => {
    expect(amountsOf(oats, 100, { kind: "unit", unit: "ml" })).toEqual({});
  });

  it("offers a food's portions, then its basis unit and the others of its kind", () => {
    expect(measuresFor(oats)).toEqual([
      { kind: "portion", id: "bowl" },
      { kind: "unit", unit: "g" },
      { kind: "unit", unit: "oz" },
    ]);
    expect(measuresFor(bar)).toEqual([{ kind: "count" }]);
  });
});

describe("an amount against its goal", () => {
  it("reads a minimum as something to reach", () => {
    expect(readGoal(92, 140, "minimum")).toEqual({ state: "toGo", by: 48 });
    expect(readGoal(140, 140, "minimum").state).toBe("reached");
  });

  it("reads a maximum as a limit", () => {
    expect(readGoal(1900, 2300, "maximum")).toEqual({ state: "underLimit", by: 400 });
    expect(readGoal(2300, 2300, "maximum").state).toBe("atLimit");
    expect(readGoal(2700, 2300, "maximum")).toEqual({ state: "overLimit", by: 400 });
  });

  it("reads a target as on it within 5% either way", () => {
    expect(readGoal(1000, 2000, "target")).toEqual({ state: "left", by: 1000 });
    expect(readGoal(1900, 2000, "target").state).toBe("onTarget");
    expect(readGoal(2100, 2000, "target").state).toBe("onTarget");
    expect(readGoal(2101, 2000, "target")).toEqual({ state: "overTarget", by: 101 });
  });
});

describe("the energy ring", () => {
  it("fills as food is eaten and shows what is left", () => {
    expect(ringOf(500, 2000)).toEqual({ state: "left", value: 1500, arc: 0.25 });
  });

  it("is full once the target is passed, and laps it at most once for the amount over", () => {
    expect(ringOf(2500, 2000)).toEqual({ state: "over", value: 500, arc: 1, overArc: 0.25 });
    expect(ringOf(9000, 2000)).toMatchObject({ state: "over", value: 7000, overArc: 1 });
  });
});

describe("the day", () => {
  it("names today, yesterday and tomorrow, and otherwise the weekday", () => {
    expect(dayName("2026-11-30", "2026-11-30")).toBe("today");
    expect(dayName("2026-11-29", "2026-11-30")).toBe("yesterday");
    expect(dayName("2026-12-01", "2026-11-30")).toBe("tomorrow");
    expect(dayName("2026-11-27", "2026-11-30")).toBe("weekday");
    expect(tense("2026-11-27", "2026-11-30")).toBe("past");
    expect(tense("2026-12-27", "2026-11-30")).toBe("future");
  });
});

describe("water's quick-add buttons", () => {
  const container = (n: number): WaterContainer => ({
    id: `c${n}`,
    name: `C${n}`,
    sizeMl: 250,
    countsAs: 1,
  });

  it("offers 8 fl oz, or 250 ml in metric, to a member with no container", () => {
    expect(waterButtons([], "floz").buttons[0]?.sizeMl).toBeCloseTo(convert(8, "floz", "ml"));
    expect(waterButtons([], "ml").buttons[0]?.sizeMl).toBe(250);
  });

  it("shows three containers and keeps the rest for More", () => {
    const { buttons, more } = waterButtons([1, 2, 3, 4].map(container), "ml");
    expect(buttons.map((c) => c.id)).toEqual(["c1", "c2", "c3"]);
    expect(more.map((c) => c.id)).toEqual(["c4"]);
  });
});
