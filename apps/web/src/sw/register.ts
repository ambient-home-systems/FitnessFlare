/**
 * Registers the service worker (T1.21) in a built app. In development Vite
 * serves the files itself and nothing is kept, so a change always shows.
 * A worker that cannot be registered (a private window, an old browser)
 * leaves the app working as before, online only.
 */
export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => undefined);
  });
}
