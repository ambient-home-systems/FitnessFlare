import { type PutWorkoutRequest, type Workout, WorkoutResponse } from "@fitnessflare/schema";
import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { useEffect, useSyncExternalStore } from "react";
import { ApiError, api, SignedOutError, UnreachableError } from "./client";
import { isSignedOut, subscribe as subscribeSession } from "./session";
import {
  isWaiting,
  pendingBody,
  type RefusedReason,
  type WaitingWorkout,
  type WorkoutStore,
  workoutStore,
} from "./workoutStore";

/*
 * Sending the workouts that wait (T3.8, the plan's §7.3 and §7.4; feature
 * spec §53.2). iOS gives a website no background work, so a workout is sent
 * only while the app is open: on each change, when the connection comes back,
 * when the app is opened or comes back to the screen, and every half minute
 * while something waits. Each send is the one write, `PUT /workouts/:id`,
 * with the rows that changed; sent twice, late or out of order it changes
 * nothing it should not, because the server keeps a row only for a higher
 * `rev`. So a write whose answer was lost is simply sent again.
 *
 * A sender works for one member, the one `/me` names, and sends only to that
 * member's own profile by its ID, never to `me`: under anyone else's session
 * the server answers 404 and writes nothing, so a waiting workout is never
 * sent under another member's session.
 */

/** How often a waiting workout is tried again while the app is open (§53.2). */
export const RETRY_MS = 30_000;

/** Where a workout is on its way to the server, as its line says it (§53.2). */
export type SyncState =
  | { kind: "sent" }
  | { kind: "kept" }
  | { kind: "sending" }
  | { kind: "signIn" }
  | { kind: "refused"; reason: RefusedReason };

/** The one write: the member's own profile by ID, and the answer checked against the shared schema. */
export function putWorkout(memberId: string, body: PutWorkoutRequest): Promise<Workout> {
  return api(
    `/profiles/${encodeURIComponent(memberId)}/workouts/${encodeURIComponent(body.workout.id)}`,
    { method: "PUT", body, schema: WorkoutResponse },
  );
}

/**
 * A refusal that will not pass however often the same write is sent, with
 * the reason the line gives; null for anything that may pass on its own
 * (no connection, the server's own fault, a rate limit, an answer this
 * release does not understand, a profile the session does not open).
 */
export function refusalOf(error: unknown): RefusedReason | null {
  if (!(error instanceof ApiError)) return null;
  if (error.status === 422 && error.code === "too_many") return "too_big";
  if (error.status === 422 && error.code === "ahead") return "bad_day";
  if (error.status === 413) return "too_big";
  if (error.status === 400 || error.status === 409 || error.status === 422) return "problem";
  return null;
}

type Listener = () => void;

/** A write's rows and their `rev`s, as one text. */
function signatureOf(body: PutWorkoutRequest): string {
  return JSON.stringify(
    [body.workout, ...body.exercises, ...body.sets].map((row) => [row.id, row.rev]),
  );
}

export type SenderOptions = {
  store: WorkoutStore;
  memberId: string;
  /** The write; `putWorkout()` unless a test hands its own server. */
  put?: (memberId: string, body: PutWorkoutRequest) => Promise<Workout>;
  /** Told of every answer, so the app's cache of workouts is asked again. */
  onAnswer?: (answer: Workout) => void;
};

/**
 * Sends one member's waiting workouts. `send()` runs a round, oldest first;
 * asked while one runs, it runs one more after it, so a change made during a
 * send is never left behind. A round stops at the first sign of no
 * connection or an ended session, since the others would fail the same way.
 */
export function createSender({ store, memberId, put = putWorkout, onAnswer }: SenderOptions) {
  const sending = new Set<string>();
  // The rows of each workout's last write the server answered. The same rows
  // again would be answered the same way, so they are not sent again until
  // something changes: a server that kept an older `rev` cannot make a loop.
  const answeredWith = new Map<string, string>();
  const listeners = new Set<Listener>();
  let running: Promise<void> | null = null;
  let again = false;

  const changed = () => {
    for (const listener of listeners) listener();
  };

  const sendOne = async (record: WaitingWorkout): Promise<"next" | "stop"> => {
    const body = pendingBody(record);
    if (!body) return "next";
    const signature = signatureOf(body);
    if (answeredWith.get(record.id) === signature) return "next";
    sending.add(record.id);
    changed();
    try {
      const answer = await put(memberId, body);
      answeredWith.set(record.id, signature);
      await store.answered(memberId, body, answer);
      onAnswer?.(answer);
      return "next";
    } catch (error) {
      if (error instanceof SignedOutError || error instanceof UnreachableError) return "stop";
      const reason = refusalOf(error);
      if (reason) await store.refuse(memberId, body, reason);
      return "next";
    } finally {
      sending.delete(record.id);
      changed();
    }
  };

  const round = async () => {
    if (isSignedOut()) return;
    const records = await store.list(memberId);
    for (const record of records) {
      if (record.refused || record.deletedElsewhere || !isWaiting(record)) continue;
      if ((await sendOne(record)) === "stop") return;
    }
  };

  const send = (): Promise<void> => {
    if (running) {
      again = true;
      return running;
    }
    running = (async () => {
      do {
        again = false;
        try {
          await round();
        } catch {
          // A store that could not be read is tried again on the next reason to send.
        }
      } while (again);
    })().finally(() => {
      running = null;
    });
    return running;
  };

  return {
    send,
    /** Whether a workout's write is on its way. */
    isSending: (id: string) => sending.has(id),
    subscribe: (listener: Listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}

export type Sender = ReturnType<typeof createSender>;

/**
 * A workout's line (§53.2), from its record, whether its write is on its
 * way, and whether the session has ended. A workout with no record on the
 * phone is on the server: "sent".
 */
export function syncStateOf(
  record: WaitingWorkout | undefined,
  sending: boolean,
  signedOut: boolean,
): SyncState {
  if (!record) return { kind: "sent" };
  if (record.refused) return { kind: "refused", reason: record.refused };
  if (!isWaiting(record)) return { kind: "sent" };
  if (signedOut) return { kind: "signIn" };
  if (sending) return { kind: "sending" };
  return { kind: "kept" };
}

/**
 * Starts sending for the member: at once, on every change to the store, when
 * the connection comes back, when the app returns to the screen, when the
 * session is alive again, and every half minute while something waits.
 * Answers the way to stop it.
 */
export function startSending(sender: Sender, store: WorkoutStore, memberId: string): () => void {
  const kick = () => void sender.send();
  const onVisible = () => {
    if (document.visibilityState === "visible") kick();
  };
  const onSession = () => {
    if (!isSignedOut()) kick();
  };
  // A change made on this phone is sent as it is made, set by set (§53.2).
  const onChanged = (changed: string) => {
    if (changed === memberId) kick();
  };
  const timer = setInterval(() => {
    if (store.snapshot(memberId)?.some((record) => isWaiting(record) && !record.refused)) kick();
  }, RETRY_MS);
  window.addEventListener("online", kick);
  document.addEventListener("visibilitychange", onVisible);
  const stopSession = subscribeSession(onSession);
  const stopStore = store.onChanged(onChanged);
  kick();
  return () => {
    clearInterval(timer);
    window.removeEventListener("online", kick);
    document.removeEventListener("visibilitychange", onVisible);
    stopSession();
    stopStore();
  };
}

// ---------------------------------------------------------------------------
// The app's sender: one at a time, for the member `/me` names.

let current: { memberId: string; sender: Sender; stop: () => void; users: number } | null = null;

/** The answers a sent workout changes: that range of days, and the exercises' last workouts. */
function refreshAfter(queryClient: QueryClient, memberId: string) {
  return () => {
    void queryClient.invalidateQueries({ queryKey: [memberId, "workouts"] });
    void queryClient.invalidateQueries({ queryKey: [memberId, "lastSets"] });
  };
}

/** The app's sender for the member, made on first use; another member's is stopped first. */
function senderFor(memberId: string, queryClient: QueryClient): typeof current {
  const store = workoutStore();
  if (!store) return null;
  if (current && current.memberId !== memberId) {
    current.stop();
    current = null;
  }
  if (!current) {
    const sender = createSender({
      store,
      memberId,
      onAnswer: refreshAfter(queryClient, memberId),
    });
    current = { memberId, sender, stop: startSending(sender, store, memberId), users: 0 };
  }
  return current;
}

/**
 * Keeps the signed-in member's waiting workouts going to the server while a
 * signed-in page is open. `SignedInFrame` calls it with the member `/me`
 * names; with none, nothing is sent.
 */
export function useWorkoutSender(memberId: string | undefined): void {
  const queryClient = useQueryClient();
  useEffect(() => {
    if (!memberId) return;
    const held = senderFor(memberId, queryClient);
    if (!held) return;
    held.users++;
    return () => {
      held.users--;
      // Left running between pages; stopped when no page holds it a moment later.
      setTimeout(() => {
        if (current === held && held.users === 0) {
          held.stop();
          current = null;
        }
      }, 0);
    };
  }, [memberId, queryClient]);
}

const nobodySending = () => false;
const subscribeNobody = () => () => undefined;

/** Whether a workout's write is on its way, for its line. */
export function useSending(memberId: string | undefined, id: string): boolean {
  const held = current && current.memberId === memberId ? current : null;
  return useSyncExternalStore(
    held ? held.sender.subscribe : subscribeNobody,
    held ? () => held.sender.isSending(id) : nobodySending,
    nobodySending,
  );
}

/**
 * Before signing out (§53.5): sends what waits, then answers how many of the
 * member's workouts are still only on this phone. Zero means signing out
 * leaves nothing unsent; more, and the member is asked first.
 */
export async function sendBeforeSignOut(
  memberId: string,
  queryClient: QueryClient,
): Promise<number> {
  const store = workoutStore();
  if (!store) return 0;
  const held = senderFor(memberId, queryClient);
  try {
    await held?.sender.send();
  } catch {
    // Counted below, whatever happened.
  }
  return store.waitingCount(memberId);
}
