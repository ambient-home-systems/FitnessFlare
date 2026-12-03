/// <reference lib="webworker" />
/*
 * The service worker (T1.21), written by hand. It keeps the app's own files,
 * as the build lists them, so the app opens with no connection; it answers
 * every address of the app with the kept page; and it leaves the API to the
 * network, untouched and never kept. What a member's screens show offline
 * comes from the saved query cache (src/api/persist.ts), not from here.
 *
 * A new release waits until every window of the old one has closed, so a
 * page never loads one release's files into another's. Built by
 * vite-plugin-pwa (injectManifest), which fills in `__WB_MANIFEST`.
 */
import {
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
