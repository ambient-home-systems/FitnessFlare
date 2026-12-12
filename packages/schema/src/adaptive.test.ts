import { describe, expect, it } from "vitest";
import { type AdaptiveWindow, adaptiveEstimate, adaptiveWindowRange } from "./adaptive";
import { addDays, type LocalDate } from "./dates";
import { CalculationSettings, DEFAULT_CALCULATION_SETTINGS, energyTarget } from "./energy";

// The adaptive target (T2.16, Phase 2 plan §9), against hand-worked cases:
// steady weight gives the mean intake, a steady loss adds its energy, too
// little to go on gives none, the blend and the 25% hold; a past day's
// figure does not move when a later day is logged; under 18 it is refused.

const DAY = "2026-12-01";
const { from } = adaptiveWindowRange(DAY);

/** The window's days, `n` of them from its first, each at `kcal`. */
const days = (n: number, kcal: number | ((i: number) => number)) =>
  Array.from({ length: n }, (_, i) => ({
    date: addDays(from, i),
    kcal: typeof kcal === "number" ? kcal : kcal(i),
  }));

/** A weight every other day from the window's first, starting at `kg` and moving `perDay`. */
const weights = (kg: number, perDay: number, every = 2) =>
  Array.from({ length: Math.ceil(28 / every) }, (_, k) => ({
    date: addDays(from, k * every),
    kg: kg + perDay * k * every,
  }));

describe("the window", () => {
  it("is the 28 days before the day, the day left out", () => {
    expect(adaptiveWindowRange(DAY)).toEqual({ from: "2026-11-03", to: "2026-11-30" });
  });
});

describe("the estimate", () => {
  it("is the mean intake when the weight holds steady", () => {
    const result = adaptiveEstimate(
      DAY,
      { days: days(28, 2400), weights: weights(80, 0) },
      2200,
      1700,
    );
    expect(result).toMatchObject({
      kind: "estimate",
      have: { days: 28, weights: 14, spanDays: 26 },
      meanKcal: 2400,
      kgPerWeek: 0,
      estimateKcal: 2400,
      share: 1,
      usedKcal: 2400,
      held: false,
    });
  });

  it("adds a steady loss's energy: 0.1 kg a day is 770 kcal a day", () => {
    const result = adaptiveEstimate(
      DAY,
      { days: days(28, 2000), weights: weights(80, -0.1) },
      2500,
      1700,
    );
    if (result.kind !== "estimate") throw new Error("expected an estimate");
    expect(result.kgPerWeek).toBeCloseTo(-0.7, 10);
    expect(result.trendKcal).toBeCloseTo(770, 8);
    // 2000 + 770
    expect(result.estimateKcal).toBeCloseTo(2770, 8);
    expect(result.usedKcal).toBeCloseTo(2770, 8);
  });

  it("takes away a gain's energy", () => {
    const result = adaptiveEstimate(
      DAY,
      { days: days(28, 3000), weights: weights(70, 0.05) },
      2600,
      1600,
    );
    if (result.kind !== "estimate") throw new Error("expected an estimate");
    // 3000 − 0.05 × 7700 = 2615
    expect(result.estimateKcal).toBeCloseTo(2615, 8);
  });

  it("gives none with too little to go on, and says what it has", () => {
    // 19 logged days, under 20.
    expect(
      adaptiveEstimate(DAY, { days: days(19, 2000), weights: weights(80, 0) }, 2200, 1700),
    ).toEqual({ kind: "notEnough", have: { days: 19, weights: 14, spanDays: 26 } });
    // Five weights, under six.
    expect(
      adaptiveEstimate(
        DAY,
        { days: days(28, 2000), weights: weights(80, 0, 2).slice(0, 5) },
        2200,
        1700,
      ),
    ).toEqual({ kind: "notEnough", have: { days: 28, weights: 5, spanDays: 8 } });
    // Seven weights over 13 days, under 14.
    const close = Array.from({ length: 7 }, (_, i) => ({
      date: addDays(from, 10 + i * 2) as LocalDate,
      kg: 80,
    }));
    const result = adaptiveEstimate(DAY, { days: days(28, 2000), weights: close }, 2200, 1700);
    expect(result).toEqual({ kind: "notEnough", have: { days: 28, weights: 7, spanDays: 12 } });
  });

  it("leaves out a day logged at under half of resting energy", () => {
    // Resting 1700: a day of 849 does not count, one of 850 does.
    const window: AdaptiveWindow = {
      days: days(28, (i) => (i < 21 ? 2100 : i < 27 ? 849 : 850)),
      weights: weights(80, 0),
    };
    const result = adaptiveEstimate(DAY, window, 2100, 1700);
    if (result.kind !== "estimate") throw new Error("expected an estimate");
    expect(result.have.days).toBe(22);
    // (21 × 2100 + 850) / 22
    expect(result.meanKcal).toBeCloseTo((21 * 2100 + 850) / 22, 10);
  });

  it("blends toward the estimate as the window fills", () => {
    // 21 days that count: 21/28 = 75% the estimate.
    const result = adaptiveEstimate(
      DAY,
      { days: days(21, 2400), weights: weights(80, 0) },
      2000,
      1600,
    );
    if (result.kind !== "estimate") throw new Error("expected an estimate");
    expect(result.share).toBe(0.75);
    // 2000 × 0.25 + 2400 × 0.75
    expect(result.blendKcal).toBe(2300);
    expect(result.usedKcal).toBe(2300);
  });

  it("holds the figure used within 25% of the formula's, either way", () => {
    const high = adaptiveEstimate(
      DAY,
      { days: days(28, 3500), weights: weights(80, 0) },
      2000,
      1600,
    );
    expect(high).toMatchObject({ blendKcal: 3500, usedKcal: 2500, held: true });
    const low = adaptiveEstimate(DAY, { days: days(28, 1200), weights: weights(80, 0) }, 2000, 900);
    expect(low).toMatchObject({ blendKcal: 1200, usedKcal: 1500, held: true });
  });

  it("does not move when a later day is logged", () => {
    const window: AdaptiveWindow = { days: days(28, 2300), weights: weights(80, -0.05) };
    const before = adaptiveEstimate(DAY, window, 2200, 1700);
    const later: AdaptiveWindow = {
      days: [...window.days, { date: DAY, kcal: 5000 }, { date: addDays(DAY, 3), kcal: 100 }],
      weights: [...window.weights, { date: addDays(DAY, 1), kg: 60 }],
    };
    expect(adaptiveEstimate(DAY, later, 2200, 1700)).toEqual(before);
  });
});

// ---------------------------------------------------------------------------
// In the energy target.

const window: AdaptiveWindow = { days: days(28, 2400), weights: weights(80, 0) };

const target = (settings: Partial<CalculationSettings>, birthDate = "1990-01-01") =>
  energyTarget({
    day: DAY,
    birthDate,
    sex: "male",
    heightCm: 180,
    weightKg: 80,
    bodyFatPercent: null,
    settings: { ...DEFAULT_CALCULATION_SETTINGS, ...settings },
    adaptive: window,
    measuredResting: { date: "2026-10-01", kcal: 1900 },
  });

function calculated(result: ReturnType<typeof energyTarget>) {
  if (result.calculation.kind !== "calculated") throw new Error("expected a calculation");
  return result.calculation;
}

describe("in the energy target", () => {
  it("is off unless chosen: the formula's figure is used", () => {
    const result = calculated(target({}));
    expect(result.adaptive).toBeNull();
    expect(result.expenditure).toBe(result.activity.kcal);
    expect(result.resting.measured).toBeNull();
  });

  it("puts the figure used under the goal mode, which applies after it as before", () => {
    // Mifflin, 36 years: 10 × 80 + 6.25 × 180 − 5 × 36 + 5 = 1750; sitting, 2100.
    const result = calculated(target({ expenditure: "adaptive", mode: "loseGently" }));
    expect(result.activity.kcal).toBe(2100);
    expect(result.adaptive).toMatchObject({ kind: "estimate", usedKcal: 2400 });
    expect(result.expenditure).toBe(2400);
    // 2400 less 10%
    expect(result.goal.kcal).toBe(2160);
  });

  it("uses the formula with too little to go on, and says so", () => {
    const result = calculated(
      energyTarget({
        day: DAY,
        birthDate: "1990-01-01",
        sex: "male",
        heightCm: 180,
        weightKg: 80,
        bodyFatPercent: null,
        settings: { ...DEFAULT_CALCULATION_SETTINGS, expenditure: "adaptive" },
        adaptive: { days: days(10, 2400), weights: [] },
      }),
    );
    expect(result.adaptive?.kind).toBe("notEnough");
    expect(result.expenditure).toBe(2100);
  });

  it("uses a measured resting energy from the 90 days before, and the formula once it has run out", () => {
    const used = calculated(target({ measuredResting: true }));
    expect(used.resting.measured).toEqual({
      kind: "used",
      date: "2026-10-01",
      kcal: 1900,
      formulaKcal: 1750,
    });
    expect(used.resting.kcal).toBe(1900);
    expect(used.activity.kcal).toBe(1900 * 1.2);

    const old = calculated(
      energyTarget({
        day: DAY,
        birthDate: "1990-01-01",
        sex: "male",
        heightCm: 180,
        weightKg: 80,
        bodyFatPercent: null,
        settings: { ...DEFAULT_CALCULATION_SETTINGS, measuredResting: true },
        measuredResting: { date: addDays(DAY, -91), kcal: 1900 },
      }),
    );
    expect(old.resting.measured).toEqual({ kind: "ranOut", date: addDays(DAY, -91) });
    expect(old.resting.kcal).toBe(1750);
  });

  it("is refused under 18, and the rule holds both off", () => {
    const result = target({ expenditure: "adaptive", measuredResting: true }, "2010-06-01");
    expect(result.under18).toBe(true);
    expect(result.held).toEqual(expect.arrayContaining(["expenditure", "measured"]));
    const calc = calculated(result);
    expect(calc.adaptive).toBeNull();
    expect(calc.resting.measured).toBeNull();
  });

  it("reads settings saved before it as the formula", () => {
    const { expenditure: _e, measuredResting: _m, ...before } = DEFAULT_CALCULATION_SETTINGS;
    expect(CalculationSettings.parse(before)).toEqual(DEFAULT_CALCULATION_SETTINGS);
  });
});
