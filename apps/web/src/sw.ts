/// <reference lib="webworker" />
/*
 * The service worker (T1.21), written by hand. It keeps the app's own files,
 * as the build lists them, so the app opens with no connection; it answers
 * every address of the app with the kept page; and it leaves the API to the
 * network, untouched and never kept. What a member's screens show offline
 * comes from the saved query cache (src/api/persist.ts), not from here.
 *
 * A new release waits until every window of the old one has closed, so a
 * page never loads one release's files into another's, unless the page asks
 * it to take over (`ACTIVATE`): the page then reloads at once, so it too never
 * mixes two releases (`src/sw/register.ts`). Built by
 * vite-plugin-pwa (injectManifest), which fills in `__WB_MANIFEST`.
 *
 * It also shows a locked phone's alert (plan §8.1, T3.34): the server's
 * push carries only the alert's kind and ID, and the words are the app's own
 * (`pushAlert()` in `src/sw/alerts.ts`). Pressing it opens the app.
 */

import { openAppFrom, pushAlert } from "./sw/alerts";
import {
  ACTIVATE,
  cacheName,
  isAppCache,
  keepable,
  type PrecacheEntry,
  precacheUrl,
  route,
  SHELL,
} from "./sw/rules";

declare const self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: (PrecacheEntry | string)[];
};

const entries = self.__WB_MANIFEST;
const CACHE = cacheName(entries);
const KEPT = new Set(entries.map(precacheUrl));

async function keepAll(): Promise<void> {
  const cache = await caches.open(CACHE);
  await Promise.all(
    [...KEPT].map(async (url) => {
      // Past the browser's own cache, so the files are this release's.
      const response = await fetch(url, {
        cache: "reload",
        credentials: "omit",
        redirect: "error",
      });
      if (!keepable(response, url)) {
        throw new Error(`Not kept: ${url} answered ${response.status}`);
      }
      await cache.put(url, response);
    }),
  );
}

self.addEventListener("install", (event) => {
  // If any file cannot be kept, this release is not installed and the last one stays.
  event.waitUntil(keepAll());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) {
        if (isAppCache(name) && name !== CACHE) await caches.delete(name);
      }
    })(),
  );
});

self.addEventListener("message", (event) => {
  if (event.data === ACTIVATE) void self.skipWaiting();
});

async function fromCache(url: string, request: Request): Promise<Response> {
  const cache = await caches.open(CACHE);
  const kept = await cache.match(url);
  return kept ?? fetch(request);
}

self.addEventListener("fetch", (event) => {
  const where = route(event.request, self.location.origin, KEPT);
  if (where.kind === "network") return;
  event.respondWith(
    where.kind === "shell" ? fromCache(SHELL, event.request) : fromCache(where.url, event.request),
  );
});

self.addEventListener("push", (event) => {
  const alert = pushAlert(event.data);
  // iOS asks that every push shows something, so one that cannot be read still shows its words.
  event.waitUntil(self.registration.showNotification(alert.title, alert.options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(openAppFrom(self.clients, self.location.origin));
});
