import {
  PushSubscriptionResponse,
  PushSubscriptionsResponse,
  type PutTimerAlertRequest,
  TimerAlertResponse,
} from "@fitnessflare/schema";
import { useQuery } from "@tanstack/react-query";
import { strings } from "../strings";
import { api } from "./client";
import { keys } from "./queries";

/*
 * Alerts on a locked phone (Phase 3 plan §8.1, T3.34): this phone's push
 * subscription, kept on the server under the member's own profile by ID, and
 * the alerts a rest or a timer puts there for its end. Whether alerts are on
 * is this phone's alone: the subscription's ID is kept in `localStorage`
 * under the member's ID, and iOS's own permission must still say granted.
 * Nothing here is kept in the saved query cache.
 */

const base = (memberId: string) => `/profiles/${encodeURIComponent(memberId)}`;
const keptKey = (memberId: string) => `fitnessflare.push.${memberId}`;
const offerKey = (memberId: string) => `fitnessflare.alertOffer.${memberId}`;

/** The install's public key (null when the owner has not added the keys) and the member's phones. */
export function usePushSettings(memberId: string | undefined) {
  return useQuery({
    queryKey: keys.pushSubscriptions(memberId ?? ""),
    queryFn: ({ signal }) =>
      api(`${base(memberId ?? "")}/push-subscriptions`, {
        schema: PushSubscriptionsResponse,
        signal,
      }),
    enabled: memberId !== undefined,
    staleTime: 10 * 60 * 1000,
  });
}

/** What this browser can do, before anything is asked. */
export type PushSupport = "ok" | "notInstalled" | "unsupported";

type Env = {
  window: Window & typeof globalThis;
  navigator: Navigator;
};

const isApple = (nav: Navigator) =>
  /iPhone|iPad|iPod/.test(nav.userAgent) ||
  (/Macintosh/.test(nav.userAgent) && nav.maxTouchPoints > 1);

function installed(env: Env): boolean {
  const standalone = (env.navigator as Navigator & { standalone?: boolean }).standalone;
  return standalone === true || env.window.matchMedia?.("(display-mode: standalone)").matches;
}

export function pushSupport(env: Env = { window, navigator }): PushSupport {
  const can =
    "serviceWorker" in env.navigator && "PushManager" in env.window && "Notification" in env.window;
  // iOS gives push only to an app opened from the Home Screen (16.4 and later).
  if (isApple(env.navigator) && !installed(env)) return "notInstalled";
  return can ? "ok" : "unsupported";
}

/** The ID this phone's subscription is kept under, while alerts are on here. */
export function keptSubscription(storage: Storage, memberId: string): string | null {
  try {
    return storage.getItem(keptKey(memberId));
  } catch {
    return null;
  }
}

function keepSubscription(storage: Storage, memberId: string, id: string | null) {
  try {
    if (id === null) storage.removeItem(keptKey(memberId));
    else storage.setItem(keptKey(memberId), id);
  } catch {
    // A full or closed storage: alerts read as off on this phone, and nothing else is lost.
  }
}

/** Whether alerts are on for this phone: kept here, and still allowed by iOS. */
export function alertsOnHere(storage: Storage, memberId: string): boolean {
  return (
    keptSubscription(storage, memberId) !== null &&
    typeof Notification !== "undefined" &&
    Notification.permission === "granted"
  );
}

/** Whether the one-time offer has been answered on this phone. */
export function offerAnswered(storage: Storage, memberId: string): boolean {
  try {
    return storage.getItem(offerKey(memberId)) !== null;
  } catch {
    return true;
  }
}

export function answerOffer(storage: Storage, memberId: string): void {
  try {
    storage.setItem(offerKey(memberId), "1");
  } catch {
    // Asked again next time, and nothing else is lost.
  }
}

function keyBytes(publicKey: string): Uint8Array<ArrayBuffer> {
  const text = atob(publicKey.replace(/-/g, "+").replace(/_/g, "/"));
  const bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i);
  return bytes;
}

function deviceName(nav: Navigator): string | null {
  if (/iPad/.test(nav.userAgent)) return strings.alerts.device.iPad;
  if (/iPhone/.test(nav.userAgent)) return strings.alerts.device.iPhone;
  return null;
}

/** How turning alerts on ended. */
export type TurnOnResult = "on" | "refused" | "dismissed" | "failed";

/**
 * Turns alerts on for this phone. Called straight from the press: iOS asks
 * its question only for one, so the permission is asked before anything is
 * awaited. Then the phone subscribes with the install's key and the server
 * keeps the subscription under a new ID.
 */
export async function turnAlertsOn(
  memberId: string,
  publicKey: string,
  newId: () => string,
  storage: Storage = localStorage,
): Promise<TurnOnResult> {
  let permission: NotificationPermission;
  try {
    permission = await Notification.requestPermission();
  } catch {
    return "failed";
  }
  if (permission === "denied") return "refused";
  if (permission !== "granted") return "dismissed";
  try {
    const registration = await navigator.serviceWorker.getRegistration("/");
    if (!registration) return "failed";
    const subscription =
      (await registration.pushManager.getSubscription()) ??
      (await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: keyBytes(publicKey),
      }));
    const json = subscription.toJSON();
    const id = keptSubscription(storage, memberId) ?? newId();
    await api(`${base(memberId)}/push-subscriptions/${encodeURIComponent(id)}`, {
      method: "PUT",
      body: {
        endpoint: json.endpoint,
        keys: { p256dh: json.keys?.p256dh, auth: json.keys?.auth },
        device: deviceName(navigator),
      },
      schema: PushSubscriptionResponse,
    });
    keepSubscription(storage, memberId, id);
    return "on";
  } catch {
    return "failed";
  }
}

/** Turns alerts off for this phone: the server forgets it first, then the phone unsubscribes. */
export async function turnAlertsOff(memberId: string, storage: Storage = localStorage) {
  const id = keptSubscription(storage, memberId);
  if (id !== null) {
    await api(`${base(memberId)}/push-subscriptions/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
  }
  keepSubscription(storage, memberId, null);
  try {
    const registration = await navigator.serviceWorker?.getRegistration("/");
    const subscription = await registration?.pushManager.getSubscription();
    await subscription?.unsubscribe();
  } catch {
    // The server no longer sends to it, which is what matters.
  }
}

/** Puts an alert for a rest's or timer's end; `queued` says whether a phone will be sent it. */
export async function putAlert(memberId: string, id: string, body: PutTimerAlertRequest) {
  const answer = await api(`${base(memberId)}/timer-alerts/${encodeURIComponent(id)}`, {
    method: "PUT",
    body,
    schema: TimerAlertResponse,
  });
  return answer.queued;
}

export async function deleteAlert(memberId: string, id: string): Promise<void> {
  await api(`${base(memberId)}/timer-alerts/${encodeURIComponent(id)}`, { method: "DELETE" });
}
