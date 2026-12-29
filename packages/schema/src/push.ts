import { z } from "zod";
import { Id } from "./id";
import { LIMITS, Timestamp } from "./primitives";

// Alerts on a locked phone (Phase 3 plan §8.1, T3.32): a phone's Web Push
// subscription, and the alerts the server sends at a rest's or a timer's end.
// An alert carries fixed words and nothing a member typed or logged.

/**
 * The push services a subscription may name. The server sends a request to
 * the endpoint the phone gives it, so it sends only to these: Apple's, for
 * the iPhones the household uses, and the other browsers' own services for a
 * member trying the app elsewhere. A host is one of these or ends with
 * `.<one of these>`.
 */
export const PUSH_SERVICE_HOSTS = [
  "push.apple.com",
  "fcm.googleapis.com",
  "push.services.mozilla.com",
  "notify.windows.com",
] as const;

/** Whether an endpoint is an `https` address on one of the push services. */
export function isPushEndpoint(endpoint: string): boolean {
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" || url.username !== "" || url.password !== "") return false;
  if (url.port !== "" && url.port !== "443") return false;
  const host = url.hostname.toLowerCase();
  return PUSH_SERVICE_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));
}

/** Base64url with no padding, as the browser gives a subscription's keys. */
const Base64Url = z.string().regex(/^[A-Za-z0-9_-]+$/, "Not base64url");

/** A phone's subscription as `PushSubscription.toJSON()` gives it, with an ID the phone makes. */
export const PutPushSubscriptionRequest = z
  .object({
    endpoint: z
      .string()
      .max(LIMITS.pushEndpointLength)
      .refine(isPushEndpoint, "Not a push service's address"),
    keys: z
      .object({
        // An uncompressed P-256 point: 65 bytes, 87 characters.
        p256dh: Base64Url.length(87),
        // 16 bytes: 22 characters.
        auth: Base64Url.length(22),
      })
      .strict(),
    /** What the phone calls itself, as the app words it ("iPhone"); never shown to anyone else. */
    device: z.string().trim().max(LIMITS.nameLength).nullable().default(null),
  })
  .strict();
export type PutPushSubscriptionRequest = z.input<typeof PutPushSubscriptionRequest>;

/** A subscription as the member reads it back: never its keys. */
export const PushSubscriptionView = z.object({
  id: Id,
  device: z.string().nullable(),
  createdAt: Timestamp,
});
export type PushSubscriptionView = z.infer<typeof PushSubscriptionView>;

/** `GET /push-subscriptions`: the install's public key, or null when alerts are not set up. */
export const PushSubscriptionsResponse = z.object({
  publicKey: z.string().nullable(),
  subscriptions: z.array(PushSubscriptionView),
});
export type PushSubscriptionsResponse = z.infer<typeof PushSubscriptionsResponse>;

export const PushSubscriptionResponse = z.object({ subscription: PushSubscriptionView });
export type PushSubscriptionResponse = z.infer<typeof PushSubscriptionResponse>;

/** What an alert is for, which decides its fixed words. */
export const TimerAlertKind = z.enum(["rest", "timer"]);
export type TimerAlertKind = z.infer<typeof TimerAlertKind>;

/** `PUT /timer-alerts/:id`: when the phone's rest or timer ends. Sent again when it moves. */
export const PutTimerAlertRequest = z
  .object({
    dueAt: Timestamp,
    kind: TimerAlertKind,
  })
  .strict();
export type PutTimerAlertRequest = z.input<typeof PutTimerAlertRequest>;

export const TimerAlertView = z.object({ id: Id, dueAt: Timestamp, kind: TimerAlertKind });
export type TimerAlertView = z.infer<typeof TimerAlertView>;

/**
 * `PUT /timer-alerts/:id`'s answer. `queued` is false when the alert is
 * kept but no subscription of the member's would receive it, or the install
 * has no keys: the phone then says that a locked phone gives no alert.
 */
export const TimerAlertResponse = z.object({ alert: TimerAlertView, queued: z.boolean() });
export type TimerAlertResponse = z.infer<typeof TimerAlertResponse>;

/** How far ahead an alert may be: the longest timer, and a margin for its lead-in and +30 s. */
export const TIMER_ALERT_AHEAD_MS = (LIMITS.timerSeconds + 600) * 1_000;

/** How late an alert may be asked for and still be sent: a phone a moment behind the server. */
export const TIMER_ALERT_LATE_MS = 5_000;

/**
 * What the push carries, encrypted to the phone: the kind and the alert's ID,
 * nothing else. The service worker words it from the app's own strings.
 */
export const TimerAlertPush = z.object({ kind: TimerAlertKind, id: Id });
export type TimerAlertPush = z.infer<typeof TimerAlertPush>;
