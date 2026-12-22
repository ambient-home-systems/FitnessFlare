import {
  DEFAULT_SETTINGS,
  PutWorkoutRequest,
  type Routine,
  startTimer,
  stopTimer,
  timerLength,
} from "@fitnessflare/schema";
import { alexMe, catalogSummaries, ownExercises } from "@fitnessflare/schema/fixtures";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { markSignedIn } from "../../api/session";
import { memoryWorkoutBackend, setWorkoutStore, WorkoutStore } from "../../api/workoutStore";
import { strings } from "../../strings";
import { renderAt, type StubAnswer, stubApi } from "../../test-utils";
import { timedWorkout, timerEndAt } from "./TimerPages";
import { STARTING_SHAPES } from "./TimerScreens";
import { keepTimer, readTimer } from "./timerKeep";
import { draftFromRoutine, emptyDraft } from "./workout/live";

// T3.15's checks of the timers on real data: a timer kept on the phone is
// found again at the round it truly reached, one that ended while away says
// when, Log it keeps a timed workout on the phone for the sender, and a
// routine with a timer starts a timed workout.

const P = `/profiles/${alexMe.member.id}`;
const ok = (body: unknown): StubAnswer => ({ status: 200, body });
const t = strings.timers;
const S = 1000;

const answers = {
  "GET /me": ok(alexMe),
  [`GET ${P}/settings`]: ok({ settings: DEFAULT_SETTINGS, version: 0 }),
  [`GET ${P}/catalog/exercises`]: ok({ exercises: catalogSummaries }),
  [`GET ${P}/exercises`]: ok({ exercises: ownExercises }),
  [`GET ${P}/exercise-settings`]: ok({ settings: [] }),
  [`GET ${P}/routines`]: ok({ routines: [] }),
  [`GET ${P}/training-plans`]: ok({ plans: [] }),
  [`GET ${P}/workouts`]: ok({ workouts: [] }),
};

let store: WorkoutStore;
beforeEach(() => {
  store = new WorkoutStore(memoryWorkoutBackend());
  setWorkoutStore(store);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  setWorkoutStore(null);
  markSignedIn();
  localStorage.clear();
});

describe("a logged timer as a workout", () => {
  it("is a finished timed workout the server's schema takes, from the end of its lead-in", () => {
    const record = stopTimer(startTimer(STARTING_SHAPES.intervals, 1_000_000), 1_000_000 + 130 * S);
    const draft = timedWorkout({
      id: "0193f1e2-0000-7000-8000-000000000001",
      record,
      result: { kind: "rounds", rounds: 2, reps: null },
      note: "Hot day",
      date: "2026-12-22",
    });
    expect(draft.workout).toMatchObject({
      kind: "timed",
      name: t.kinds.intervals,
      startedAt: new Date(1_010_000).toISOString(),
      endedAt: new Date(1_130_000).toISOString(),
      result: { kind: "rounds", rounds: 2, reps: null },
      note: "Hot day",
    });
    expect(
      PutWorkoutRequest.safeParse({ workout: draft.workout, exercises: [], sets: [] }).success,
    ).toBe(true);
  });

  it("ends a timer that ran out at its length, pauses added", () => {
    const record = { ...startTimer(STARTING_SHAPES.as_many_rounds, 0), pausedMs: 30 * S };
    expect(timerEndAt(record)).toBe(10 * S + 30 * S + (timerLength(record.shape) ?? 0) * S);
  });
});

describe("a routine with a timer", () => {
  it("starts a workout of the timed kind; one without stays strength", () => {
    const routine = {
      id: "0193f1e2-0000-7000-8000-0000000000aa",
      name: "Conditioning",
      note: null,
      items: [],
      timer: STARTING_SHAPES.intervals,
      archived: false,
      version: 1,
    } as unknown as Routine;
    const base = emptyDraft({
      id: "0193f1e2-0000-7000-8000-0000000000ab",
      name: "Evening workout",
      date: "2026-12-22",
      startedAt: "2026-12-22T18:00:00.000Z",
    });
    const make = (timer: Routine["timer"]) =>
      draftFromRoutine({
        routine: { ...routine, timer },
        base,
        pastOf: () => ({ workouts: [] }) as never,
        stepOf: () => 2.5,
        suggest: false,
        newId: () => crypto.randomUUID(),
      }).workout.kind;
    expect(make(STARTING_SHAPES.intervals)).toBe("timed");
    expect(make(null)).toBe("strength");
  });
});

describe("the Timers place", () => {
  it("starts a timer from its set-up and keeps it on the phone", async () => {
    stubApi(answers);
    await renderAt("/training/timers?kind=intervals");
    fireEvent.click(await screen.findByRole("button", { name: t.start }));
    expect(await screen.findByText(t.leadIn)).toBeTruthy();
    const kept = readTimer(localStorage, alexMe.member.id);
    expect(kept?.shape).toEqual(STARTING_SHAPES.intervals);
    expect(kept?.leadInMs).toBe(10 * S);
  });

  it("finds a timer left running at the round it truly reached", async () => {
    // 40 s work and 20 s rest: 75 s after the lead-in is round 2, 25 s into its work.
    const now = Date.now();
    keepTimer(
      localStorage,
      alexMe.member.id,
      startTimer(STARTING_SHAPES.intervals, now - 10 * S - 75 * S),
    );
    stubApi(answers);
    await renderAt("/training/timers");
    expect(await screen.findByText(t.foundAgain)).toBeTruthy();
    expect(screen.getByText(t.roundOf(2, 8))).toBeTruthy();
    expect(screen.getByTestId("timer-phase").textContent).toBe(t.phases.work);
  });

  it("says when a timer ended while away, and Log it keeps a timed workout to send", async () => {
    const now = Date.now();
    const length = timerLength(STARTING_SHAPES.intervals) ?? 0;
    keepTimer(
      localStorage,
      alexMe.member.id,
      startTimer(STARTING_SHAPES.intervals, now - 10 * S - length * S - 20 * 60 * S),
    );
    stubApi(answers);
    await renderAt("/training/timers");
    expect(await screen.findByText(t.doneTitle)).toBeTruthy();
    expect(screen.getByText(/^Ended at /)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: t.logIt }));
    expect(await screen.findByText(t.logged)).toBeTruthy();
    await waitFor(() => expect(readTimer(localStorage, alexMe.member.id)).toBeNull());
    const [kept] = (await store.list(alexMe.member.id)) ?? [];
    expect(kept?.workout).toMatchObject({
      kind: "timed",
      result: { kind: "rounds", rounds: 8, reps: null },
    });
    expect(kept?.workout.endedAt).not.toBeNull();
  });

  it("logs nothing on Done, and lets the timer go", async () => {
    keepTimer(
      localStorage,
      alexMe.member.id,
      stopTimer(startTimer(STARTING_SHAPES.steps, Date.now() - 100 * S), Date.now() - 30 * S),
    );
    stubApi(answers);
    await renderAt("/training/timers");
    expect(await screen.findByText(t.endedEarly)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: t.done }));
    await waitFor(() => expect(readTimer(localStorage, alexMe.member.id)).toBeNull());
    expect(await store.list(alexMe.member.id)).toEqual([]);
    expect(await screen.findByText(t.kinds.as_many_rounds)).toBeTruthy();
  });
});
