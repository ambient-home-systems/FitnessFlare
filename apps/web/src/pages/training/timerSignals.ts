import { nextChangeAt, type TimerRecord, timerState } from "@fitnessflare/schema";
import { useEffect, useRef } from "react";
import { makeTone, makeWakeLock } from "../check-in/timerDevice";

/*
 * What a running timer asks of the phone (T3.15; feature spec §51): one tone
 * at each change of span and a longer one at the end, when timers sound and
 * the app is on screen, and the screen kept awake while it runs, where the
 * member has chosen it and the browser allows. Nothing here counts: each
 * change is the moment `nextChangeAt()` works out from the record, and a
 * change that passed while the app was away does not sound late.
 */

/** A change heard this long after it was due is still played; a later one is not (the phone was away). */
const LATE_MS = 3000;

/** Which change is next and whether a tone is due for it: a pure step, so it can be tested. */
export function toneDue(
  record: TimerRecord,
  due: number | null,
  now: number,
): { play: "short" | "long" | null; due: number | null } {
  if (due !== null && now >= due) {
    const late = now - due > LATE_MS;
    const end = timerState(record, due).finished;
    return { play: late ? null : end ? "long" : "short", due: nextChangeAt(record, now) };
  }
  return { play: null, due: due ?? nextChangeAt(record, now) };
}

export function useTimerSignals(
  record: TimerRecord | null,
  now: number,
  { sound, keepAwake }: { sound: boolean; keepAwake: boolean },
) {
  const tone = useRef(makeTone());
  const wake = useRef(makeWakeLock());
  const due = useRef<number | null>(null);
  const running = record !== null && !timerState(record, now).finished;

  // A changed record (paused, resumed, skipped) changes when the next span starts.
  useEffect(() => {
    due.current = record ? nextChangeAt(record, Date.now()) : null;
  }, [record]);

  useEffect(() => {
    if (!record) return;
    const step = toneDue(record, due.current, now);
    due.current = step.due;
    if (step.play && sound && document.visibilityState === "visible") {
      tone.current.play(step.play === "long");
    }
  }, [record, now, sound]);

  useEffect(() => {
    const lock = wake.current;
    if (running && keepAwake) lock.hold();
    else lock.release();
  }, [running, keepAwake]);

  useEffect(() => {
    const device = { tone: tone.current, wake: wake.current };
    return () => {
      device.tone.close();
      device.wake.release();
    };
  }, []);

  /** Opens the tone; called from the press that starts or resumes a timer (iOS asks for one). */
  return { prepare: () => tone.current.prepare() };
}
