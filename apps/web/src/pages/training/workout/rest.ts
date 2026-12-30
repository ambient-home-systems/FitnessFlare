import type { TimerRecord } from "@fitnessflare/schema";
import { noticeTimers } from "../timerNotice";

/*
 * The rest timer and a timed set counting (T3.14; feature spec §43.3, §44):
 * kept on the phone only, under the member's ID, with the workout they
 * belong to. Each is a moment it started or ends, so its time is worked out
 * from the clock whenever it is drawn, and locking the phone or closing the
 * app loses nothing. A workout has one rest at a time.
 */

export type RestRecord = {
  workoutId: string;
  /** When the rest ends, as a moment. */
  endsAt: string;
  /** The rest ended while the app was not on screen, and nothing could sound. */
  endedUnseen?: boolean;
};

export type CountingRecord = { startedAt: string; plannedS: number | null };

/** What the phone keeps of a member's open workout beside the store. */
export type WorkoutClock = {
  workoutId: string;
  rest: RestRecord | null;
  /** Timed sets counting, by set ID. */
  counting: Record<string, CountingRecord>;
  /** The rest after an exercise's sets in this workout, by exercise ID, when set with no connection. */
  restFor: Record<string, number>;
  /** The line about a locked phone has been shown to this member once. */
  lockedLineShown?: boolean;
  /** The routine's timer, running above the exercises (§51, T3.15). */
  timer?: TimerRecord | null;
  /** Sets the guide was told to skip: left planned, passed over (§52, T3.15). */
  skipped?: string[];
};

export const clockKey = (memberId: string) => `fitnessflare.workoutClock.${memberId}`;

/** The member's clock for a workout; an empty one for another workout. */
export function readClock(storage: Storage, memberId: string, workoutId: string): WorkoutClock {
  const empty: WorkoutClock = { workoutId, rest: null, counting: {}, restFor: {} };
  try {
    const raw = storage.getItem(clockKey(memberId));
    if (!raw) return empty;
    const kept = JSON.parse(raw) as WorkoutClock;
    if (kept.workoutId !== workoutId) {
      return { ...empty, ...(kept.lockedLineShown ? { lockedLineShown: true } : {}) };
    }
    return { ...empty, ...kept };
  } catch {
    return empty;
  }
}

export function keepClock(storage: Storage, memberId: string, clock: WorkoutClock): void {
  try {
    storage.setItem(clockKey(memberId), JSON.stringify(clock));
  } catch {
    // A full or closed storage: the rest is not found again after leaving, and nothing else is lost.
  }
  noticeTimers();
}

/** A rest of `seconds` starting at `now`. */
export function restFrom(workoutId: string, now: number, seconds: number): RestRecord {
  return { workoutId, endsAt: new Date(now + seconds * 1000).toISOString() };
}

/** The rest moved by `seconds`, never to before now. */
export function moveRest(rest: RestRecord, seconds: number, now: number): RestRecord {
  const ends = Math.max(now, Date.parse(rest.endsAt) + seconds * 1000);
  return { ...rest, endsAt: new Date(ends).toISOString() };
}

/** Seconds a timed set has counted: up from its start, or down from its planned time to 0. */
export function countedSeconds(counting: CountingRecord, now: number): number {
  const gone = Math.max(0, Math.round((now - Date.parse(counting.startedAt)) / 1000));
  return counting.plannedS === null ? gone : Math.min(gone, counting.plannedS);
}

/** Whether a timed set counting down has reached its planned time. */
export function countedDown(counting: CountingRecord, now: number): boolean {
  return (
    counting.plannedS !== null && now - Date.parse(counting.startedAt) >= counting.plannedS * 1000
  );
}
