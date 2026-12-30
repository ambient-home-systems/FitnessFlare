/// <reference lib="webworker" />
import { alerts } from "../strings/alerts";

/*
 * A locked phone's alert in the service worker (plan §8.1, T3.34). The push
 * is `{ kind, id }` (`TimerAlertPush`), encrypted to this phone; the words
 * shown are the app's own. The alert's ID is its tag, so the same alert
 * delivered twice shows once.
 */

type Shown = { title: string; options: NotificationOptions };

type PushBody = { json(): unknown } | null;

export function pushAlert(data: PushBody): Shown {
  let kind: "rest" | "timer" = "timer";
  let id: string | undefined;
  try {
    const body = data?.json() as { kind?: unknown; id?: unknown } | undefined;
    if (body?.kind === "rest") kind = "rest";
    if (typeof body?.id === "string") id = body.id;
  } catch {
    // Not JSON: shown as a timer's end, the plainer of the two.
  }
  const words = alerts.push[kind];
  return {
    title: words.title,
    options: { body: words.body, icon: "/icon-192.png", ...(id ? { tag: id } : {}) },
  };
}

/** Brings the app to the front, or opens it, when its alert is pressed. */
export async function openAppFrom(clients: Clients, origin: string): Promise<void> {
  const open = await clients.matchAll({ type: "window", includeUncontrolled: true });
  const ours = open.find((client) => client.url.startsWith(origin)) as WindowClient | undefined;
  if (ours) {
    await ours.focus();
    return;
  }
  await clients.openWindow("/");
}
