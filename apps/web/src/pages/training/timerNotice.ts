/*
 * Told whenever the phone keeps a rest or a timer (T3.34): the workout's
 * clock (`workout/rest.ts`) and the running timer (`timerKeep.ts`) call
 * `noticeTimers()` after each write, and the alert keeper listens, so a
 * locked phone's alert follows every start, move, pause and end without
 * each page sending it.
 */

const listeners = new Set<() => void>();

export function noticeTimers(): void {
  for (const listener of listeners) listener();
}

export function onTimers(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
