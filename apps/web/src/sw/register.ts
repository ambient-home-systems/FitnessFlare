import { ACTIVATE, mayReload } from "./rules";

/*
 * Registers the service worker (T1.21) in a built app. In development Vite
 * serves the files itself and nothing is kept, so a change always shows.
 * A worker that cannot be registered (a private window, an old browser)
 * leaves the app working as before, online only.
 *
 * A new release's worker waits while any window of the old one is open, and
 * an app installed on an iPhone is hidden, never closed. So the page has the
 * new release take over in two cases where nothing is lost by reloading:
 * when the app opens and a new release is already waiting, and when an
 * answer from the API does not fit the app's own schema (`updateApp()`),
 * which means the server has moved on to a release this copy does not know.
 * The page then reloads once, on the new release's files alone.
 */

const RELOADED_AT = "fitnessflare:reloaded-at";

let registration: Promise<ServiceWorkerRegistration | undefined> = Promise.resolve(undefined);

export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  // A worker already in charge means a later change of worker is a new release.
  const hadWorker = navigator.serviceWorker.controller !== null;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (hadWorker) reloadOnce();
  });
  registration = new Promise((resolve) => {
    window.addEventListener("load", () => {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/" })
        .then((found) => {
          if (found.waiting && navigator.serviceWorker.controller) {
            found.waiting.postMessage(ACTIVATE);
          }
          resolve(found);
        })
        .catch(() => resolve(undefined));
    });
  });
}

/**
 * Looks for a new release and has it take over, once it has kept its files.
 * Called when an answer from the API does not fit the app's schema. With no
 * new release to be found nothing happens, and the screen shows its problem.
 */
export function updateApp(): void {
  void (async () => {
    const found = await registration;
    if (!found || !navigator.serviceWorker.controller) return;
    try {
      await found.update();
    } catch {
      // No connection, or the worker's file could not be read: stay as we are.
    }
    if (found.waiting) {
      found.waiting.postMessage(ACTIVATE);
      return;
    }
    const installing = found.installing;
    installing?.addEventListener("statechange", () => {
      if (installing.state === "installed") installing.postMessage(ACTIVATE);
    });
  })();
}

function reloadOnce(): void {
  const now = Date.now();
  try {
    const kept = Number(sessionStorage.getItem(RELOADED_AT) ?? Number.NaN);
    if (!mayReload(Number.isFinite(kept) ? kept : null, now)) return;
    sessionStorage.setItem(RELOADED_AT, String(now));
  } catch {
    // Storage refused (a private window): reload anyway, the guard is only against a loop.
  }
  window.location.reload();
}
