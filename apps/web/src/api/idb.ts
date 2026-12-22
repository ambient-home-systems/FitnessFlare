/*
 * The phone's own database (T3.8): IndexedDB, which iOS keeps for an app
 * installed to the home screen (T3.3 found `persist()` granted with no prompt,
 * and the database kept through a closed app and a restart). It holds two
 * things, each in its own store:
 *
 * - `cache`: the saved query cache (`persist.ts`), as one JSON text under one
 *   key. It moved here from `localStorage` because the exercise catalog's
 *   short form does not fit there beside the rest.
 * - `workouts`: the workouts waiting to be sent (`workoutStore.ts`), one
 *   record a workout, each under its member's ID.
 *
 * Nothing else in the app opens the database; this file is the only one that
 * names IndexedDB.
 */

export const DB_NAME = "fitnessflare";
/** Raised, with an upgrade step below, whenever a store or an index is added. */
export const DB_VERSION = 1;

export const CACHE_STORE = "cache";
export const WORKOUT_STORE = "workouts";
/** The workouts store's index of the member each workout belongs to. */
export const MEMBER_INDEX = "member";

/** The phone's IndexedDB, or none where it cannot be used. */
export function phoneDatabase(): IDBFactory | null {
  try {
    return typeof indexedDB === "undefined" ? null : indexedDB;
  } catch {
    return null;
  }
}

/** A request's result as a promise. */
export function done<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/** Resolves when a transaction has been written, and rejects when it was not (a full disk among them). */
export function committed(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () =>
      reject(transaction.error ?? new DOMException("The write was abandoned", "AbortError"));
  });
}

/**
 * Opens the database, making its stores the first time. A tab still holding
 * an older version is told to close it (`onversionchange`), so that a newer
 * release opening in another tab is never blocked.
 */
export function openDatabase(factory: IDBFactory): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = factory.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(CACHE_STORE)) db.createObjectStore(CACHE_STORE);
      if (!db.objectStoreNames.contains(WORKOUT_STORE)) {
        const workouts = db.createObjectStore(WORKOUT_STORE, { keyPath: "key" });
        workouts.createIndex(MEMBER_INDEX, "memberId");
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new DOMException("The database is held open", "AbortError"));
  });
}

/**
 * The database, opened once and shared. A failure is not remembered: the
 * next use tries again, since a phone short of space may have room later.
 */
export function databaseOpener(factory: IDBFactory): () => Promise<IDBDatabase> {
  let opening: Promise<IDBDatabase> | null = null;
  return () => {
    if (!opening) {
      opening = openDatabase(factory).then((db) => {
        const forget = () => {
          opening = null;
        };
        // Closed by the phone, or for a newer release in another tab: opened again on next use.
        db.addEventListener("close", forget);
        db.onversionchange = () => {
          db.close();
          forget();
        };
        return db;
      });
      opening.catch(() => {
        opening = null;
      });
    }
    return opening;
  };
}
