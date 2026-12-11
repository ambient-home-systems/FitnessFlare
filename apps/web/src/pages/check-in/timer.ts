import type { LocalDate, LocalTime } from "@fitnessflare/schema";
import type { SessionDraft, TimerState } from "./MindfulnessScreens";
import type { MindfulKind } from "./types";

/*
 * The mindfulness timer's arithmetic (feature spec §26.2; T2.19). A running
 * timer is a record kept on the phone only: when it started, how long it
 * has been paused, and its set length. The time gone is always worked out
 * from the clock, never counted in ticks, so it is right after the phone
 * has slept or the app was left.
 */

/** A timer as the phone keeps it. Moments are milliseconds since 1970. */
export type TimerRecord = {
  kind: MindfulKind;
  /** The set length in minutes, or null for none. */
  length: number | null;
  startedAt: number;
  /** When it was paused, while it is. */
  pausedAt: number | null;
  /** Milliseconds spent paused before now. */
  pausedMs: number;
  /**
   * When "End" was pressed: the session then waits on the screen, kept here
   * too, until it is saved or discarded (§26.2).
   */
  endedAt?: number;
  /** The phone's day and time when it started: the session's. */
  date: LocalDate;
  time: LocalTime;
};

/** Seconds gone at a moment, paused time left out. */
export function goneSeconds(record: TimerRecord, now: number): number {
  const until = record.endedAt ?? record.pausedAt ?? now;
  return Math.max(0, (until - record.startedAt - record.pausedMs) / 1000);
}

/** True once a timer with a set length has reached it. */
export function reachedLength(record: TimerRecord, now: number): boolean {
  return record.length !== null && goneSeconds(record, now) >= record.length * 60;
}

/** The moment a running timer reaches its set length, or null with none or while paused. */
export function endsAt(record: TimerRecord): number | null {
  if (record.length === null || record.pausedAt !== null) return null;
  return record.startedAt + record.pausedMs + record.length * 60_000;
}

export function pause(record: TimerRecord, now: number): TimerRecord {
  return record.pausedAt === null ? { ...record, pausedAt: now } : record;
}

export function resume(record: TimerRecord, now: number): TimerRecord {
  if (record.pausedAt === null) return record;
  return { ...record, pausedAt: null, pausedMs: record.pausedMs + (now - record.pausedAt) };
}

/**
 * What ending makes (§26.2): at or past the set length, the set length;
 * otherwise the time gone to the nearest minute, and under one minute the
 * question "Save 1 minute" or "Discard".
 */
export function ended(
  record: TimerRecord,
  now: number,
): { step: "done"; session: SessionDraft; date: LocalDate } | { step: "short" } {
  const seconds = goneSeconds(record, now);
  if (record.length !== null && seconds >= record.length * 60) {
    return { step: "done", date: record.date, session: sessionOf(record, record.length) };
  }
  if (seconds < 60) return { step: "short" };
  return { step: "done", date: record.date, session: sessionOf(record, Math.round(seconds / 60)) };
}

function sessionOf(record: TimerRecord, minutes: number): SessionDraft {
  return { minutes, kind: record.kind, time: record.time, note: null };
}

/** The screen's state for a kept timer: done once ended or its set length is reached. */
export function stateOf(record: TimerRecord, now: number, foundAgain: boolean): TimerState {
  if (record.endedAt !== undefined || reachedLength(record, now)) return ended(record, now);
  return {
    step: "running",
    length: record.length,
    kind: record.kind,
    goneSeconds: Math.floor(goneSeconds(record, now)),
    paused: record.pausedAt !== null,
    ...(foundAgain ? { foundAgain: true } : {}),
  };
}

/** Where a member's running timer is kept on this phone. */
export const timerKey = (memberId: string) => `fitnessflare.timer.${memberId}`;

/** A kept timer, or null when there is none or it is not one this app wrote. */
export function readTimer(storage: Storage, memberId: string): TimerRecord | null {
  try {
    const raw = storage.getItem(timerKey(memberId));
    if (!raw) return null;
    const value = JSON.parse(raw) as Partial<TimerRecord>;
    const ok =
      (value.kind === "meditation" || value.kind === "breathing" || value.kind === "other") &&
      (value.length === null || typeof value.length === "number") &&
      typeof value.startedAt === "number" &&
      (value.pausedAt === null || typeof value.pausedAt === "number") &&
      typeof value.pausedMs === "number" &&
      (value.endedAt === undefined || typeof value.endedAt === "number") &&
      typeof value.date === "string" &&
      typeof value.time === "string";
    return ok ? (value as TimerRecord) : null;
  } catch {
    return null;
  }
}

export function keepTimer(storage: Storage, memberId: string, record: TimerRecord | null): void {
  try {
    if (record) storage.setItem(timerKey(memberId), JSON.stringify(record));
    else storage.removeItem(timerKey(memberId));
  } catch {
    // Private browsing with no storage: the timer runs, and is not found again.
  }
}
