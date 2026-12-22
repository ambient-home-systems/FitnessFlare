import type { Query } from "@tanstack/react-query";
import {
  type PersistedClient,
  type Persister,
  type PersistQueryClientOptions,
  removeOldestQuery,
} from "@tanstack/react-query-persist-client";
import { isSignedOut } from "./session";

/*
 * The saved query cache (T1.21): what the API last said about the signed-in
 * member, kept on the phone so that the shell, Today and recent days open
 * with no connection. Only the member's own data is kept, under keys that
 * begin with their profile ID, and `/me`; never an online search, nothing
 * from before sign-in, and nothing at all once a request has found the
 * session ended. Signing out clears the cache, and with it this copy.
 */

/** Where the copy is kept on the phone. */
export const STORAGE_KEY = "fitnessflare:cache";

/** How long a saved copy is used: a week, then it is dropped unread. */
export const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * The second part of each key that is kept. Searches are left out: what a
 * member typed is not kept, and an online search is the provider's answer.
 */
const KEPT_KINDS = new Set([
  "day",
  "checkIn",
  "settings",
  "recentFoods",
  "recentMeals",
  "mealTypes",
  "foods",
  "meals",
  "food",
  "meal",
  "customNutrients",
  "containers",
  "presets",
  "plan",
  "calculation",
  "profile",
  "latestWeight",
  "usualGoal",
  "dayGoal",
]);

/** Whether a query's answer is kept on the phone. */
export function keptKey(key: readonly unknown[]): boolean {
  if (key.length === 1 && key[0] === "me") return true;
  const [profileId, kind] = key;
  return typeof profileId === "string" && typeof kind === "string" && KEPT_KINDS.has(kind);
}

/**
 * Only the answers of the member `/me` names, and `/me` itself (T1.23,
 * issue #63). Another member's answers can be in memory when a second tab
 * signed someone else in; they are never written beside the new member's.
 * With no `/me`, nothing is kept: a copy with no member is never drawn.
 */
export function ownOnly(client: PersistedClient): PersistedClient | null {
  const queries = client.clientState.queries;
  const me = queries.find((query) => query.queryKey.length === 1 && query.queryKey[0] === "me");
  const id = (me?.state.data as { member?: { id?: unknown } } | undefined)?.member?.id;
  if (typeof id !== "string") return null;
  return {
    ...client,
    clientState: {
      ...client.clientState,
      queries: queries.filter((query) => query === me || query.queryKey[0] === id),
    },
  };
}

function shouldKeep(query: Query): boolean {
  return query.state.status === "success" && keptKey(query.queryKey);
}

/**
 * Keeps the copy in `storage`, at most once a second (`wait`, in
 * milliseconds), and decides at the moment of writing: while a request has
 * found the session ended it removes the copy instead, so a session that
 * ended never leaves its data behind to be opened again. When the phone's
 * storage is full, the oldest answers are left out until the rest fits.
 * `flush()` writes what is waiting at once: the page calls it when it is
 * hidden or closed, so the last second's answers are not lost.
 */
export function createPersister(storage: Storage, wait = 1000): Persister & { flush: () => void } {
  let latest: PersistedClient | null = null;
  let waiting = false;

  const write = () => {
    waiting = false;
    let client = latest ? ownOnly(latest) : null;
    const had = latest !== null;
    latest = null;
    if (!had) return;
    if (isSignedOut() || !client) {
      storage.removeItem(STORAGE_KEY);
      return;
    }
    for (let errorCount = 1; client; errorCount++) {
      try {
        storage.setItem(STORAGE_KEY, JSON.stringify(client));
        return;
      } catch (error) {
        client =
          removeOldestQuery({ persistedClient: client, error: error as Error, errorCount }) ?? null;
      }
    }
    // Nothing fits: no copy is better than an old one.
    storage.removeItem(STORAGE_KEY);
  };

  return {
    persistClient: (client) => {
      latest = client;
      if (wait <= 0) write();
      else if (!waiting) {
        waiting = true;
        setTimeout(write, wait);
      }
    },
    restoreClient: () => {
      const text = storage.getItem(STORAGE_KEY);
      return text ? (JSON.parse(text) as PersistedClient) : undefined;
    },
    removeClient: () => {
      latest = null;
      storage.removeItem(STORAGE_KEY);
    },
    flush: write,
  };
}

/**
 * The shape of what is kept. Raise it in the pull request that changes the
 * shape of a kept answer, so that a copy saved by the release before is
 * dropped instead of drawn by screens that no longer expect it.
 *
 * 2 (T1.23): a meal item may have no name and no ID, and an entry no food or meal ID.
 * 3 (T2.18): the settings hold three more units and Check-in's choices.
 * 4 (T2.16): a day's energy target holds the adaptive estimate, the energy used and a
 *   measured resting energy; calculation settings hold "Energy you use" and the switch.
 * 5 (T2.21): calculation settings' answer holds the adaptive estimate's inputs.
 * 6 (T3.4): the settings hold a distance unit, and Training's settings once saved.
 * 7 (T3.12): the settings hold the tab bar's second place, Training or Foods, and Track food.
 */
export const CACHE_VERSION = "7";

/** The options the app's provider is given; a copy saved under another `buster` is dropped. */
export function persistOptions(
  persister: Persister,
  buster: string,
): Omit<PersistQueryClientOptions, "queryClient"> {
  return {
    persister,
    maxAge: MAX_AGE_MS,
    buster,
    dehydrateOptions: { shouldDehydrateQuery: shouldKeep },
  };
}

/** The phone's storage, or none where it cannot be used (a private window that refuses it). */
export function phoneStorage(): Storage | null {
  try {
    const storage = window.localStorage;
    const probe = `${STORAGE_KEY}:probe`;
    storage.setItem(probe, "1");
    storage.removeItem(probe);
    return storage;
  } catch {
    return null;
  }
}
