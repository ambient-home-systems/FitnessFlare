import type { Query } from "@tanstack/react-query";
import {
  type PersistedClient,
  type Persister,
  type PersistQueryClientOptions,
  removeOldestQuery,
} from "@tanstack/react-query-persist-client";
import { CACHE_STORE, committed, done } from "./idb";
import { isSignedOut } from "./session";

/*
 * The saved query cache (T1.21): what the API last said about the signed-in
 * member, kept on the phone so that the shell, Today and recent days open
 * with no connection. Only the member's own data is kept, under keys that
 * begin with their profile ID, and `/me`; never an online search, nothing
 * from before sign-in, and nothing at all once a request has found the
 * session ended. Signing out clears the cache, and with it this copy.
 *
 * Since T3.8 the copy is kept in the phone's IndexedDB (`idb.ts`), not in
 * `localStorage`, which cannot hold Training's answers beside the rest; a
 * copy a release before left in `localStorage` is removed unread
 * (`dropOldCopy()`). The workouts waiting to be sent are not part of this
 * copy: they are their own store (`workoutStore.ts`), which signing out
 * leaves in place.
 */

/** The key the copy is kept under, in IndexedDB's `cache` store and, before T3.8, in `localStorage`. */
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
  // Training (T3.8, the plan's §7.2): what a workout needs with no connection.
  "catalog",
  "exercises",
  "exerciseSettings",
  "routines",
  "trainingPlans",
  // An exercise opened is kept, with its instructions (feature spec §41.2, T3.13).
  "catalogExercise",
  "exercise",
  "workouts",
  "lastSets",
  // The run program in progress and earlier ones (T3.25, feature spec §70.4).
  "programs",
  // Activities (T3.24, the plan's §9): seven days of summaries, an activity
  // opened, and shoes. Never a track (`activityTrack`), a file waiting for
  // review or the map.
  "activities",
  "activity",
  "shoes",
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
 * Where the copy is written: one JSON text under one key. On the phone it is
 * IndexedDB (`indexedDbCacheStore()`); a test may hand any other.
 */
export type CacheStore = {
  read(): Promise<string | null>;
  /** Rejects when the text does not fit, so that the oldest answers can be left out. */
  write(text: string): Promise<void>;
  remove(): Promise<void>;
};

/** The copy in the phone's IndexedDB, under `STORAGE_KEY` in the `cache` store. */
export function indexedDbCacheStore(open: () => Promise<IDBDatabase>): CacheStore {
  const run = async <T>(
    mode: IDBTransactionMode,
    act: (store: IDBObjectStore) => IDBRequest<T>,
  ): Promise<T> => {
    const db = await open();
    const transaction = db.transaction(CACHE_STORE, mode);
    const result = done(act(transaction.objectStore(CACHE_STORE)));
    await committed(transaction);
    return result;
  };
  return {
    read: async () => {
      const text = await run("readonly", (store) => store.get(STORAGE_KEY));
      return typeof text === "string" ? text : null;
    },
    write: async (text) => {
      await run("readwrite", (store) => store.put(text, STORAGE_KEY));
    },
    remove: async () => {
      await run("readwrite", (store) => store.delete(STORAGE_KEY));
    },
  };
}

/** Whether a write failed because the phone's storage is full. */
function isFull(error: unknown): boolean {
  return error instanceof DOMException && error.name === "QuotaExceededError";
}

/** A `Storage` as a cache store: what the tests hand the persister, to read what it wrote. */
export function storageCacheStore(storage: Storage): CacheStore {
  return {
    read: async () => storage.getItem(STORAGE_KEY),
    write: async (text) => storage.setItem(STORAGE_KEY, text),
    remove: async () => storage.removeItem(STORAGE_KEY),
  };
}

/**
 * Keeps the copy in `store`, at most once a second (`wait`, in
 * milliseconds), and decides at the moment of writing: while a request has
 * found the session ended it removes the copy instead, so a session that
 * ended never leaves its data behind to be opened again. Removing does not
 * wait: with nothing to keep (signed out, or no member), the copy goes at once. When the phone's
 * storage is full, the oldest answers are left out until the rest fits.
 * `flush()` writes what is waiting at once: the page calls it when it is
 * hidden or closed, so the last second's answers are not lost.
 */
export function createPersister(
  store: CacheStore,
  wait = 1000,
): Persister & { flush: () => Promise<void> } {
  let latest: PersistedClient | null = null;
  let waiting = false;

  const writeNow = async (taken: PersistedClient) => {
    let client = ownOnly(taken);
    if (isSignedOut() || !client) {
      await store.remove();
      return;
    }
    for (let errorCount = 1; client; errorCount++) {
      try {
        await store.write(JSON.stringify(client));
        return;
      } catch (error) {
        // Only a full disk is answered by leaving answers out. Any other
        // failure (the page closing mid-write) keeps the copy there was.
        if (!isFull(error)) return;
        client =
          removeOldestQuery({ persistedClient: client, error: error as Error, errorCount }) ?? null;
      }
    }
    // Nothing fits: no copy is better than an old one.
    await store.remove();
  };

  // Each write's transaction is begun as soon as it is asked for, without
  // waiting for the last to finish: IndexedDB runs a store's transactions in
  // the order they were begun, so an older copy never lands after a newer
  // one, and a write asked for as the page is hidden starts before it goes.
  const write = (): Promise<void> => {
    waiting = false;
    const taken = latest;
    latest = null;
    // A copy that cannot be written is not worth a failure anywhere else.
    return taken ? writeNow(taken).catch(() => undefined) : Promise.resolve();
  };

  return {
    persistClient: (client) => {
      latest = client;
      // Nothing of this would be kept, so the copy only has to go: signing out
      // has cleared the cache, or a request found the session ended. That is
      // not left to wait its second (T3.30): a write to IndexedDB begun as the
      // page closes can be lost, and the copy would stay for the next person.
      if (wait <= 0 || isSignedOut() || ownOnly(client) === null) return write();
      if (!waiting) {
        waiting = true;
        setTimeout(write, wait);
      }
      return undefined;
    },
    restoreClient: async () => {
      try {
        const text = await store.read();
        return text ? (JSON.parse(text) as PersistedClient) : undefined;
      } catch {
        // A copy that cannot be read is no copy.
        return undefined;
      }
    },
    removeClient: () => {
      latest = null;
      return store.remove().catch(() => undefined);
    },
    flush: write,
  };
}

/**
 * Removes the copy a release before T3.8 kept in `localStorage`, unread:
 * its shape is older than this release's, and the new copy is in IndexedDB.
 */
export function dropOldCopy(storage: Storage | null): void {
  try {
    storage?.removeItem(STORAGE_KEY);
  } catch {
    // A storage that cannot be reached holds nothing to drop.
  }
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
 * 7 (T3.8): the copy moves to IndexedDB, and holds Training's answers.
 * 8 (T3.12): the settings hold the tab bar's second place, Training or Foods, and Track food.
 * 9 (T3.16): Training's settings hold heart-rate zones.
 * 10 (T3.20): a day's energy target holds exercise and the weekday shift; calculation
 *   settings hold both choices, and their answer the day's training.
 * 11 (T3.24): the copy holds seven days of activities, an activity opened, and shoes.
 * 12 (T3.27): an activity holds the weather at its start, and Training's settings the
 *   member's own weather switch.
 */
export const CACHE_VERSION = "12";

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

/** The phone's `localStorage`, or none where it cannot be reached; only an old copy is looked for there. */
export function oldStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
