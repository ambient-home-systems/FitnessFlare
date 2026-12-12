import { describe, expect, it } from "vitest";
import { runTrial, trialHistories } from "./adaptive";

// The trial's outcome (T2.16, Phase 2 plan §9), held so a change to the
// estimate that makes it worse on these invented histories is seen. The
// bounds are a little wider than what the trial gave on 12 Dec 2026.
function historyOf(key: string) {
  const history = trialHistories().find((h) => h.key === key);
  if (!history) throw new Error(`no history ${key}`);
  return history;
}

function gaps(key: string) {
  const weeks = runTrial(historyOf(key));
  const estimated = weeks.filter((w) => w.estimate.kind === "estimate");
  const off = estimated.map((w) => Math.abs(w.used - w.expenditure));
  return {
    weeks: weeks.length,
    estimated: estimated.length,
    mean: off.reduce((a, b) => a + b, 0) / Math.max(1, off.length),
    worst: Math.max(0, ...off),
  };
}

describe("the adaptive trial", () => {
  it("makes the same histories every time", () => {
    expect(JSON.stringify(trialHistories())).toBe(JSON.stringify(trialHistories()));
  });

  it.each(["steady", "loss", "gain", "change"])(
    "comes within 60 kcal on average, 200 at worst, on a tidy history (%s)",
    (key) => {
      const g = gaps(key);
      expect(g.estimated).toBe(g.weeks);
      expect(g.mean).toBeLessThan(60);
      expect(g.worst).toBeLessThan(200);
    },
  );

  it("does better than the formula's 200 kcal even with a wandering scale", () => {
    const g = gaps("scale");
    expect(g.mean).toBeLessThan(120);
    expect(g.worst).toBeLessThan(320);
  });

  it("keeps the formula for most weeks when a third of days are missed", () => {
    const g = gaps("missed");
    expect(g.estimated).toBeLessThan(g.weeks / 2 + 1);
    expect(g.mean).toBeLessThan(80);
  });

  it("reads low when days are half logged: the known weakness", () => {
    const weeks = runTrial(historyOf("half"));
    for (const w of weeks) expect(w.used).toBeLessThan(w.expenditure);
  });
});
