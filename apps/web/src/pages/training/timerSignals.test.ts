import { pauseTimer, startTimer } from "@fitnessflare/schema";
import { describe, expect, it } from "vitest";
import { toneDue } from "./timerSignals";

// When a timer's tone is due (T3.15; feature spec §51): a short one at each
// change of span, a longer one at the end, and none for a change that passed
// while the app was away.

const S = 1000;
const shape = { kind: "intervals" as const, workSeconds: 20, restSeconds: 10, rounds: 2 };
const start = 1_000_000;
// Lead-in of 10 s: work 10–30 s, rest 30–40 s, work 40–60 s, end at 60 s.
const record = startTimer(shape, start);

describe("toneDue", () => {
  it("first finds the next change, then plays a short tone at it", () => {
    const first = toneDue(record, null, start + 2 * S);
    expect(first).toEqual({ play: null, due: start + 10 * S });
    const atLeadInEnd = toneDue(record, first.due, start + 10 * S + 200);
    expect(atLeadInEnd.play).toBe("short");
    expect(atLeadInEnd.due).toBe(start + 30 * S);
  });

  it("plays the long tone at the end, and nothing after", () => {
    const atEnd = toneDue(record, start + 60 * S, start + 60 * S + 100);
    expect(atEnd).toEqual({ play: "long", due: null });
    expect(toneDue(record, atEnd.due, start + 70 * S)).toEqual({ play: null, due: null });
  });

  it("does not play a change that passed while the app was away", () => {
    const back = toneDue(record, start + 30 * S, start + 45 * S);
    expect(back.play).toBeNull();
    expect(back.due).toBe(start + 60 * S);
  });

  it("is quiet while paused", () => {
    const paused = pauseTimer(record, start + 15 * S);
    expect(toneDue(paused, null, start + 20 * S)).toEqual({ play: null, due: null });
  });
});
