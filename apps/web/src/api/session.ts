import { useSyncExternalStore } from "react";

/**
 * Whether a request has found the session ended since the app last had an
 * answer from the API. Ported from Recipeflare. The shell reads it to offer
 * "Sign in again" while keeping what is on screen; signing in, or any answer
 * that needed a session, clears it.
 */
let signedOut = false;
const listeners = new Set<() => void>();

function set(next: boolean): void {
  if (signedOut === next) {
    return;
  }
  signedOut = next;
  for (const listener of listeners) {
    listener();
  }
}

export const markSignedOut = () => set(true);
export const markSignedIn = () => set(false);

export function isSignedOut(): boolean {
  return signedOut;
}

/** Tells `listener` whenever the session is found ended or alive again. */
export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** True once a request has found the session ended. */
export function useSignedOut(): boolean {
  return useSyncExternalStore(subscribe, isSignedOut, () => false);
}
