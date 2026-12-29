import { Id, type TimerAlertPush, Timestamp } from "@fitnessflare/schema";
import { z } from "zod";
import {
  claimTimerAlert,
  type Database,
  pushTargets,
  removeGoneSubscription,
  type Scope,
} from "../data";
import { type PushKeys, type PushOutcome, sendPush } from "../push";
import { asJobMember } from "./runner";

// Alerts on a locked phone (Phase 3 plan §8.1, T3.32): the queue's part. A
// route that puts an alert sends a message on the jobs queue, delayed to the
// alert's moment; when it arrives, this sends the alert in the member's own
// scope, only if the alert is still due at that moment. A moved alert has
// a newer message of its own; a cancelled one has no row. Neither is sent.

/**
 * An alert's message: which alert, whose, and the moment it was for. Never
 * the words or anything a member typed. Told apart from a job's message by
 * its keys; both are strict, so neither is ever read as the other.
 */
export const AlertMessage = z
  .object({
    alertId: Id,
    memberId: Id,
    dueAt: Timestamp,
  })
  .strict();
export type AlertMessage = z.input<typeof AlertMessage>;

/** What sending alerts needs from the Worker. */
export type AlertTools = {
  readonly database: Database;
  readonly fetch: typeof fetch;
  /** The install's VAPID keys, or null when the secrets are not set: nothing is sent. */
  readonly push: PushKeys | null;
  /** Puts an alert's message back on the queue to arrive in `delaySeconds`. */
  readonly sendAlert: (message: AlertMessage, delaySeconds: number) => Promise<unknown>;
  readonly now: () => Date;
};

/** The longest the queue may hold a message: a day (Cloudflare Queues' limit). */
export const MAX_DELAY_SECONDS = 86_400;

/** A message that arrives earlier than this before its moment is put back for the rest. */
const EARLY_MS = 1_000;

/** An alert found later than this after its moment is dropped: a rest that ended a minute ago needs no alert. */
export const TOO_LATE_MS = 60_000;

/** The whole seconds to hold a message so it arrives at `dueAt`, never less than none. */
export function delayUntil(dueAt: string, now: Date): number {
  const ms = Date.parse(dueAt) - now.getTime();
  return Math.min(MAX_DELAY_SECONDS, Math.max(0, Math.ceil(ms / 1000)));
}

/** What one message did, in counts and fixed words: for the log and the tests. */
export type AlertRun =
  | { readonly kind: "not_member" | "no_keys" | "not_due" | "early" }
  | { readonly kind: "too_late"; readonly lateMs: number }
  | {
      readonly kind: "sent";
      readonly lateMs: number;
      readonly sent: number;
      readonly gone: number;
      readonly failed: number;
    };

async function sendTo(
  scope: Scope,
  tools: AlertTools,
  keys: PushKeys,
  push: TimerAlertPush,
): Promise<{ sent: number; gone: number; failed: number }> {
  const targets = await pushTargets(scope);
  const outcomes: PushOutcome[] = await Promise.all(
    targets.map((target) => sendPush(tools.fetch, keys, target, push, tools.now())),
  );
  let sent = 0;
  let gone = 0;
  let failed = 0;
  for (const [i, outcome] of outcomes.entries()) {
    if (outcome.kind === "sent") sent++;
    else if (outcome.kind === "gone") {
      gone++;
      const target = targets[i];
      if (target) await removeGoneSubscription(scope, target.id, target.endpoint);
    } else {
      failed++;
      // A status and nothing else: never the endpoint, which names a phone.
      console.error(`alerts: a push service answered ${outcome.status ?? "nothing"}`);
    }
  }
  return { sent, gone, failed };
}

/**
 * One alert's message. Safe to run twice: the alert is deleted before it is
 * sent, so the second finds nothing. Not retried once taken: an alert late
 * by a retry's delay is no use, so a push service that fails is logged.
 */
export async function runAlert(body: AlertMessage, tools: AlertTools): Promise<AlertRun> {
  const message = AlertMessage.parse(body);
  const ran = await asJobMember(tools.database, message.memberId, null, async (scope) => {
    const now = tools.now();
    const due = Date.parse(message.dueAt);
    if (due - now.getTime() > EARLY_MS) {
      await tools.sendAlert(message, delayUntil(message.dueAt, now));
      return { kind: "early" } as const;
    }
    const keys = tools.push;
    if (keys === null) return { kind: "no_keys" } as const;
    const kind = await claimTimerAlert(scope, message.alertId, message.dueAt);
    if (kind === null) return { kind: "not_due" } as const;
    const lateMs = Math.max(0, now.getTime() - due);
    if (lateMs > TOO_LATE_MS) return { kind: "too_late", lateMs } as const;
    const counts = await sendTo(scope, tools, keys, { kind, id: message.alertId });
    return { kind: "sent", lateMs, ...counts } as const;
  });
  const run: AlertRun = ran === null ? { kind: "not_member" } : ran.answer;
  if (run.kind === "sent" || run.kind === "too_late") {
    // How late the queue brought it, for the staging check (plan §8.1): counts only.
    const counts =
      run.kind === "sent" ? `; ${run.sent} sent, ${run.gone} gone, ${run.failed} failed` : "";
    console.log(`alerts: ${run.kind}, ${run.lateMs} ms after its moment${counts}`);
  }
  return run;
}

/**
 * The queue handler's part for alerts: an alert's message is run and
 * acknowledged, whatever happens, since a late alert is no use. One from the
 * dead-letter queue is dropped. Answers false for a message that is not an
 * alert's.
 */
export function alertMessages(tools: AlertTools) {
  return async (message: Message<unknown>, deadLetter: boolean): Promise<boolean> => {
    const parsed = AlertMessage.safeParse(message.body);
    if (!parsed.success) return false;
    if (!deadLetter) {
      try {
        await runAlert(parsed.data, tools);
      } catch (error) {
        console.error("alerts: an alert could not be sent", error);
      }
    }
    message.ack();
    return true;
  };
}

/** The alert tools from the Worker's settings. */
export function alertToolsOf(
  database: Database,
  push: PushKeys | null,
  sendAlert: AlertTools["sendAlert"],
): AlertTools {
  return {
    database,
    fetch: (input, init) => fetch(input, init),
    push,
    sendAlert,
    now: () => new Date(),
  };
}
