import { TimerRecord, TimerShape } from "@fitnessflare/schema";
import { useSyncExternalStore } from "react";
import type { RunKind } from "./TimerScreens";

/*
 * What the phone keeps of a member's timers (T3.15; feature spec §51): the
 * one timer running, and the last timer set up of each kind. Both are kept
 * in `localStorage` under the member's ID, as the mindfulness timer and the
 * workout's clock are, so locking the phone, leaving the app or closing it
 * loses nothing: the running timer is a record of moments, and where it is
 * is worked out from the clock whenever it is drawn. Nothing here is ever
 * sent to the server; a timer becomes a workout only when it is logged.
 */

const runningKey = (memberId: string) => `fitnessflare.timer.${memberId}`;
const shapesKey = (memberId: string) => `fitnessflare.timerShapes.${memberId}`;

/** Told when a member's running timer is kept or let go, on this page. */
const listeners = new Set<() => void>();

function told() {
  for (const listener of listeners) listener();
}

function readJson(storage: Storage, key: string): unknown {
  try {
    const raw = storage.getItem(key);
    return raw === null ? null : (JSON.parse(raw) as unknown);
  } catch {
    return null;
  }
}

function writeJson(storage: Storage, key: string, value: unknown): void {
  try {
    if (value === null) storage.removeItem(key);
    else storage.setItem(key, JSON.stringify(value));
  } catch {
    // A full or closed storage: the timer is not found again after leaving, and nothing else is lost.
  }
}

/** The member's running timer, or null; one that does not read as a timer is let go. */
export function readTimer(storage: Storage, memberId: string): TimerRecord | null {
  const parsed = TimerRecord.safeParse(readJson(storage, runningKey(memberId)));
  return parsed.success ? parsed.data : null;
}

/** Keeps the member's running timer, or lets it go with null. One runs at a time on a phone. */
export function keepTimer(storage: Storage, memberId: string, record: TimerRecord | null): void {
  writeJson(storage, runningKey(memberId), record);
  told();
}

/** The last timer set up of each kind on this phone. */
export function readLastShapes(
  storage: Storage,
  memberId: string,
): Partial<Record<RunKind, TimerShape>> {
  const raw = readJson(storage, shapesKey(memberId));
  if (raw === null || typeof raw !== "object") return {};
  const out: Partial<Record<RunKind, TimerShape>> = {};
  for (const [kind, value] of Object.entries(raw as Record<string, unknown>)) {
    const parsed = TimerShape.safeParse(value);
    if (parsed.success && parsed.data.kind === kind && parsed.data.kind !== "rest") {
      out[parsed.data.kind] = parsed.data;
    }
  }
  return out;
}

/** Remembers a timer's set-up as the last of its kind. */
export function keepLastShape(storage: Storage, memberId: string, shape: TimerShape): void {
  if (shape.kind === "rest") return;
  writeJson(storage, shapesKey(memberId), {
    ...readLastShapes(storage, memberId),
    [shape.kind]: shape,
  });
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  // Another tab of the app keeping or letting go of a timer.
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key.startsWith("fitnessflare.timer.")) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/**
 * The member's running timer's kind, for the band (§39), or null. Only the
 * kind is drawn from here, so the band changes when a timer starts or is let
 * go, not as it counts.
 */
export function useRunningTimerKind(memberId: string | undefined): TimerShape["kind"] | null {
  return useSyncExternalStore(
    subscribe,
    () => (memberId ? (readTimer(localStorage, memberId)?.shape.kind ?? null) : null),
    () => null,
  );
}
