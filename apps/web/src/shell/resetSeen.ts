import type { PasswordResetNotice } from "@fitnessflare/schema";
import { useSyncExternalStore } from "react";

/**
 * Which reset link the member has said "Got it" to on this phone (T0.20).
 * The band across the top of every screen names the newest link made for the
 * member until they do (the owner's decision of 1 Dec 2026). It is kept on
 * the phone only, by member, so that someone who used a link to sign in as
 * the member, on their own phone, can never hide the band on the member's.
 * A newer link brings the band back.
 */
const PREFIX = "fitnessflare:reset-seen:";
const listeners = new Set<() => void>();

function read(memberId: string): string | null {
  try {
    return window.localStorage.getItem(PREFIX + memberId);
  } catch {
    // Storage can be unavailable, for example in a private window: the band stays.
    return null;
  }
}

/** Records "Got it" for a link on this phone. */
export function markResetSeen(memberId: string, resetId: string): void {
  try {
    window.localStorage.setItem(PREFIX + memberId, resetId);
  } catch {
    // Nothing is kept, and the band comes back on the next visit.
  }
  for (const listener of listeners) {
    listener();
  }
}

/** The ID of the link the member last said "Got it" to on this phone, if any. */
export function useResetSeen(memberId: string): string | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => read(memberId),
  );
}

/**
 * The newest link the member has not said "Got it" to on this phone, or
 * undefined. `resets` is `/me`'s, newest first.
 */
export function unseenReset(
  resets: readonly PasswordResetNotice[],
  seenId: string | null,
): PasswordResetNotice | undefined {
  const newest = resets[0];
  return newest && newest.id !== seenId ? newest : undefined;
}
