import { describe, expect, it } from "vitest";
import {
  ended,
  endsAt,
  goneSeconds,
  keepTimer,
  pause,
  readTimer,
  resume,
  stateOf,
  type TimerRecord,
} from "./timer";

const START = Date.parse("2026-11-30T12:00:00Z");
const min = (n: number) => n * 60_000;

function timer(fields: Partial<TimerRecord> = {}): TimerRecord {
  return {
    kind: "meditation",
    length: 10,
    startedAt: START,
    pausedAt: null,
    pausedMs: 0,
    date: "2026-11-30",
    time: "12:00",
    ...fields,
  };
}

describe("the timer (feature spec §26.2)", () => {
  it("works the time gone out from the clock, paused time left out", () => {
    const paused = pause(timer(), START + min(3));
    expect(goneSeconds(paused, START + min(30))).toBe(180);
    const again = resume(paused, START + min(8));
    expect(goneSeconds(again, START + min(9))).toBe(240);
    expect(endsAt(again)).toBe(START + min(15));
  });

  it("is done at its set length, even when the phone slept past it", () => {
    const state = stateOf(timer(), START + min(47), true);
    expect(state).toEqual({
      step: "done",
      date: "2026-11-30",
      session: { minutes: 10, kind: "meditation", time: "12:00", note: null },
    });
  });

  it("says it was found again while it runs", () => {
    expect(stateOf(timer(), START + 90_000, true)).toMatchObject({
      step: "running",
      goneSeconds: 90,
      foundAgain: true,
    });
  });

  it("ended early makes the time gone to the nearest minute, and under a minute asks", () => {
    expect(ended(timer({ length: null }), START + min(7) + 31_000)).toMatchObject({
      step: "done",
      session: { minutes: 8 },
    });
    expect(ended(timer(), START + 59_000)).toEqual({ step: "short" });
  });

  it("keeps an ended session until it is saved, as the screen it waits on", () => {
    const record = timer({ length: null, endedAt: START + min(12) });
    expect(stateOf(record, START + min(90), true)).toMatchObject({
      step: "done",
      session: { minutes: 12 },
    });
  });

  it("is kept on this phone under the member's own key, and nothing else is read as one", () => {
    const store = new Map<string, string>();
    const storage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    } as unknown as Storage;
    keepTimer(storage, "member-a", timer());
    expect(readTimer(storage, "member-a")).toEqual(timer());
    expect(readTimer(storage, "member-b")).toBeNull();
    store.set("fitnessflare.timer.member-b", JSON.stringify({ kind: "nap" }));
    expect(readTimer(storage, "member-b")).toBeNull();
    keepTimer(storage, "member-a", null);
    expect(readTimer(storage, "member-a")).toBeNull();
  });
});
