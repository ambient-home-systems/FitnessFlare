import {
  LIMITS,
  type PutWorkoutRequest,
  type Workout,
  WorkoutExerciseRow,
  WorkoutRow,
  WorkoutSetRow,
} from "@fitnessflare/schema";
import { useEffect, useSyncExternalStore } from "react";
import { committed, done, MEMBER_INDEX, WORKOUT_STORE } from "./idb";

/*
 * The workouts waiting to be sent (T3.8, the plan's §7.2 and §7.3; feature
 * spec §53): the second store on the phone, beside the saved query cache.
 * Each record is one workout whole (the workout, its exercises and its sets,
 * deleted rows too) under its member's ID, with the `rev` the server is known
 * to hold for each row. A row whose `rev` is higher than that has a change the
 * server does not have yet. The record is the truth for its workout until the
 * server has every row; then, once the workout is finished, it leaves the
 * store and the server's answer is what the app reads.
 *
 * The rules this file holds:
 * - Every change raises the `rev` of each row it changed, and only those.
 *   Deleting is a change (`deletedAt`), never a removal, so it is sent too.
 * - A record is read and listed only under the member it was made for: no
 *   function here lists another member's, and nothing is ever moved from one
 *   member to another.
 * - The app never throws a waiting workout away by itself, at any age or
 *   count. Only `discard()`, which the member asks for, and a workout the
 *   server has whole leave the store. Signing out leaves it in place.
 * - Changes are made one at a time, so a change and an answer arriving
 *   together never write over each other.
 */

/** A workout as the phone sends and changes it: the three kinds of row, deleted ones too. */
export type WorkoutDraft = {
  workout: WorkoutRow;
  exercises: WorkoutExerciseRow[];
  sets: WorkoutSetRow[];
};

/**
 * Why the server refused a workout for a reason that will not pass (feature
 * spec §53.2): more than a workout can hold, a day it will not take (the
 * phone's date is wrong), or a fault in what the app sent, which no change by
 * the member is likely to mend but "Discard" does.
 */
export type RefusedReason = "too_big" | "bad_day" | "problem";

export type WaitingWorkout = WorkoutDraft & {
  /** `${memberId} ${id}`: the store's key, so two members' records never share one. */
  key: string;
  memberId: string;
  id: string;
  /** The `rev` the server holds of each row, by ID; a row it does not have is absent. */
  taken: Record<string, number>;
  /** Refused for a reason that will not pass: not sent again until the member changes it. */
  refused: RefusedReason | null;
  /** What came back differs from what this phone sent (§53.4): said once, until `seen()`. */
  changedElsewhere: boolean;
  /** Deleted on another device while this phone still had it (§53.4): "Put it back" or "Let it go". */
  deletedElsewhere: boolean;
  /** When this phone last changed it, as a moment: "Still going?" reads it (§43.6). */
  changedAt: string;
};

/** Where the records are kept. On the phone it is IndexedDB; tests may hand another. */
export type WorkoutBackend = {
  all(memberId: string): Promise<WaitingWorkout[]>;
  put(record: WaitingWorkout): Promise<void>;
  remove(key: string): Promise<void>;
};

/** The records in the phone's IndexedDB, in the `workouts` store, listed by member through its index. */
export function indexedDbWorkoutBackend(open: () => Promise<IDBDatabase>): WorkoutBackend {
  const run = async <T>(
    mode: IDBTransactionMode,
    act: (store: IDBObjectStore) => IDBRequest<T>,
  ): Promise<T> => {
    const db = await open();
    const transaction = db.transaction(WORKOUT_STORE, mode);
    const result = done(act(transaction.objectStore(WORKOUT_STORE)));
    await committed(transaction);
    return result;
  };
  return {
    all: (memberId) =>
      run("readonly", (store) => store.index(MEMBER_INDEX).getAll(IDBKeyRange.only(memberId))),
    put: async (record) => {
      await run("readwrite", (store) => store.put(record));
    },
    remove: async (key) => {
      await run("readwrite", (store) => store.delete(key));
    },
  };
}

/** Records kept in memory alone: for tests, and for a phone with no IndexedDB. */
export function memoryWorkoutBackend(): WorkoutBackend & { records: Map<string, WaitingWorkout> } {
  const records = new Map<string, WaitingWorkout>();
  const copy = <T>(value: T): T => structuredClone(value);
  return {
    records,
    all: async (memberId) =>
      [...records.values()].filter((record) => record.memberId === memberId).map(copy),
    put: async (record) => void records.set(record.key, copy(record)),
    remove: async (key) => void records.delete(key),
  };
}

const keyOf = (memberId: string, id: string) => `${memberId} ${id}`;

type AnyRow = WorkoutRow | WorkoutExerciseRow | WorkoutSetRow;

/** A row's content, its `rev` aside, in one text whatever the order of its fields. */
function contentOf(row: AnyRow): string {
  const { rev: _rev, ...rest } = row as AnyRow & { rev: number };
  return JSON.stringify(
    Object.keys(rest)
      .sort()
      .map((key) => [key, (rest as Record<string, unknown>)[key]]),
  );
}

const rowsOf = (draft: WorkoutDraft): AnyRow[] => [
  draft.workout,
  ...draft.exercises,
  ...draft.sets,
];

/** Whether a row has a change the server does not hold. */
function pendingRow(record: WaitingWorkout, row: AnyRow): boolean {
  const taken = record.taken[row.id];
  return taken === undefined || taken < row.rev;
}

/** Whether anything of the workout is still to be sent. */
export function isWaiting(record: WaitingWorkout): boolean {
  return rowsOf(record).some((row) => pendingRow(record, row));
}

/** Whether the workout is still being logged: not finished, not deleted. */
export function isOpen(record: WaitingWorkout | WorkoutDraft): boolean {
  return record.workout.endedAt === null && record.workout.deletedAt === null;
}

/**
 * The write that sends what the server does not have (`PUT /workouts/:id`):
 * the workout row always, since the write names it, and those exercises and
 * sets with a change. Null when nothing is waiting.
 */
export function pendingBody(record: WaitingWorkout): PutWorkoutRequest | null {
  if (!isWaiting(record)) return null;
  return {
    workout: record.workout,
    exercises: record.exercises.filter((row) => pendingRow(record, row)),
    sets: record.sets.filter((row) => pendingRow(record, row)),
  };
}

/**
 * The rows a change made, each checked against the shared schema (which also
 * trims a name as the server would), with `rev` raised by one on each row
 * whose content changed, kept on each that did not, and 1 on a new one. A
 * row the change left out is kept as it was: rows are deleted, never dropped.
 */
export function withRevs(before: WorkoutDraft | null, after: WorkoutDraft): WorkoutDraft {
  const old = new Map(before ? rowsOf(before).map((row) => [row.id, row]) : []);
  const revved = <T extends AnyRow>(row: T): T => {
    const was = old.get(row.id);
    if (!was) return { ...row, rev: 1 };
    if (contentOf(was) === contentOf(row)) return { ...row, rev: was.rev };
    return { ...row, rev: Math.min(was.rev + 1, LIMITS.rev) };
  };
  const kept = <T extends AnyRow>(rows: T[], previous: T[] | undefined): T[] => {
    const ids = new Set(rows.map((row) => row.id));
    return [...rows, ...(previous ?? []).filter((row) => !ids.has(row.id))];
  };
  return {
    workout: revved(WorkoutRow.parse(after.workout)),
    exercises: kept(
      after.exercises.map((row) => revved(WorkoutExerciseRow.parse(row))),
      before?.exercises,
    ),
    sets: kept(
      after.sets.map((row) => revved(WorkoutSetRow.parse(row))),
      before?.sets,
    ),
  };
}

/**
 * Removes an exercise from a workout: it and its sets are deleted together,
 * as the server counts no set of a deleted exercise (the plan's §5.3).
 */
export function removeExercise(draft: WorkoutDraft, exerciseId: string, at: string): WorkoutDraft {
  return {
    ...draft,
    exercises: draft.exercises.map((row) =>
      row.id === exerciseId && row.deletedAt === null ? { ...row, deletedAt: at } : row,
    ),
    sets: draft.sets.map((row) =>
      row.workoutExerciseId === exerciseId && row.deletedAt === null
        ? { ...row, deletedAt: at }
        : row,
    ),
  };
}

/**
 * Finishes a workout (feature spec §43.7): it ends at `endedAt`, and the
 * planned sets left are deleted, so that a workout keeps only what was done.
 */
export function finishWorkout(draft: WorkoutDraft, endedAt: string): WorkoutDraft {
  return {
    ...draft,
    workout: { ...draft.workout, endedAt },
    sets: draft.sets.map((row) =>
      row.doneAt === null && row.deletedAt === null ? { ...row, deletedAt: endedAt } : row,
    ),
  };
}

/** The workout row of an answer: the server's summaries are not part of what the phone sends. */
function workoutRowOf(answer: Workout): WorkoutRow {
  const { setsDone: _s, volumeKg: _v, durationS: _d, ...row } = answer.workout;
  return row;
}

/**
 * A record after the server's answer to `sent` (the plan's §7.3). Every row
 * the answer holds is marked as held at its `rev`. Where this phone has made
 * no change to a row since (its `rev` is not above the server's), the row
 * becomes the server's, and when that differs from what this phone had, the
 * workout says it was changed elsewhere (§53.4). A row this phone changed
 * again while the write was on its way is kept, and is still waiting. A
 * deletion that came from elsewhere asks before anything else.
 */
export function withAnswer(
  record: WaitingWorkout,
  sent: PutWorkoutRequest,
  answer: Workout,
): WaitingWorkout {
  const sentIds = new Set(rowsOf(sent).map((row) => row.id));
  const taken = { ...record.taken };
  for (const row of [answer.workout, ...answer.exercises, ...answer.sets]) {
    taken[row.id] = Math.max(taken[row.id] ?? 0, row.rev);
  }
  const serverWorkout = workoutRowOf(answer);
  const serverWins = record.workout.rev <= serverWorkout.rev;
  // Deleted on another device: this phone's rows are kept as they are, for "Put it back".
  const deletedThere =
    serverWins && serverWorkout.deletedAt !== null && record.workout.deletedAt === null;
  let changed = false;
  const merge = <T extends AnyRow>(local: T[], theirs: T[]): T[] => {
    const byId = new Map(theirs.map((row) => [row.id, row]));
    const merged = local.map((row) => {
      const server = byId.get(row.id);
      if (!server) return row;
      byId.delete(row.id);
      if (deletedThere || row.rev > server.rev) return row;
      if (contentOf(row) !== contentOf(server)) changed = true;
      return server;
    });
    // Rows another device added: the server's, held as they are.
    for (const row of byId.values()) {
      if (!sentIds.has(row.id) && row.deletedAt === null) changed = true;
      merged.push(row);
    }
    return merged;
  };
  const exercises = merge(record.exercises, answer.exercises);
  const sets = merge(record.sets, answer.sets);
  let workout = record.workout;
  if (serverWins) {
    if (!deletedThere && contentOf(record.workout) !== contentOf(serverWorkout)) changed = true;
    workout = serverWorkout;
  }
  return {
    ...record,
    workout,
    exercises,
    sets,
    taken,
    changedElsewhere: record.changedElsewhere || changed,
    deletedElsewhere: record.deletedElsewhere || deletedThere,
  };
}

/** A record that has nothing left for the phone to do: finished or deleted, all sent, nothing to say. */
function settled(record: WaitingWorkout): boolean {
  return (
    !isOpen(record) &&
    !isWaiting(record) &&
    !record.refused &&
    !record.changedElsewhere &&
    !record.deletedElsewhere
  );
}

type Listener = () => void;

/**
 * The store: the records, read through a member's ID only, and every change
 * made one at a time. `snapshot()` is what React draws, kept in memory once
 * read; `subscribe()` is told of every change.
 */
export class WorkoutStore {
  private queue: Promise<unknown> = Promise.resolve();
  private readonly cache = new Map<string, WaitingWorkout[]>();
  private readonly loading = new Set<string>();
  private readonly listeners = new Set<Listener>();
  private readonly changeListeners = new Set<(memberId: string) => void>();

  constructor(
    private readonly backend: WorkoutBackend,
    private readonly now: () => Date = () => new Date(),
  ) {}

  /** Runs one change after the last has finished, whether or not that one failed. */
  private exclusive<T>(work: () => Promise<T>): Promise<T> {
    const next = this.queue.then(work, work);
    this.queue = next.catch(() => undefined);
    return next;
  }

  private notify(memberId: string, records: WaitingWorkout[]): void {
    this.cache.set(memberId, records);
    for (const listener of this.listeners) listener();
  }

  private async read(memberId: string): Promise<WaitingWorkout[]> {
    const records = await this.backend.all(memberId);
    // The oldest first: the order they are sent and listed in.
    return records.sort((a, b) => a.workout.startedAt.localeCompare(b.workout.startedAt));
  }

  /** Every record of the member, read from the phone. */
  list(memberId: string): Promise<WaitingWorkout[]> {
    return this.exclusive(async () => {
      const records = await this.read(memberId);
      this.notify(memberId, records);
      return records;
    });
  }

  /** One of the member's records, or null. */
  async get(memberId: string, id: string): Promise<WaitingWorkout | null> {
    return (await this.list(memberId)).find((record) => record.id === id) ?? null;
  }

  /** What was last read for the member, for drawing; undefined until it has been read. */
  snapshot(memberId: string): WaitingWorkout[] | undefined {
    return this.cache.get(memberId);
  }

  /** Reads the member's records once, for `snapshot()`, unless already read. */
  load(memberId: string): void {
    if (this.cache.has(memberId) || this.loading.has(memberId)) return;
    this.loading.add(memberId);
    void this.list(memberId)
      .catch(() => undefined)
      .finally(() => this.loading.delete(memberId));
  }

  /** Told whenever what is drawn may have changed: any read or write. */
  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /**
   * Told when the member changed a workout on this phone (started, changed,
   * put back), and only then: what the sender sends at once. An answer or a
   * read is not a change, so a send never sets off another by itself.
   */
  onChanged(listener: (memberId: string) => void): () => void {
    this.changeListeners.add(listener);
    return () => this.changeListeners.delete(listener);
  }

  private changedBy(memberId: string): void {
    for (const listener of this.changeListeners) listener(memberId);
  }

  private async save(memberId: string, record: WaitingWorkout): Promise<void> {
    if (settled(record)) await this.backend.remove(record.key);
    else await this.backend.put(record);
    this.notify(memberId, await this.read(memberId));
  }

  /**
   * Starts a workout on this phone (feature spec §42). One is open at a
   * time: with one open already, that one is answered and nothing starts.
   * A workout added to an earlier day starts finished (§48), so it waits
   * for nothing open.
   * With `LIMITS.waitingWorkouts` waiting, nothing new starts either (§53.3).
   */
  start(
    memberId: string,
    draft: WorkoutDraft,
  ): Promise<{ started: WaitingWorkout } | { open: WaitingWorkout } | { tooMany: number }> {
    return this.exclusive(async () => {
      const records = await this.read(memberId);
      const open = records.find(isOpen);
      if (open && isOpen(draft)) return { open };
      const waiting = records.filter(isWaiting).length;
      if (waiting >= LIMITS.waitingWorkouts) return { tooMany: waiting };
      const record: WaitingWorkout = {
        ...withRevs(null, draft),
        key: keyOf(memberId, draft.workout.id),
        memberId,
        id: draft.workout.id,
        taken: {},
        refused: null,
        changedElsewhere: false,
        deletedElsewhere: false,
        changedAt: this.now().toISOString(),
      };
      await this.save(memberId, record);
      this.changedBy(memberId);
      return { started: record };
    });
  }

  /**
   * Brings a workout the server holds onto the phone to change it (a past
   * one, or one open on another device), every row marked as held. One
   * already here is kept as it is.
   */
  adopt(memberId: string, answer: Workout): Promise<WaitingWorkout> {
    return this.exclusive(async () => {
      const records = await this.read(memberId);
      const here = records.find((record) => record.id === answer.workout.id);
      if (here) return here;
      const draft: WorkoutDraft = {
        workout: workoutRowOf(answer),
        exercises: answer.exercises,
        sets: answer.sets,
      };
      const record: WaitingWorkout = {
        ...draft,
        key: keyOf(memberId, draft.workout.id),
        memberId,
        id: draft.workout.id,
        taken: Object.fromEntries(rowsOf(draft).map((row) => [row.id, row.rev])),
        refused: null,
        changedElsewhere: false,
        deletedElsewhere: false,
        changedAt: this.now().toISOString(),
      };
      await this.backend.put(record);
      this.notify(memberId, await this.read(memberId));
      return record;
    });
  }

  /**
   * Changes a workout: `edit` is given it as it stands and answers it as it
   * should be; each row it changed gets a higher `rev`. A refusal is cleared,
   * since a change is how the member answers one (§53.2). Null when the
   * member has no such workout here.
   */
  change(
    memberId: string,
    id: string,
    edit: (draft: WorkoutDraft) => WorkoutDraft,
  ): Promise<WaitingWorkout | null> {
    return this.exclusive(async () => {
      const records = await this.read(memberId);
      const record = records.find((each) => each.id === id);
      if (!record) return null;
      const before: WorkoutDraft = {
        workout: record.workout,
        exercises: record.exercises,
        sets: record.sets,
      };
      const next: WaitingWorkout = {
        ...record,
        ...withRevs(before, edit(structuredClone(before))),
        refused: null,
        changedAt: this.now().toISOString(),
      };
      await this.save(memberId, next);
      this.changedBy(memberId);
      return next;
    });
  }

  /** The server's answer to a write (`withAnswer()`); the record leaves the store once it has nothing left to do. */
  answered(memberId: string, sent: PutWorkoutRequest, answer: Workout): Promise<void> {
    return this.exclusive(async () => {
      const records = await this.read(memberId);
      const record = records.find((each) => each.id === sent.workout.id);
      if (!record) return;
      await this.save(memberId, withAnswer(record, sent, answer));
    });
  }

  /**
   * Marks a workout refused, unless it was changed while the write was on its
   * way: then the change is sent instead, and may be taken.
   */
  refuse(memberId: string, sent: PutWorkoutRequest, reason: RefusedReason): Promise<void> {
    return this.exclusive(async () => {
      const records = await this.read(memberId);
      const record = records.find((each) => each.id === sent.workout.id);
      if (!record) return;
      const sentRevs = new Map(rowsOf(sent).map((row) => [row.id, row.rev]));
      const unchanged = rowsOf(record).every(
        (row) => !pendingRow(record, row) || sentRevs.get(row.id) === row.rev,
      );
      if (unchanged) await this.save(memberId, { ...record, refused: reason });
    });
  }

  /** The member has read that the workout came back different (§53.4). */
  seen(memberId: string, id: string): Promise<void> {
    return this.exclusive(async () => {
      const record = (await this.read(memberId)).find((each) => each.id === id);
      if (record) await this.save(memberId, { ...record, changedElsewhere: false });
    });
  }

  /**
   * "Put it back" on a workout deleted elsewhere (§53.4): the workout,
   * undeleted, and every row as this phone has it are sent again, each with a
   * `rev` above the one the server holds, so that each replaces the server's.
   */
  putBack(memberId: string, id: string): Promise<void> {
    return this.exclusive(async () => {
      const record = (await this.read(memberId)).find((each) => each.id === id);
      if (!record) return;
      const raise = <T extends AnyRow>(row: T): T => {
        const held = record.taken[row.id];
        if (held === undefined || held < row.rev) return row;
        return { ...row, rev: Math.min(held + 1, LIMITS.rev) };
      };
      await this.save(memberId, {
        ...record,
        workout: raise({ ...record.workout, deletedAt: null }),
        exercises: record.exercises.map(raise),
        sets: record.sets.map(raise),
        deletedElsewhere: false,
        changedAt: this.now().toISOString(),
      });
      this.changedBy(memberId);
    });
  }

  /**
   * Removes a workout from this phone: "Discard" on a waiting one, which the
   * screen asks about first, or "Let it go" on one deleted elsewhere. The app
   * never calls this by itself.
   */
  discard(memberId: string, id: string): Promise<void> {
    return this.exclusive(async () => {
      await this.backend.remove(keyOf(memberId, id));
      this.notify(memberId, await this.read(memberId));
    });
  }

  /** How many of the member's workouts have something the server does not. */
  async waitingCount(memberId: string): Promise<number> {
    return (await this.list(memberId)).filter(isWaiting).length;
  }
}

// ---------------------------------------------------------------------------
// The app's one store, made by `main.tsx` on a phone with IndexedDB.

let shared: WorkoutStore | null = null;

/** Makes the app's store on the phone's database. Called once, at start. */
export function configureWorkoutStore(open: () => Promise<IDBDatabase>): WorkoutStore {
  shared = new WorkoutStore(indexedDbWorkoutBackend(open));
  return shared;
}

/** Sets the app's store directly: for tests, and none to forget it. */
export function setWorkoutStore(store: WorkoutStore | null): void {
  shared = store;
}

/** The app's store, or none on a phone with no IndexedDB, where nothing can wait. */
export function workoutStore(): WorkoutStore | null {
  return shared;
}

const NOTHING: WaitingWorkout[] = [];
const subscribeNothing = () => () => undefined;

/**
 * The signed-in member's records, for drawing. Given the member `/me` names,
 * and nothing else: a record of anyone else is never read here. Empty until
 * read, and on a phone that cannot keep any.
 */
export function useWaitingWorkouts(memberId: string | undefined): WaitingWorkout[] {
  const store = shared;
  useEffect(() => {
    if (store && memberId) store.load(memberId);
  }, [memberId]);
  return useSyncExternalStore(
    store ? (listener) => store.subscribe(listener) : subscribeNothing,
    () => (store && memberId ? (store.snapshot(memberId) ?? NOTHING) : NOTHING),
    () => NOTHING,
  );
}

/**
 * Asks the phone to keep what the app stores (`navigator.storage.persist()`),
 * so that waiting workouts are not cleared under pressure. An iPhone grants it
 * with no prompt (T3.3). The answer is not needed: the waiting screen says
 * the storage line only where `persisted()` says no (§53.3).
 */
export async function askToKeepStorage(): Promise<boolean> {
  try {
    const storage = navigator.storage;
    if (!storage?.persist) return false;
    if (await storage.persisted()) return true;
    return await storage.persist();
  } catch {
    return false;
  }
}
