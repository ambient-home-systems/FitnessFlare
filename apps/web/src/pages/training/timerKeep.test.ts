import { startTimer, stopTimer } from "@fitnessflare/schema";
import { afterEach, describe, expect, it } from "vitest";
import { STARTING_SHAPES } from "./TimerScreens";
import {
  keepLastShape,
  keepTimer,
  keepTimerFor,
  readLastShapes,
  readTimer,
  readTimerFor,
} from "./timerKeep";

// The timer kept on the phone (T3.15): under each member's own ID, read back
// whole, and nothing that does not read as a timer is drawn.

const ALEX = "alex";
const ROBIN = "robin";

afterEach(() => localStorage.clear());

describe("the running timer", () => {
  it("is kept under the member's ID and read back as it was", () => {
    const record = startTimer(STARTING_SHAPES.intervals, 1_000_000);
    keepTimer(localStorage, ALEX, record);
    expect(readTimer(localStorage, ALEX)).toEqual(record);
    // Another member on the same phone has none.
    expect(readTimer(localStorage, ROBIN)).toBeNull();
  });

  it("is let go with null", () => {
    keepTimer(localStorage, ALEX, stopTimer(startTimer(STARTING_SHAPES.steps, 5), 50_000));
    keepTimer(localStorage, ALEX, null);
    expect(readTimer(localStorage, ALEX)).toBeNull();
  });

  it("reads nothing from what is not a timer", () => {
    localStorage.setItem(`fitnessflare.timer.${ALEX}`, "{not json");
    expect(readTimer(localStorage, ALEX)).toBeNull();
    localStorage.setItem(`fitnessflare.timer.${ALEX}`, JSON.stringify({ shape: { kind: "x" } }));
    expect(readTimer(localStorage, ALEX)).toBeNull();
  });
});

describe("a run program session's timer (T3.25)", () => {
  it("is kept with its session, and a timer kept another way has none", () => {
    const record = startTimer(STARTING_SHAPES.steps, 1_000_000);
    keepTimerFor(localStorage, ALEX, record, { program: "first_5k", session: "3-1" });
    expect(readTimerFor(localStorage, ALEX)).toEqual({ program: "first_5k", session: "3-1" });
    expect(readTimerFor(localStorage, ROBIN)).toBeNull();
    keepTimer(localStorage, ALEX, record);
    expect(readTimerFor(localStorage, ALEX)).toBeNull();
  });

  it("goes with its timer", () => {
    keepTimerFor(localStorage, ALEX, startTimer(STARTING_SHAPES.steps, 5), {
      program: "first_5k",
      session: "3-1",
    });
    keepTimerFor(localStorage, ALEX, null, { program: "first_5k", session: "3-1" });
    expect(readTimerFor(localStorage, ALEX)).toBeNull();
  });
});

describe("the last set-up of each kind", () => {
  it("remembers each kind's last, a member at a time", () => {
    const intervals = { ...STARTING_SHAPES.intervals, rounds: 12 };
    keepLastShape(localStorage, ALEX, intervals);
    keepLastShape(localStorage, ALEX, STARTING_SHAPES.for_time);
    expect(readLastShapes(localStorage, ALEX)).toEqual({
      intervals,
      for_time: STARTING_SHAPES.for_time,
    });
    expect(readLastShapes(localStorage, ROBIN)).toEqual({});
  });

  it("drops a kept shape filed under the wrong kind or out of range", () => {
    localStorage.setItem(
      `fitnessflare.timerShapes.${ALEX}`,
      JSON.stringify({
        intervals: STARTING_SHAPES.every_minute,
        steps: { kind: "steps", steps: [] },
        as_many_rounds: STARTING_SHAPES.as_many_rounds,
      }),
    );
    expect(readLastShapes(localStorage, ALEX)).toEqual({
      as_many_rounds: STARTING_SHAPES.as_many_rounds,
    });
  });
});
