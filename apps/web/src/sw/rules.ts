/*
 * What the service worker does with each request (T1.21), kept apart from
 * the worker itself so that it can be tested beside the app. The worker
 * keeps the app's own files and nothing else: never an answer from the API,
 * and never a page a navigation brought back, so a sign-in screen, an
 * error or someone else's page can never be kept in place of the app.
 */

/** One of the app's own files, as the build lists it. */
export type PrecacheEntry = { url: string; revision: string | null };

/**
 * The page every address of the app is drawn from, kept under `/`: the
 * Worker's static assets answer `/index.html` with a redirect to `/`, and a
 * redirect is never kept.
 */
export const SHELL = "/";

/** The address a precache entry is fetched and kept under: always from the root. */
export function precacheUrl(entry: PrecacheEntry | string): string {
  const url = typeof entry === "string" ? entry : entry.url;
  const path = url.startsWith("/") ? url : `/${url}`;
  return path === "/index.html" ? SHELL : path;
}

/**
 * The cache's name, from the build's list: a new build makes a new name, so
 * one release's files are never mixed with another's.
 */
export function cacheName(entries: readonly (PrecacheEntry | string)[]): string {
  let hash = 0x811c9dc5;
  for (const entry of entries) {
    const text =
      typeof entry === "string" ? entry : `${entry.url}\u0000${entry.revision ?? ""}\u0000`;
    for (let i = 0; i < text.length; i++) {
      hash ^= text.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193) >>> 0;
    }
  }
  return `fitnessflare-app-${hash.toString(16).padStart(8, "0")}`;
}

/** Whether a cache is one of this worker's, from this release or an older one. */
export function isAppCache(name: string): boolean {
  return name.startsWith("fitnessflare-app-");
}

export type Route =
  /** Answer with the kept page: an address of the app. */
  | { kind: "shell" }
  /** Answer with the kept file, or the network if it is somehow missing. */
  | { kind: "precached"; url: string }
  /** Leave it to the network, untouched and never kept. */
  | { kind: "network" };

/**
 * Where a request is answered from. `kept` is the set of the app's own
 * files, by address from the root.
 */
export function route(
  request: { method: string; mode: string; url: string },
  origin: string,
  kept: ReadonlySet<string>,
): Route {
  if (request.method !== "GET") return { kind: "network" };
  const url = new URL(request.url);
  if (url.origin !== origin) return { kind: "network" };
  // The API, sign-in included, is always asked: what it says is never kept here.
  if (url.pathname === "/api" || url.pathname.startsWith("/api/")) return { kind: "network" };
  if (request.mode === "navigate") return { kind: "shell" };
  if (kept.has(url.pathname)) return { kind: "precached", url: url.pathname };
  return { kind: "network" };
}

/**
 * Whether an answer may be kept as one of the app's files: a plain 200 from
 * the address asked, never a redirect (to a sign-in page or anywhere else)
 * and never an opaque or partial answer. For the page, it must be HTML.
 */
export function keepable(
  response: { ok: boolean; status: number; redirected: boolean; type: string; headers: Headers },
  url: string,
): boolean {
  if (!response.ok || response.status !== 200 || response.redirected) return false;
  if (response.type !== "basic" && response.type !== "default") return false;
  if (url === SHELL) {
    return (response.headers.get("content-type") ?? "").startsWith("text/html");
  }
  return true;
}

/**
 * What the page posts to a new release's worker that is waiting, to have it
 * take over now rather than when every window of the old one has closed. An
 * app installed on an iPhone is never closed, only hidden, so without this it
 * could keep an old release for days while the server moves on.
 */
export const ACTIVATE = "fitnessflare:activate";

/** How long after one reload for a new release the page will not reload for another. */
export const RELOAD_GAP_MS = 60_000;

/**
 * Whether the page may reload to show a new release now, given when it last
 * did (`null` for never, in this window). A reload that brought back the same
 * mismatch must not become a loop.
 */
export function mayReload(lastReloadAt: number | null, now: number): boolean {
  if (lastReloadAt === null || now < lastReloadAt) return true;
  return now - lastReloadAt >= RELOAD_GAP_MS;
}
