import {
  LIMITS,
  type PushSubscriptionView,
  type PutPushSubscriptionRequest,
  type PutTimerAlertRequest,
  TimerAlertKind,
  type TimerAlertView,
} from "@fitnessflare/schema";
import { eq, lt } from "drizzle-orm";
import type { z } from "zod";
import { pushSubscriptions, timerAlerts } from "../core/schema";
import type { Scope, Write } from "../core/scope";

// Alerts on a locked phone (Phase 3 plan §8.1, T3.32): a member's phones'
// push subscriptions, and the alerts waiting to be sent to them. Both are
// the member's alone. An alert is sent by the job runner, in the member's own
// scope, only while its row still says the moment the message was for.

type SubscriptionRow = typeof pushSubscriptions.$inferSelect;
type AlertRow = typeof timerAlerts.$inferSelect;

type SubscriptionInput = z.output<typeof PutPushSubscriptionRequest>;

function toSubscription(row: SubscriptionRow): PushSubscriptionView {
  return { id: row.id, device: row.device, createdAt: row.createdAt };
}

function toAlert(row: AlertRow): TimerAlertView {
  return { id: row.id, dueAt: row.dueAt, kind: TimerAlertKind.parse(row.kind) };
}

/** The member's phones, the oldest first. Never their keys. */
export async function listPushSubscriptions(scope: Scope): Promise<PushSubscriptionView[]> {
  const rows = await scope.rows(pushSubscriptions);
  return rows
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))
    .map(toSubscription);
}

export type PushSubscriptionSaved =
  | { saved: PushSubscriptionView; created: boolean }
  | { tooMany: true }
  | { idTaken: true };

/**
 * Saves this phone's subscription under the phone's ID, safe to send again.
 * The same ID replaces its keys (a browser renews them); the same endpoint
 * under another of the member's IDs is replaced, in the same batch, so a
 * phone is one row. An ID that is not the member's answers `idTaken`.
 */
export async function putPushSubscription(
  scope: Scope,
  id: string,
  input: SubscriptionInput,
): Promise<PushSubscriptionSaved> {
  scope.mustWrite(pushSubscriptions);
  const values = {
    endpoint: input.endpoint,
    p256dh: input.keys.p256dh,
    auth: input.keys.auth,
    device: input.device ?? null,
  };
  const own = await scope.rows(pushSubscriptions);
  const same = own.find((row) => row.id === id);
  if (same) {
    const sameEndpoint = own.find((row) => row.id !== id && row.endpoint === values.endpoint);
    const writes: Write[] = [];
    if (sameEndpoint) writes.push(scope.remove(pushSubscriptions, sameEndpoint.id));
    writes.push(scope.update(pushSubscriptions, id, same.version, values));
    await scope.write(writes as [Write, ...Write[]]);
    const row = await scope.rows(pushSubscriptions, eq(pushSubscriptions.id, id)).get();
    return row ? { saved: toSubscription(row), created: false } : { idTaken: true };
  }
  const others = own.filter((row) => row.endpoint !== values.endpoint);
  if (others.length >= LIMITS.pushSubscriptions) return { tooMany: true };
  const insert = scope.insert(pushSubscriptions, { id, ...values });
  const replaced = own.find((row) => row.endpoint === values.endpoint);
  const answers = replaced
    ? (await scope.write([scope.remove(pushSubscriptions, replaced.id), insert]))[1]
    : (await scope.write([insert]))[0];
  const made = answers[0];
  // Nothing made: the ID is someone else's (the member's own would have been found).
  if (!made) return { idTaken: true };
  return { saved: toSubscription(made), created: true };
}

/** Takes a phone off: it is sent nothing more. Already gone changes nothing. */
export async function deletePushSubscription(scope: Scope, id: string): Promise<void> {
  scope.mustWrite(pushSubscriptions);
  await scope.write([scope.remove(pushSubscriptions, id)]);
}

/** Where the member's alerts go: every phone of theirs, with its keys. For the job alone. */
export async function pushTargets(
  scope: Scope,
): Promise<{ id: string; endpoint: string; p256dh: string; auth: string }[]> {
  const rows = await scope.rows(pushSubscriptions);
  return rows.map((row) => ({
    id: row.id,
    endpoint: row.endpoint,
    p256dh: row.p256dh,
    auth: row.auth,
  }));
}

/**
 * Deletes a subscription the push service says is gone, if it still has the
 * endpoint that was sent to: one the phone has saved again since is kept.
 */
export async function removeGoneSubscription(
  scope: Scope,
  id: string,
  endpoint: string,
): Promise<void> {
  scope.mustWrite(pushSubscriptions);
  await scope.write([
    scope.remove(pushSubscriptions, id, eq(pushSubscriptions.endpoint, endpoint)),
  ]);
}

/** An alert this long past its moment is never sent, and is deleted when the member next puts one. */
export const STALE_ALERT_MS = 60 * 60 * 1000;

export type TimerAlertSaved = { saved: TimerAlertView } | { tooMany: true } | { idTaken: true };

/**
 * Puts the alert for a rest or timer, by the phone's ID: new, or moved to a
 * new moment. Safe to send again. The member's alerts more than an hour past
 * are deleted in the same batch. The route has checked the moment.
 */
export async function putTimerAlert(
  scope: Scope,
  id: string,
  input: PutTimerAlertRequest,
  now: Date,
): Promise<TimerAlertSaved> {
  scope.mustWrite(timerAlerts);
  const stale = new Date(now.getTime() - STALE_ALERT_MS).toISOString();
  const own = await scope.rows(timerAlerts);
  const writes: Write[] = [];
  const old = own.filter((row) => row.id !== id && row.dueAt < stale).map((row) => row.id);
  if (old.length > 0) writes.push(scope.removeMany(timerAlerts, old));
  const same = own.find((row) => row.id === id);
  if (same) {
    writes.push(
      scope.update(timerAlerts, id, same.version, { dueAt: input.dueAt, kind: input.kind }),
    );
  } else {
    const waiting = own.filter((row) => row.dueAt >= stale);
    if (waiting.length >= LIMITS.timerAlerts) return { tooMany: true };
    writes.push(scope.insert(timerAlerts, { id, dueAt: input.dueAt, kind: input.kind }));
  }
  await scope.write(writes as [Write, ...Write[]]);
  const row = await scope.rows(timerAlerts, eq(timerAlerts.id, id)).get();
  return row ? { saved: toAlert(row) } : { idTaken: true };
}

/** The member's alerts waiting, the soonest first. */
export async function listTimerAlerts(scope: Scope): Promise<TimerAlertView[]> {
  const rows = await scope.rows(timerAlerts);
  return rows.sort((a, b) => a.dueAt.localeCompare(b.dueAt)).map(toAlert);
}

/** Cancels an alert: a pause, a rest skipped, a timer ended early. Already gone changes nothing. */
export async function deleteTimerAlert(scope: Scope, id: string): Promise<void> {
  scope.mustWrite(timerAlerts);
  await scope.write([scope.remove(timerAlerts, id)]);
}

/**
 * Takes an alert to send it: deletes it if it is still due at `dueAt`, and
 * answers its kind; null when it has moved, been cancelled, or another
 * delivery of the same message took it first. Deleting first is what makes a
 * message delivered twice send once.
 */
export async function claimTimerAlert(
  scope: Scope,
  id: string,
  dueAt: string,
): Promise<TimerAlertKind | null> {
  scope.mustWrite(timerAlerts);
  const row = await scope
    .rows(timerAlerts, eq(timerAlerts.id, id), eq(timerAlerts.dueAt, dueAt))
    .get();
  if (!row) return null;
  const [taken] = await scope.write([
    scope.removeMany(timerAlerts, [id], eq(timerAlerts.dueAt, dueAt)),
  ]);
  return taken.length === 1 ? TimerAlertKind.parse(row.kind) : null;
}

/** The daily sweep's part (T3.32): alerts more than an hour past, which no message will send. */
export async function sweepStaleAlerts(scope: Scope, now: Date): Promise<number> {
  scope.mustWrite(timerAlerts);
  const stale = new Date(now.getTime() - STALE_ALERT_MS).toISOString();
  const rows = await scope.rows(timerAlerts, lt(timerAlerts.dueAt, stale));
  if (rows.length === 0) return 0;
  await scope.write([
    scope.removeMany(
      timerAlerts,
      rows.map((row) => row.id),
    ),
  ]);
  return rows.length;
}
