import {
  type PutTimerAlertRequest,
  pauseTimer,
  resumeTimer,
  startTimer,
  stopTimer,
  type TimerShape,
} from "@fitnessflare/schema";
import { afterEach, describe, expect, it } from "vitest";
import { ApiError, UnreachableError } from "../../api/client";
import { type AlertIo, keepAlerts, noAlertFor, timerEndsAt, wantedAlerts } from "./alertKeeper";
import { keepTimer } from "./timerKeep";
import { keepClock } from "./workout/rest";

const ALEX = "0190a000-0000-7000-8000-00000000a1e1";
const ROBIN = "0190a000-0000-7000-8000-0000000b0b1e";
const W = "0190a000-0000-7000-8000-00000000f00d";
const T0 = Date.parse("2026-12-29T18:00:00.000Z");
const iso = (ms: number) => new Date(ms).toISOString();
const SIXTY: TimerShape = { kind: "as_many_rounds", seconds: 60 };

afterEach(() => localStorage.clear());

function server(fail?: "offline" | "refused", queued = true) {
  const held = new Map<string, PutTimerAlertRequest>();
  const calls: string[] = [];
  let n = 0;
  const io: AlertIo = {
    put: async (id, body) => {
      calls.push(`put ${id} ${body.kind} ${body.dueAt}`);
      if (fail === "offline") throw new UnreachableError(new Error("no connection"));
      if (fail === "refused") throw new ApiError(422, "out_of_range", "No", [], null);
      held.set(id, body);
      return queued;
    },
    remove: async (id) => {
      calls.push(`delete ${id}`);
      if (fail === "offline") throw new UnreachableError(new Error("no connection"));
      held.delete(id);
    },
    newId: () => `id-${++n}`,
  };
  return { held, calls, io };
}

function rest(endsAt: number | null, timer: unknown = null) {
  keepClock(localStorage, ALEX, {
    workoutId: W,
    rest: endsAt === null ? null : { workoutId: W, endsAt: iso(endsAt) },
    counting: {},
    restFor: {},
    timer: timer as never,
  });
}

describe("timerEndsAt", () => {
  it("is the start, the lead-in, the pause and the length; none while paused or stopped", () => {
    const record = startTimer(SIXTY, T0);
    expect(timerEndsAt(record)).toBe(T0 + 10_000 + 60_000);
    const paused = pauseTimer(record, T0 + 20_000);
    expect(timerEndsAt(paused)).toBeNull();
    expect(timerEndsAt(resumeTimer(paused, T0 + 50_000))).toBe(T0 + 100_000);
    expect(timerEndsAt(stopTimer(record, T0 + 5_000))).toBeNull();
    expect(timerEndsAt(startTimer({ kind: "for_time", capSeconds: null }, T0))).toBeNull();
  });
});

describe("wantedAlerts", () => {
  it("asks for the rest, the timer and a routine's timer, each by its end, and only the member's", () => {
    rest(T0 + 90_000, startTimer(SIXTY, T0, false));
    keepTimer(localStorage, ALEX, startTimer({ kind: "rest", seconds: 30 }, T0));
    expect(wantedAlerts(localStorage, ALEX, T0)).toEqual({
      rest: { dueAt: iso(T0 + 90_000), kind: "rest" },
      timer: { dueAt: iso(T0 + 30_000), kind: "timer" },
      routine: { dueAt: iso(T0 + 60_000), kind: "timer" },
    });
    expect(wantedAlerts(localStorage, ROBIN, T0)).toEqual({
      rest: null,
      timer: null,
      routine: null,
    });
  });

  it("asks for nothing once a rest is over", () => {
    rest(T0 - 1);
    expect(wantedAlerts(localStorage, ALEX, T0).rest).toBeNull();
  });
});

describe("keepAlerts", () => {
  it("puts a rest's alert once, moves it under the same ID, and deletes it when skipped", async () => {
    const { calls, held, io } = server();
    rest(T0 + 90_000);
    await keepAlerts(localStorage, ALEX, T0, true, io);
    await keepAlerts(localStorage, ALEX, T0 + 1_000, true, io);
    expect(calls).toEqual([`put id-1 rest ${iso(T0 + 90_000)}`]);

    rest(T0 + 120_000); // +30 s
    await keepAlerts(localStorage, ALEX, T0 + 2_000, true, io);
    expect(calls.at(-1)).toBe(`put id-1 rest ${iso(T0 + 120_000)}`);

    rest(null); // Skip
    await keepAlerts(localStorage, ALEX, T0 + 3_000, true, io);
    expect(calls.at(-1)).toBe("delete id-1");
    expect(held.size).toBe(0);
  });

  it("forgets an alert whose moment has passed without deleting it, so it is never taken back", async () => {
    const { calls, io } = server();
    rest(T0 + 90_000);
    await keepAlerts(localStorage, ALEX, T0, true, io);
    rest(null);
    await keepAlerts(localStorage, ALEX, T0 + 90_000, true, io);
    expect(calls).toEqual([`put id-1 rest ${iso(T0 + 90_000)}`]);
  });

  it("deletes a paused timer's alert and puts it again on resuming", async () => {
    const { calls, io } = server();
    const record = startTimer(SIXTY, T0);
    keepTimer(localStorage, ALEX, record);
    await keepAlerts(localStorage, ALEX, T0, true, io);
    keepTimer(localStorage, ALEX, pauseTimer(record, T0 + 20_000));
    await keepAlerts(localStorage, ALEX, T0 + 20_000, true, io);
    keepTimer(localStorage, ALEX, resumeTimer(pauseTimer(record, T0 + 20_000), T0 + 30_000));
    await keepAlerts(localStorage, ALEX, T0 + 30_000, true, io);
    expect(calls).toEqual([
      `put id-1 timer ${iso(T0 + 70_000)}`,
      "delete id-1",
      `put id-2 timer ${iso(T0 + 80_000)}`,
    ]);
  });

  it("says no connection, and puts it when a later round can", async () => {
    const offline = server("offline");
    rest(T0 + 90_000);
    await keepAlerts(localStorage, ALEX, T0, true, offline.io);
    expect(noAlertFor(localStorage, ALEX, "rest", T0)).toBe("offline");

    const back = server();
    await keepAlerts(localStorage, ALEX, T0 + 5_000, true, back.io);
    expect(back.calls).toEqual([`put id-1 rest ${iso(T0 + 90_000)}`]);
    expect(noAlertFor(localStorage, ALEX, "rest", T0)).toBeNull();
  });

  it("says it could not be set when refused, or when no phone will be sent it, and does not ask again", async () => {
    const refused = server("refused");
    rest(T0 + 90_000);
    await keepAlerts(localStorage, ALEX, T0, true, refused.io);
    await keepAlerts(localStorage, ALEX, T0 + 1_000, true, refused.io);
    expect(refused.calls).toHaveLength(1);
    expect(noAlertFor(localStorage, ALEX, "rest", T0)).toBe("failed");

    localStorage.clear();
    const unqueued = server(undefined, false);
    rest(T0 + 90_000);
    await keepAlerts(localStorage, ALEX, T0, true, unqueued.io);
    expect(noAlertFor(localStorage, ALEX, "rest", T0)).toBe("failed");
  });

  it("puts nothing with alerts off, and deletes what it had put when they are turned off", async () => {
    const { calls, io } = server();
    rest(T0 + 90_000);
    await keepAlerts(localStorage, ALEX, T0, false, io);
    expect(calls).toEqual([]);
    await keepAlerts(localStorage, ALEX, T0, true, io);
    await keepAlerts(localStorage, ALEX, T0 + 1_000, false, io);
    expect(calls).toEqual([`put id-1 rest ${iso(T0 + 90_000)}`, "delete id-1"]);
  });
});
