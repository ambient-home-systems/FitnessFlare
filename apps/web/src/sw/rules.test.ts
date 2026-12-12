import { describe, expect, it } from "vitest";
import {
  cacheName,
  isAppCache,
  keepable,
  mayReload,
  precacheUrl,
  RELOAD_GAP_MS,
  route,
  SHELL,
} from "./rules";

const ORIGIN = "https://app.example.com";
const KEPT = new Set([SHELL, "/assets/index-abc123.js", "/manifest.webmanifest"]);

const get = (path: string, mode = "no-cors") => ({
  method: "GET",
  mode,
  url: `${ORIGIN}${path}`,
});

function answer(
  init: Partial<{ status: number; redirected: boolean; type: string; contentType: string }> = {},
) {
  const status = init.status ?? 200;
  return {
    ok: status >= 200 && status < 300,
    status,
    redirected: init.redirected ?? false,
    type: init.type ?? "basic",
    headers: new Headers({ "content-type": init.contentType ?? "text/html; charset=utf-8" }),
  };
}

describe("where the service worker answers a request from", () => {
  it("draws every address of the app from the kept page", () => {
    for (const path of ["/", "/today", "/today?date=2026-12-01", "/foods/abc", "/sign-in"]) {
      expect(route(get(path, "navigate"), ORIGIN, KEPT)).toEqual({ kind: "shell" });
    }
  });

  it("answers the app's own files from what it kept", () => {
    expect(route(get("/assets/index-abc123.js"), ORIGIN, KEPT)).toEqual({
      kind: "precached",
      url: "/assets/index-abc123.js",
    });
  });

  it("never answers the API, sign-in included, and never keeps what it says", () => {
    for (const path of [
      "/api",
      "/api/v1/me",
      "/api/v1/profiles/me/days/2026-12-01",
      "/api/auth/get-session",
    ]) {
      expect(route(get(path), ORIGIN, KEPT)).toEqual({ kind: "network" });
      expect(route(get(path, "navigate"), ORIGIN, KEPT)).toEqual({ kind: "network" });
    }
  });

  it("leaves writes, other sites and files it does not know to the network", () => {
    expect(route({ ...get("/assets/index-abc123.js"), method: "POST" }, ORIGIN, KEPT)).toEqual({
      kind: "network",
    });
    expect(
      route(
        { method: "GET", mode: "navigate", url: "https://elsewhere.example.com/" },
        ORIGIN,
        KEPT,
      ),
    ).toEqual({ kind: "network" });
    expect(route(get("/assets/zxing_reader-def456.wasm"), ORIGIN, KEPT)).toEqual({
      kind: "network",
    });
  });
});

describe("what may be kept as one of the app's files", () => {
  it("keeps a plain answer to the address asked", () => {
    expect(keepable(answer(), SHELL)).toBe(true);
    expect(keepable(answer({ contentType: "text/javascript" }), "/assets/index-abc123.js")).toBe(
      true,
    );
  });

  it("never keeps a redirect, such as to a sign-in page, in place of the app", () => {
    expect(keepable(answer({ redirected: true }), SHELL)).toBe(false);
    expect(keepable(answer({ status: 302 }), SHELL)).toBe(false);
  });

  it("never keeps an error, a partial or an opaque answer", () => {
    expect(keepable(answer({ status: 401 }), SHELL)).toBe(false);
    expect(keepable(answer({ status: 404 }), "/assets/index-abc123.js")).toBe(false);
    expect(keepable(answer({ status: 206 }), "/assets/index-abc123.js")).toBe(false);
    expect(keepable(answer({ type: "opaque", status: 0 }), "/assets/index-abc123.js")).toBe(false);
  });

  it("keeps as the page only HTML", () => {
    expect(keepable(answer({ contentType: "application/json" }), SHELL)).toBe(false);
  });
});

describe("the cache's name", () => {
  it("changes with any file of the release", () => {
    const one = cacheName([{ url: "index.html", revision: "a" }, "assets/x-1.js"]);
    expect(cacheName([{ url: "index.html", revision: "a" }, "assets/x-1.js"])).toBe(one);
    expect(cacheName([{ url: "index.html", revision: "b" }, "assets/x-1.js"])).not.toBe(one);
    expect(cacheName([{ url: "index.html", revision: "a" }, "assets/x-2.js"])).not.toBe(one);
    expect(isAppCache(one)).toBe(true);
    expect(isAppCache("someone-else")).toBe(false);
  });

  it("keeps every file under its address from the root, and the page under /", () => {
    expect(precacheUrl({ url: "index.html", revision: "a" })).toBe("/");
    expect(precacheUrl("/index.html")).toBe("/");
    expect(precacheUrl("assets/x-1.js")).toBe("/assets/x-1.js");
    expect(precacheUrl("/icon.svg")).toBe("/icon.svg");
  });
});

describe("reloading for a new release", () => {
  it("reloads the first time, and not again within a minute, so a mismatch cannot loop", () => {
    const now = 1_000_000;
    expect(mayReload(null, now)).toBe(true);
    expect(mayReload(now - 5_000, now)).toBe(false);
    expect(mayReload(now - RELOAD_GAP_MS, now)).toBe(true);
    // A clock set back is not a reason to stay on an old release.
    expect(mayReload(now + 5_000, now)).toBe(true);
  });
});
