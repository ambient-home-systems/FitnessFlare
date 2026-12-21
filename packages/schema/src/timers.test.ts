import { describe, expect, it } from "vitest";
import {
  nextChangeAt,
  pauseTimer,
  resumeTimer,
  skipLeadIn,
  startTimer,
  stopTimer,
  TimedResult,
  TimerRecord,
  TimerShape,
  timerLength,
  timerResult,
  timerState,
} from "./timers";

const T0 = 1_800_000_000_000;
const at = (seconds: number) => T0 + seconds * 1000;

describe("a timer's length", () => {
  it("is worked out for each kind", () => {
    // 8 × 20 + 7 × 10: no rest after the last round.
    expect(timerLength({ kind: "intervals", workSeconds: 20, restSeconds: 10, rounds: 8 })).toBe(
      230,
    );
    expect(timerLength({ kind: "every_minute", rounds: 10, roundSeconds: 60 })).toBe(600);
    expect(timerLength({ kind: "every_minute", rounds: 10, roundSeconds: 90 })).toBe(900);
    expect(timerLength({ kind: "as_many_rounds", seconds: 720 })).toBe(720);
    expect(timerLength({ kind: "for_time", capSeconds: null })).toBeNull();
    expect(timerLength({ kind: "rest", seconds: 90 })).toBe(90);
    expect(
      timerLength({
        kind: "steps",
        steps: [
          { name: "Run", seconds: 30 },
          { name: "Walk", seconds: 45 },
        ],
      }),
    ).toBe(75);
  });
});

describe("a timer's state, worked out from the clock", () => {
  const intervals = startTimer(
    { kind: "intervals", workSeconds: 20, restSeconds: 10, rounds: 8 },
    T0,
    false,
  );

  it("follows intervals through work and rest", () => {
    expect(timerState(intervals, at(0))).toMatchObject({
      phase: "work",
      round: 1,
      phaseLeftSeconds: 20,
    });
    expect(timerState(intervals, at(25))).toMatchObject({
      phase: "rest",
      round: 1,
      phaseLeftSeconds: 5,
    });
    expect(timerState(intervals, at(30))).toMatchObject({
      phase: "work",
      round: 2,
      phaseLeftSeconds: 20,
    });
    // Round 8 starts at 7 × 30 = 210; 225 is 15 into it.
    expect(timerState(intervals, at(225))).toMatchObject({
      phase: "work",
      round: 8,
      phaseLeftSeconds: 5,
    });
    expect(timerState(intervals, at(230))).toMatchObject({
      phase: "done",
      finished: true,
      round: 8,
      elapsedSeconds: 230,
      totalLeftSeconds: 0,
    });
    // Long after its end it reads the same as at its end.
    expect(timerState(intervals, at(99_999))).toEqual(timerState(intervals, at(230)));
  });

  it("is the same however often it is asked", () => {
    const once = timerState(intervals, at(137.4));
    for (let ms = T0; ms <= at(137.4); ms += 97) timerState(intervals, ms);
    expect(timerState(intervals, at(137.4))).toEqual(once);
    // And it never goes backwards: asked every 250 ms, the elapsed seconds only rise.
    let before = -1;
    for (let ms = T0; ms <= at(240); ms += 250) {
      const now = timerState(intervals, ms).elapsedSeconds;
      expect(now).toBeGreaterThanOrEqual(before);
      before = now;
    }
  });

  it("leaves out the time paused", () => {
    const paused = pauseTimer(intervals, at(10));
    expect(timerState(paused, at(50))).toMatchObject({
      paused: true,
      elapsedSeconds: 10,
      phase: "work",
    });
    const resumed = resumeTimer(paused, at(70));
    // 80 on the clock, 60 of it paused: 20 run, the start of round 1's rest.
    expect(timerState(resumed, at(80))).toMatchObject({
      paused: false,
      elapsedSeconds: 20,
      phase: "rest",
    });
    // Pausing twice, or resuming a running timer, changes nothing.
    expect(pauseTimer(paused, at(20))).toBe(paused);
    expect(resumeTimer(resumed, at(90))).toBe(resumed);
  });

  it("stops where it is, and a paused timer where it was paused", () => {
    const stopped = stopTimer(intervals, at(42));
    expect(timerState(stopped, at(500))).toMatchObject({
      finished: true,
      elapsedSeconds: 42,
      phase: "done",
    });
    const pausedThenStopped = stopTimer(pauseTimer(intervals, at(12)), at(300));
    expect(timerState(pausedThenStopped, at(900)).elapsedSeconds).toBe(12);
  });

  it("starts a round each minute", () => {
    const record = startTimer({ kind: "every_minute", rounds: 10, roundSeconds: 60 }, T0, false);
    expect(timerState(record, at(61))).toMatchObject({
      phase: "work",
      round: 2,
      rounds: 10,
      phaseLeftSeconds: 59,
    });
    expect(timerState(record, at(599))).toMatchObject({ round: 10, phaseLeftSeconds: 1 });
    expect(timerState(record, at(600))).toMatchObject({ phase: "done", round: 10, finished: true });
  });

  it("counts down as many rounds as possible", () => {
    const record = startTimer({ kind: "as_many_rounds", seconds: 720 }, T0, false);
    expect(timerState(record, at(100))).toMatchObject({
      phase: "work",
      totalLeftSeconds: 620,
      rounds: null,
    });
  });

  it("runs a stopwatch with no cap for as long as it is left, and ends one with a cap there", () => {
    const open = startTimer({ kind: "for_time", capSeconds: null }, T0, false);
    expect(timerState(open, at(3600))).toMatchObject({
      phase: "running",
      elapsedSeconds: 3600,
      finished: false,
      totalLeftSeconds: null,
    });
    const capped = startTimer({ kind: "for_time", capSeconds: 600 }, T0, false);
    expect(timerState(capped, at(700))).toMatchObject({
      finished: true,
      capped: true,
      elapsedSeconds: 600,
    });
    expect(timerState(stopTimer(capped, at(500)), at(700))).toMatchObject({
      finished: true,
      capped: false,
    });
  });

  it("walks a timer of steps", () => {
    const record = startTimer(
      {
        kind: "steps",
        steps: [
          { name: "Run", seconds: 30 },
          { name: "Walk", seconds: 45 },
          { name: "Stretch", seconds: 15 },
        ],
      },
      T0,
      false,
    );
    expect(timerState(record, at(29))).toMatchObject({
      round: 1,
      phaseLeftSeconds: 1,
      step: { name: "Run" },
    });
    expect(timerState(record, at(30))).toMatchObject({
      round: 2,
      phaseLeftSeconds: 45,
      step: { name: "Walk" },
    });
    // 30 + 45 = 75; 89 is 14 into the last step.
    expect(timerState(record, at(89))).toMatchObject({
      round: 3,
      phaseLeftSeconds: 1,
      step: { name: "Stretch" },
    });
    expect(timerState(record, at(90))).toMatchObject({ phase: "done", finished: true });
  });

  it("counts down a rest", () => {
    const record = startTimer({ kind: "rest", seconds: 90 }, T0, false);
    expect(timerState(record, at(30.9))).toMatchObject({ phase: "rest", phaseLeftSeconds: 60 });
  });
});

describe("the lead-in", () => {
  const shape = { kind: "intervals", workSeconds: 20, restSeconds: 10, rounds: 8 } as const;

  it("counts ten seconds down before the first round, then runs as if started after it", () => {
    const record = startTimer(shape, T0);
    expect(timerState(record, at(0))).toMatchObject({
      phase: "lead_in",
      phaseLeftSeconds: 10,
      elapsedSeconds: 0,
    });
    expect(timerState(record, at(9.2))).toMatchObject({ phase: "lead_in", phaseLeftSeconds: 1 });
    expect(timerState(record, at(10))).toMatchObject({
      phase: "work",
      round: 1,
      phaseLeftSeconds: 20,
    });
    expect(timerState(record, at(35))).toMatchObject({
      phase: "rest",
      round: 1,
      phaseLeftSeconds: 5,
    });
    expect(nextChangeAt(record, at(3))).toBe(at(10));
  });

  it("is skipped at once, and skipping after it changes nothing", () => {
    const skipped = skipLeadIn(startTimer(shape, T0), at(4));
    expect(timerState(skipped, at(4))).toMatchObject({ phase: "work", phaseLeftSeconds: 20 });
    expect(timerState(skipped, at(29))).toMatchObject({ phase: "rest", phaseLeftSeconds: 5 });
    expect(skipLeadIn(skipped, at(30))).toBe(skipped);
  });

  it("is not part of a rest", () => {
    expect(timerState(startTimer({ kind: "rest", seconds: 90 }, T0), at(0)).phase).toBe("rest");
  });
});

describe("a finished timer's result", () => {
  it("counts the rounds or steps finished", () => {
    const intervals = startTimer(
      { kind: "intervals", workSeconds: 20, restSeconds: 10, rounds: 8 },
      T0,
      false,
    );
    expect(timerResult(intervals, at(230))).toEqual({ kind: "rounds", rounds: 8, reps: null });
    // Ended 75 s in, in round 3's work: 2 rounds finished. Ended 85 s in, resting after round 3's work: 3.
    expect(timerResult(stopTimer(intervals, at(75)), at(100))).toEqual({
      kind: "rounds",
      rounds: 2,
      reps: null,
    });
    expect(timerResult(stopTimer(intervals, at(85)), at(100))).toEqual({
      kind: "rounds",
      rounds: 3,
      reps: null,
    });
    const minutes = startTimer({ kind: "every_minute", rounds: 10, roundSeconds: 60 }, T0, false);
    expect(timerResult(stopTimer(minutes, at(250)), at(300))).toEqual({
      kind: "rounds",
      rounds: 4,
      reps: null,
    });
    const steps = startTimer(
      {
        kind: "steps",
        steps: [
          { name: "Run", seconds: 30 },
          { name: "Walk", seconds: 45 },
        ],
      },
      T0,
      false,
    );
    expect(timerResult(steps, at(75))).toEqual({ kind: "rounds", rounds: 2, reps: null });
    expect(timerResult(stopTimer(steps, at(40)), at(75))).toEqual({
      kind: "rounds",
      rounds: 1,
      reps: null,
    });
  });

  it("gives the time for time, and the cap reached with the reps to type", () => {
    const capped = startTimer({ kind: "for_time", capSeconds: 600 }, T0, false);
    expect(timerResult(stopTimer(capped, at(512.7)), at(700))).toEqual({
      kind: "time",
      seconds: 512,
    });
    expect(timerResult(capped, at(700))).toEqual({ kind: "capped", reps: 0 });
    const amrap = startTimer({ kind: "as_many_rounds", seconds: 720 }, T0, false);
    expect(timerResult(amrap, at(720))).toEqual({ kind: "rounds", rounds: 0, reps: 0 });
  });
});

describe("the next change", () => {
  it("is the moment the phase ends, for the tone", () => {
    const record = startTimer(
      { kind: "intervals", workSeconds: 20, restSeconds: 10, rounds: 8 },
      T0,
      false,
    );
    // 25.5 s in: resting, which ends at 30.
    expect(nextChangeAt(record, at(25.5))).toBe(at(30));
    // Paused for a minute from 10 s: the first work phase now ends at 80.
    const resumed = resumeTimer(pauseTimer(record, at(10)), at(70));
    expect(nextChangeAt(resumed, at(71))).toBe(at(80));
  });

  it("is none while paused, once finished, or for an open stopwatch", () => {
    const record = startTimer({ kind: "rest", seconds: 90 }, T0, false);
    expect(nextChangeAt(pauseTimer(record, at(5)), at(6))).toBeNull();
    expect(nextChangeAt(record, at(95))).toBeNull();
    expect(
      nextChangeAt(startTimer({ kind: "for_time", capSeconds: null }, T0, false), at(5)),
    ).toBeNull();
  });
});

describe("the shapes", () => {
  it("validate a kept record and a timed result", () => {
    const record = startTimer({ kind: "every_minute", rounds: 10, roundSeconds: 60 }, T0, false);
    expect(TimerRecord.parse(record)).toEqual(record);
    expect(TimedResult.parse({ kind: "rounds", rounds: 7, reps: 12 })).toBeTruthy();
    expect(TimedResult.parse({ kind: "time", seconds: 612.4 })).toBeTruthy();
    expect(TimedResult.parse({ kind: "capped", reps: 14 })).toBeTruthy();
  });

  it("refuse a timer past its ranges: rounds, spans, steps and its whole length", () => {
    expect(
      TimerShape.safeParse({ kind: "intervals", workSeconds: 20, restSeconds: 10, rounds: 101 })
        .success,
    ).toBe(false);
    expect(
      TimerShape.safeParse({ kind: "intervals", workSeconds: 4, restSeconds: 10, rounds: 8 })
        .success,
    ).toBe(false);
    expect(
      TimerShape.safeParse({ kind: "every_minute", rounds: 10, roundSeconds: 45 }).success,
    ).toBe(false);
    // 100 rounds of an hour's work is far past six hours.
    expect(
      TimerShape.safeParse({ kind: "intervals", workSeconds: 3600, restSeconds: 5, rounds: 100 })
        .success,
    ).toBe(false);
    expect(TimerShape.safeParse({ kind: "as_many_rounds", seconds: 6 * 3600 }).success).toBe(true);
    expect(TimerShape.safeParse({ kind: "as_many_rounds", seconds: 6 * 3600 + 1 }).success).toBe(
      false,
    );
  });

  it("refuse a timer of no rounds, no steps, or a step of no time", () => {
    expect(
      TimerShape.safeParse({ kind: "intervals", workSeconds: 20, restSeconds: 10, rounds: 0 })
        .success,
    ).toBe(false);
    expect(TimerShape.safeParse({ kind: "steps", steps: [] }).success).toBe(false);
    expect(
      TimerShape.safeParse({ kind: "steps", steps: [{ name: "Run", seconds: 0 }] }).success,
    ).toBe(false);
  });
});
