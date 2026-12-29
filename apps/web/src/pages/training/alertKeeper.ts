import {
  newId,
  type PutTimerAlertRequest,
  type TimerAlertKind,
  type TimerRecord,
  timerLength,
} from "@fitnessflare/schema";
import { useEffect, useSyncExternalStore } from "react";
import { alertsOnHere, deleteAlert, putAlert } from "../../api/alerts";
import { UnreachableError } from "../../api/client";
import type { NoAlert } from "./AlertParts";
import { readTimer } from "./timerKeep";
import { onTimers } from "./timerNotice";
import { clockKey } from "./workout/rest";

/*
 * The alert keeper (Phase 3 plan §8.1, T3.34). What the phone keeps of its
 * rests and timers already says when each ends; this works out, from that
 * alone, which alerts the server should hold for a locked phone and puts or
 * deletes them to match: one for the workout's rest, one for the timer from
 * Timers (or a run program's session), one for a routine's timer. It runs on
 * every write of a rest or a timer, when the connection returns and when the
 * app is shown again, one round at a time, and only while alerts are on for
 * this phone.
 *
 * What it has put is kept in `localStorage` under the member's ID: each
 * alert's ID (so a moved rest replaces its alert rather than adding one), its
 * moment, and why a locked phone will give none when it will not, which the
 * rest band and a running timer say.
 */

export type AlertSlot = "rest" | "timer" | "routine";
const SLOTS: AlertSlot[] = ["rest", "timer", "routine"];
const KIND: Record<AlertSlot, TimerAlertKind> = { rest: "rest", timer: "timer", routine: "timer" };

type Kept = { id: string; dueAt: string; why?: NoAlert };
type KeptAlerts = Partial<Record<AlertSlot, Kept>>;
type Wanted = Record<AlertSlot, PutTimerAlertRequest | null>;

const keptKey = (memberId: string) => `fitnessflare.alerts.${memberId}`;

/** When a timer ends, as a moment in milliseconds; null while paused, stopped or with no end. */
export function timerEndsAt(record: TimerRecord): number | null {
  if (record.pausedAt !== null || record.stoppedAt !== null) return null;
  const length = timerLength(record.shape);
  if (length === null) return null;
  return record.startedAt + record.leadInMs + record.pausedMs + length * 1000;
}

function readKept(storage: Storage, memberId: string): KeptAlerts {
  try {
    const raw = storage.getItem(keptKey(memberId));
    return raw ? (JSON.parse(raw) as KeptAlerts) : {};
  } catch {
    return {};
  }
}

function writeKept(storage: Storage, memberId: string, kept: KeptAlerts): void {
  try {
    if (Object.keys(kept).length === 0) storage.removeItem(keptKey(memberId));
    else storage.setItem(keptKey(memberId), JSON.stringify(kept));
  } catch {
    // A full or closed storage: the next round puts each alert again under a new ID.
  }
}

function readClockRaw(
  storage: Storage,
  memberId: string,
): { rest?: { endsAt?: string } | null; timer?: unknown } | null {
  try {
    const raw = storage.getItem(clockKey(memberId));
    return raw ? (JSON.parse(raw) as { rest?: { endsAt?: string } | null; timer?: unknown }) : null;
  } catch {
    return null;
  }
}

const ahead = (at: number | null, now: number): string | null =>
  at !== null && Number.isFinite(at) && at > now ? new Date(at).toISOString() : null;

/** The alerts the phone's rests and timers call for at `now`. */
export function wantedAlerts(storage: Storage, memberId: string, now: number): Wanted {
  const clock = readClockRaw(storage, memberId);
  const rest = clock?.rest?.endsAt ? ahead(Date.parse(clock.rest.endsAt), now) : null;
  const timerRecord = readTimer(storage, memberId);
  const timer = timerRecord ? ahead(timerEndsAt(timerRecord), now) : null;
  const routineRecord = clock?.timer ? readRoutineTimer(clock.timer) : null;
  const routine = routineRecord ? ahead(timerEndsAt(routineRecord), now) : null;
  const of = (slot: AlertSlot, dueAt: string | null) =>
    dueAt === null ? null : { dueAt, kind: KIND[slot] };
  return { rest: of("rest", rest), timer: of("timer", timer), routine: of("routine", routine) };
}

function readRoutineTimer(value: unknown): TimerRecord | null {
  const record = value as Partial<TimerRecord> | null;
  return record && typeof record.startedAt === "number" && record.shape
    ? (record as TimerRecord)
    : null;
}

export type AlertIo = {
  put: (id: string, body: PutTimerAlertRequest) => Promise<boolean>;
  remove: (id: string) => Promise<void>;
  newId: () => string;
};

/**
 * One round: puts, moves and deletes the server's alerts to match what the
 * phone wants. An alert whose moment has passed is forgotten without asking
 * the server, which deleted it as it sent it; deleting it then could only
 * take back an alert a moment late. A put that never reached the server is
 * tried again on the next round; one the server refused is not.
 */
export async function keepAlerts(
  storage: Storage,
  memberId: string,
  now: number,
  on: boolean,
  io: AlertIo,
): Promise<void> {
  const wanted: Wanted = on
    ? wantedAlerts(storage, memberId, now)
    : { rest: null, timer: null, routine: null };
  const kept = readKept(storage, memberId);
  for (const slot of SLOTS) {
    let had = kept[slot];
    if (had && Date.parse(had.dueAt) <= now) {
      delete kept[slot];
      had = undefined;
    }
    const want = wanted[slot];
    if (want === null) {
      if (!had) continue;
      if (had.why === "offline" || had.why === "failed") {
        // Never held by the server, or refused by it: nothing there to delete.
        delete kept[slot];
        continue;
      }
      try {
        await io.remove(had.id);
        delete kept[slot];
      } catch (error) {
        // No connection: deleted on a later round. Refused: nothing more can be done.
        if (!(error instanceof UnreachableError)) delete kept[slot];
      }
      continue;
    }
    if (had && had.dueAt === want.dueAt && had.why !== "offline") continue;
    const id = had?.id ?? io.newId();
    try {
      const queued = await io.put(id, want);
      kept[slot] = queued ? { id, dueAt: want.dueAt } : { id, dueAt: want.dueAt, why: "failed" };
    } catch (error) {
      kept[slot] = {
        id,
        dueAt: want.dueAt,
        why: error instanceof UnreachableError ? "offline" : "failed",
      };
    }
  }
  writeKept(storage, memberId, kept);
}

/** Why a slot's running rest or timer gives no alert on a locked phone, when it does not. */
export function noAlertFor(
  storage: Storage,
  memberId: string,
  slot: AlertSlot,
  now: number = Date.now(),
): NoAlert | null {
  const had = readKept(storage, memberId)[slot];
  if (!had?.why || Date.parse(had.dueAt) <= now) return null;
  return had.why;
}

const listeners = new Set<() => void>();

/** Told when alerts are turned on or off on this phone, or a round has ended. */
export function alertsChanged(): void {
  for (const listener of listeners) listener();
}

export function subscribeAlerts(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

let round: Promise<void> = Promise.resolve();

/** Starts a round after the one under way, for the member `/me` names. */
export function runAlertRound(memberId: string): Promise<void> {
  round = round
    .then(() =>
      keepAlerts(localStorage, memberId, Date.now(), alertsOnHere(localStorage, memberId), {
        put: (id, body) => putAlert(memberId, id, body),
        remove: (id) => deleteAlert(memberId, id),
        newId: () => newId(),
      }),
    )
    .catch(() => undefined)
    .then(alertsChanged);
  return round;
}

/** Keeps the server's alerts in step with the phone's rests and timers, while a member is signed in. */
export function useAlertKeeper(memberId: string | undefined): void {
  useEffect(() => {
    if (!memberId) return;
    const run = () => void runAlertRound(memberId);
    const onVisible = () => {
      if (document.visibilityState === "visible") run();
    };
    run();
    const stop = onTimers(run);
    window.addEventListener("online", run);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stop();
      window.removeEventListener("online", run);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [memberId]);
}

/** The line a running rest or timer shows when a locked phone gives it no alert. */
export function useNoAlert(memberId: string | undefined, slot: AlertSlot): NoAlert | undefined {
  return (
    useSyncExternalStore(
      subscribeAlerts,
      () => (memberId ? noAlertFor(localStorage, memberId, slot) : null),
      () => null,
    ) ?? undefined
  );
}
